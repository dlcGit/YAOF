'use strict';
'require form';
'require poll';
'require rpc';
'require uci';
'require view';

const callServiceList = rpc.declare({
	object: 'service',
	method: 'list',
	params: ['name'],
	expect: { '': {} }
});

function parseRunningArgs(res) {
	const inst = res?.['homebox']?.['instances']?.['homebox'];
	const running = !!inst?.['running'];
	const cmd = Array.isArray(inst?.['command']) ? inst['command'] : [];
	let host = null;
	let port = null;
	for (let i = 0; i < cmd.length; i++) {
		if (cmd[i] === '--host' && i + 1 < cmd.length) host = cmd[i + 1];
		if (cmd[i] === '--port' && i + 1 < cmd.length) port = cmd[i + 1];
	}
	return { running, host, port };
}

function buildUrl(host, port, hashPath) {
	const browserHost = window.location.hostname || '192.168.11.1';
	const targetHost = (host && host !== '0.0.0.0' && host !== '::') ? host : browserHost;
	const formattedHost = targetHost.includes(':') && !targetHost.startsWith('[') ? `[${targetHost}]` : targetHost;
	const proto = 'http:';
	return `${proto}//${formattedHost}:${port}/${hashPath || ''}`;
}

return view.extend({
	load() {
		return Promise.all([
			uci.load('homebox'),
			L.resolveDefault(callServiceList('homebox'), {})
		]);
	},

	render(data) {
		const initialStatus = parseRunningArgs(data[1]);
		const cfgHost = uci.get('homebox', 'config', 'host') || '0.0.0.0';
		const cfgPort = uci.get('homebox', 'config', 'port') || '3300';

		const m = new form.Map('homebox', _('局域网测速 (Homebox)'),
			_('轻量 Rust 静态服务端，支持内网 Ping / 下载 / 上传测速与持续压测（端口默认 3300，无 iStore/Docker 依赖）。'));

		const statusSection = m.section(form.TypedSection);
		statusSection.anonymous = true;
		statusSection.render = function () {
			const statusTextEl = E('span', { id: 'homebox_status_text' });
			const urlEl = E('a', {
				id: 'homebox_url_link',
				target: '_blank',
				rel: 'noopener noreferrer',
				style: 'margin-left: 8px; word-break: break-all;'
			});
			const openNetBtn = E('button', {
				id: 'homebox_open_btn',
				type: 'button',
				class: 'btn cbi-button cbi-button-apply',
				click() {
					const u = openNetBtn.dataset.url;
					if (u) window.open(u, '_blank', 'noopener,noreferrer');
				}
			}, _('打开测速网页'));
			const openLlmBtn = E('button', {
				id: 'homebox_open_llm_btn',
				type: 'button',
				class: 'btn cbi-button cbi-button-action',
				style: 'margin-left: 8px;',
				click() {
					const u = openLlmBtn.dataset.url;
					if (u) window.open(u, '_blank', 'noopener,noreferrer');
				}
			}, _('打开 LLM 测速'));

			function updateUI(st) {
				const stEl = document.getElementById('homebox_status_text');
				const linkEl = document.getElementById('homebox_url_link');
				const netBtn = document.getElementById('homebox_open_btn');
				const llmBtn = document.getElementById('homebox_open_llm_btn');
				if (!stEl || !linkEl || !netBtn || !llmBtn) return;

				const h = st.host || cfgHost;
				const p = st.port || cfgPort;
				const netUrl = buildUrl(h, p, '#/network');
				const llmUrl = buildUrl(h, p, '#/llm');

				if (st.running) {
					stEl.innerHTML = `<em><span style="color:green"><strong>${_('Homebox 运行中')}</strong></span></em> (${h}:${p})`;
					linkEl.href = netUrl;
					linkEl.textContent = netUrl;
					linkEl.style.display = '';
					netBtn.disabled = false;
					llmBtn.disabled = false;
					netBtn.dataset.url = netUrl;
					llmBtn.dataset.url = llmUrl;
				} else {
					stEl.innerHTML = `<em><span style="color:red"><strong>${_('Homebox 未运行')}</strong></span></em>`;
					linkEl.removeAttribute('href');
					linkEl.textContent = '';
					linkEl.style.display = 'none';
					netBtn.disabled = true;
					llmBtn.disabled = true;
					netBtn.dataset.url = '';
					llmBtn.dataset.url = '';
				}
			}

			poll.add(function () {
				return L.resolveDefault(callServiceList('homebox'), {}).then(function (res) {
					updateUI(parseRunningArgs(res));
				});
			}, 5);

			setTimeout(function () { updateUI(initialStatus); }, 0);

			return E('div', { class: 'cbi-section', id: 'homebox_status_bar' }, [
				E('p', {}, [statusTextEl, urlEl]),
				E('div', { style: 'margin-top: 8px;' }, [openNetBtn, openLlmBtn])
			]);
		};

		const s = m.section(form.NamedSection, 'config', 'homebox', _('服务设置'));
		s.anonymous = false;

		let o = s.option(form.Flag, 'enabled', _('启用 Homebox 服务'),
			_('勾选后点击「保存并应用」自动启动并开机自启；取消勾选立即停止服务。'));
		o.rmempty = false;

		o = s.option(form.ListValue, 'host', _('监听地址'),
			_('选择「全部内网接口」时可从 LAN 与 ZeroTier 访问，WAN 入站仍由防火墙默认拒绝。'));
		o.value('0.0.0.0', _('全部内网接口（0.0.0.0，推荐）'));
		o.value('192.168.11.1', _('仅 LAN（192.168.11.1）'));
		o.default = '0.0.0.0';
		o.rmempty = false;

		o = s.option(form.Value, 'port', _('监听端口'),
			_('默认 3300。修改后点击「保存并应用」自动重启生效。'));
		o.datatype = 'port';
		o.default = '3300';
		o.rmempty = false;

		o = s.option(form.Value, 'workers', _('工作线程数（可选）'),
			_('留空使用 Actix 自动调度；R2S 为 4 核 A53，通常保持自动即可。'));
		o.datatype = 'uinteger';
		o.placeholder = _('自动');
		o.rmempty = true;

		return m.render();
	}
});
