#!/bin/sh
# CF-811AC (0bda:c811 / rtw88_8821cu) auto-recovery watchdog
# Detects new "failed to get tx report from firmware" stalls in dmesg and
# performs a targeted USB reset (authorized 0->1) without rebooting the router.

STATE_FILE="/tmp/rtw88_wd.state"
HIST_FILE="/tmp/rtw88_wd.resets"
LOCK_DIR="/tmp/rtw88_wd.lock"
COOLDOWN_SEC=600
MAX_RESETS_PER_HOUR=3
VENDOR_ID="0bda"
PRODUCT_ID="c811"
DRY_RUN=0

[ "${1:-}" = "--dry-run" ] && DRY_RUN=1

log_msg() {
	logger -t rtw88-watchdog "$1"
	[ "$DRY_RUN" = "1" ] && echo "[DRY-RUN] $1"
}

find_usb_dev() {
	for d in /sys/bus/usb/devices/*; do
		[ -f "$d/idVendor" ] && [ -f "$d/idProduct" ] || continue
		v=$(cat "$d/idVendor" 2>/dev/null)
		p=$(cat "$d/idProduct" 2>/dev/null)
		if [ "$v" = "$VENDOR_ID" ] && [ "$p" = "$PRODUCT_ID" ]; then
			echo "$d"
			return 0
		fi
	done
	return 1
}

get_ap_iface() {
	iw dev 2>/dev/null | awk '/Interface /{i=$2} /type AP/{print i; exit}'
}

get_client_count() {
	local iface="$1"
	[ -n "$iface" ] || { echo 0; return; }
	iwinfo "$iface" assoclist 2>/dev/null | grep -cE '^[0-9A-Fa-f]{2}(:[0-9A-Fa-f]{2}){5}[[:space:]]' || true
}

get_latest_err_ts() {
	dmesg 2>/dev/null | awk '
		/rtw88_8821cu.*failed to get tx report from firmware/ {
			if (match($0, /^\[ *[0-9]+\.[0-9]+\]/)) {
				ts = substr($0, RSTART + 1, RLENGTH - 2)
				gsub(/ /, "", ts)
				last = ts
			}
		}
		END { print last }
	'
}

count_new_errs() {
	local last_ts="$1"
	dmesg 2>/dev/null | awk -v last="$last_ts" '
		/rtw88_8821cu.*failed to get tx report from firmware/ {
			if (match($0, /^\[ *[0-9]+\.[0-9]+\]/)) {
				ts = substr($0, RSTART + 1, RLENGTH - 2)
				gsub(/ /, "", ts)
				if ((ts + 0) > (last + 0)) c++
			}
		}
		END { print c + 0 }
	'
}

# Lock (stale-lock safe: remove if older than 5 minutes)
if [ -d "$LOCK_DIR" ]; then
	if [ -n "$(find "$LOCK_DIR" -maxdepth 0 -mmin +5 2>/dev/null)" ]; then
		rmdir "$LOCK_DIR" 2>/dev/null || true
	fi
fi
mkdir "$LOCK_DIR" 2>/dev/null || exit 0
trap 'rmdir "$LOCK_DIR" 2>/dev/null || true' EXIT INT TERM

# First run: record current baseline without triggering on historical errors
if [ ! -f "$STATE_FILE" ]; then
	base_ts="$(get_latest_err_ts)"
	[ -n "$base_ts" ] || base_ts="0"
	if [ "$DRY_RUN" = "1" ]; then
		echo "[DRY-RUN] would initialize STATE_FILE with base_ts=$base_ts"
	else
		printf '%s\n' "$base_ts" > "$STATE_FILE"
		log_msg "initialized baseline last_err_ts=$base_ts"
	fi
	exit 0
fi

last_ts="$(cat "$STATE_FILE" 2>/dev/null)"
[ -n "$last_ts" ] || last_ts="0"

new_errs="$(count_new_errs "$last_ts")"
latest_ts="$(get_latest_err_ts)"
[ -n "$latest_ts" ] || latest_ts="$last_ts"

if [ "$DRY_RUN" = "1" ]; then
	usb_dev="$(find_usb_dev || echo 'NOT_FOUND')"
	iface="$(get_ap_iface)"
	clients="$(get_client_count "$iface")"
	echo "[DRY-RUN] usb_dev=$usb_dev iface=${iface:-NONE} clients=$clients last_ts=$last_ts latest_ts=$latest_ts new_errs=$new_errs"
	exit 0
fi

[ "$new_errs" -gt 0 ] || exit 0

iface="$(get_ap_iface)"
clients="$(get_client_count "$iface")"

# Trigger if >=2 new firmware tx-report errors, OR >=1 new error with 0 clients left
if [ "$new_errs" -lt 2 ] && [ "${clients:-0}" -gt 0 ]; then
	# Leave last_ts unchanged so next tick catches either a 2nd error or dropped client
	log_msg "saw $new_errs new tx-report error(s) (latest=$latest_ts) but $clients client(s) still associated; watching"
	exit 0
fi

now="$(date +%s)"
# Prune reset history to last 3600s and check cooldown + hourly cap
recent_resets=0
last_reset=0
tmp_hist="/tmp/rtw88_wd.resets.tmp"
: > "$tmp_hist"
if [ -f "$HIST_FILE" ]; then
	while read -r rts; do
		case "$rts" in ''|*[!0-9]*) continue ;; esac
		if [ $((now - rts)) -lt 3600 ]; then
			printf '%s\n' "$rts" >> "$tmp_hist"
			recent_resets=$((recent_resets + 1))
			[ "$rts" -gt "$last_reset" ] && last_reset="$rts"
		fi
	done < "$HIST_FILE"
fi
mv -f "$tmp_hist" "$HIST_FILE"

if [ "$last_reset" -gt 0 ] && [ $((now - last_reset)) -lt "$COOLDOWN_SEC" ]; then
	log_msg "skip reset: in cooldown ($((now - last_reset))s < ${COOLDOWN_SEC}s)"
	exit 0
fi

if [ "$recent_resets" -ge "$MAX_RESETS_PER_HOUR" ]; then
	log_msg "skip reset: reached hourly cap ($recent_resets/$MAX_RESETS_PER_HOUR)"
	exit 0
fi

usb_dev="$(find_usb_dev)"
if [ -z "$usb_dev" ] || [ ! -w "$usb_dev/authorized" ]; then
	log_msg "ERROR: USB device ${VENDOR_ID}:${PRODUCT_ID} not found or authorized not writable"
	printf '%s\n' "$latest_ts" > "$STATE_FILE"
	exit 1
fi

log_msg "RECOVERY START: $new_errs new tx-report error(s) (latest=$latest_ts), clients=$clients, resetting $usb_dev"
printf '%s\n' "$now" >> "$HIST_FILE"

wifi down radio0 >/dev/null 2>&1 || true
sleep 2
echo 0 > "$usb_dev/authorized" 2>/dev/null || true
sleep 2
echo 1 > "$usb_dev/authorized" 2>/dev/null || true
sleep 5
wifi up radio0 >/dev/null 2>&1 || true
sleep 5

post_ts="$(get_latest_err_ts)"
[ -n "$post_ts" ] || post_ts="$latest_ts"
printf '%s\n' "$post_ts" > "$STATE_FILE"

new_iface="$(get_ap_iface)"
if [ -n "$new_iface" ]; then
	log_msg "RECOVERY OK: AP interface $new_iface active (state last_err_ts=$post_ts)"
else
	log_msg "RECOVERY WARN: no AP interface found after reset (state last_err_ts=$post_ts)"
fi
