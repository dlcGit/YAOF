<p align="center">
<img width="768" src="https://raw.githubusercontent.com/QiuSimons/Others/master/YAOF.png" >
</p>
<p align="center">
<img src="https://github.com/Tired-Fox/cargors/raw/aabd34c/assets/badges/built_with_love.svg">
</p>
<p align="center">
<img alt="GitHub License" src="https://img.shields.io/github/license/dlcGit/YAOF?style=for-the-badge">
<img alt="OpenWrt 25.12" src="https://img.shields.io/badge/OpenWrt-25.12-blue?style=for-the-badge">
</p>

<h1 align="center">请勿用于商业用途!!!</h1>

> 本仓库基于 [QiuSimons/YAOF](https://github.com/QiuSimons/YAOF)（`25.12` 分支）维护，针对 **NanoPi R2S（`rockchip/armv8`）** 增加了 USB WiFi AP 模式、自动重置兜底、Homebox 网页测速、Vlmcsd KMS 服务器及 CPU/网络调优定制。

### 核心特性（继承自上游）

- 基于 OpenWrt 官方 ImageBuilder 与 [OpenWrt-Add](https://github.com/QiuSimons/OpenWrt-Add) 预编译 APK 签名源组装
- 纯 JS 现代 LuCI 界面，彻底淘汰老旧 Lua CBI 与 `luci-compat`（使用 `apk` 包管理器）
- 首次开机动态初始化中文环境、国内 NTP、国内软件源镜像及 Vantage 现代主题与实时网络仪表盘
- 预装插件：HomeProxy、Nikki、Honk / dae（基于 eBPF 的透明代理）、FlowCone（基于 eBPF 的 FullCone NAT）、WireGuard、ZeroTier、SQM（CAKE / FQ_Codel）、NATMap-T、Bandix、AP-Modem、ARP 绑定、AirConnect、DDNS、UPnP、3cat、ECMP Optimizer、AppDPI 等
- 底层优化：集成 BBR 拥塞控制，网卡上线自适应拉满 RX/TX Ring Buffer
- 支持 iOS / Android 手机 USB 共享网络（RNDIS / CDC-Ether / usbmuxd 随身 WiFi）
- X86：覆盖 Intel、Realtek 2.5G、Mellanox 10G/25G、VirtIO/VMXNet3 虚拟化网卡及 Intel 核显（i915 DRM）
- NanoPi 系列：支持 R2S / R2C / R3S / R4S，适配 PWM 温控风扇驱动
- 排障提示：SSH 进入后台后执行 `fuck` 并回车，可清理 overlay 并重启恢复默认状态

### 本仓库 R2S / Rockchip 专属定制

| 模块 | 实现方式 | 说明 |
| :--- | :--- | :--- |
| **默认管理地址** | `files/etc/uci-defaults/zzzz-r2s-custom` | LAN 默认设为 **`192.168.11.1/24`**（使用 OpenWrt 25.12 `list ipaddr` CIDR 格式） |
| **CF-811AC USB WiFi（AP/Master）** | `kmod-rtw88-8821cu` + `wpad-mbedtls` + `/etc/modules.d/rtw88` | 支持 `0bda:c811`（RTL8811CU/8821CU）5GHz VHT80 AP 模式；通过 `kmodloader` 持久化 **`rtw88_core disable_lps_deep=y`** |
| **USB WiFi 固件卡死自动重置** | `files/usr/bin/rtw88-watchdog.sh` + `cron` | 每分钟巡检 `dmesg` 中新的 `failed to get tx report from firmware` 报错；支持基线去重、防抖（`>=2` 条或 `>=1` 条且无客户端）、10 分钟冷却、每小时最多 3 次上限，自动按 `0bda:c811` 执行 USB `authorized 0->1` 重置并重启 AP（首启自动开启 `crond`） |
| **Homebox 局域网网页测速** | `scripts/build.sh`（按 SHA-256 拉取 `v0.2.0` `linux-arm64-musl`）+ 纯 JS LuCI | 仅在 `TARGET=rockchip` 打包 `/usr/bin/homebox`（待机约 `5 MB` RSS，不提交二进制进 Git）；提供 **`服务 → 局域网测速`** 界面（开关、监听范围、端口/线程、一键打开测速与 LLM 测速页），默认端口 `3300`，WAN 入站由 `fw4` 拒绝 |
| **Vlmcsd KMS 服务器** | `scripts/build.sh`（按 SHA-256 拉取 ImmortalWrt `25.12.2` 签名 APK） | 预装 `vlmcsd`、`luci-app-vlmcsd` 及中文包；默认 `enabled=1`、`auto_activate=1`（`_vlmcs._tcp.lan` SRV）、`internet_access=0`（仅限 LAN） |
| **CPU 调频与加速界面** | `files/etc/init.d/r2s-cpufreq` + `r2s-tuning.js` | 提供 **`系统 → CPU 调频与加速`** 纯 JS 页面，联动 `schedutil` 调频、`flow_offloading`、`packet_steering`、BBR 与 `irqbalance` |
| **内核与服务调优** | `files/etc/sysctl.d/99-r2s-turbo.conf` + `zzzz-r2s-custom` | 启用 `bbr`、`rps_sock_flow_entries=4096`、`tcp_fastopen=3`、`tcp_mtu_probing=1`；禁用 IPv4/IPv6 ICMP redirects（便于策略路由与 ZeroTier）；`dnsmasq` 缓存 `4096`、`uhttpd` `max_requests=16` 与 keepalive、`watchcat` 默认探测 `223.5.5.5` |
| **常用运维工具** | `profiles/packages.rockchip` | `r8152-firmware`、`luci-app-ttyd`、`luci-app-wol`、`cpupower`、`luci-app-irqbalance`、`luci-app-commands`、`luci-app-ramfree`、`luci-app-taskplan`、`luci-app-watchcat`、`luci-app-nlbwmon`、`htop`、`iperf3`（均含简体中文包） |

### 硬件支持与 Profile

| 设备型号 | 架构 Target/Subtarget | 官方 Profile 名 | 固件输出标识 |
| :--- | :--- | :--- | :--- |
| **X86** | `x86/64` | `generic` | `YAOF-x86-64-...` |
| **NanoPi R2S** | `rockchip/armv8` | `friendlyarm_nanopi-r2s` | `YAOF-nanopi-r2s-...` |
| **NanoPi R2C** | `rockchip/armv8` | `friendlyarm_nanopi-r2c` | `YAOF-nanopi-r2c-...` |
| **NanoPi R3S** | `rockchip/armv8` | `friendlyarm_nanopi-r3s` | `YAOF-nanopi-r3s-...` |
| **NanoPi R4S** | `rockchip/armv8` | `friendlyarm_nanopi-r4s` | `YAOF-nanopi-r4s-...` |

> `menu.d` 中 `luci-app-homebox.json` 已通过 `"fs": { "/usr/bin/homebox": "executable" }` 门控，`x86` 等未拉取 `homebox` 二进制的目标不会显示无效菜单。

### 仓库结构

```text
.
├── .github/workflows/          # OpenWrt-Matrix 与缓存清理工作流
├── files/                      # 固件 rootfs overlay 定制文件
│   ├── etc/config/             # homebox、r2s_cpufreq 默认 UCI 配置
│   ├── etc/init.d/             # homebox、r2s-cpufreq procd 服务脚本
│   ├── etc/modprobe.d/         # rtw88 模块参数兼容配置
│   ├── etc/sysctl.d/           # 99-r2s-turbo.conf 内核网络调优
│   ├── etc/uci-defaults/       # zzzz-r2s-custom 首启初始化（位于 zzz-default-settings 之后）
│   ├── usr/bin/                # rtw88-watchdog.sh USB WiFi 兜底脚本
│   ├── usr/share/luci/menu.d/  # 纯 JS LuCI 菜单定义
│   ├── usr/share/rpcd/acl.d/   # LuCI 最小权限 ACL
│   └── www/luci-static/resources/view/  # homebox.js、r2s-tuning.js 前端视图
├── profiles/                   # packages.common / packages.rockchip / packages.x86_64
└── scripts/                    # build.sh（含校验拉取 vlmcsd APK 与 Homebox 二进制）
```

### 云端构建与固件下载

- **手动触发构建**：在 GitHub Actions 中运行 **`OpenWrt-Matrix`** 工作流，可按需填写 `targets`（如 `R2S`，留空构建全部平台）和 `version`（留空默认最新 `25.12.x`）。
- **固件下载**：[Releases](https://github.com/dlcGit/YAOF/releases)
- **镜像选型建议**：
  - **`squashfs-sysupgrade.img.gz`**（推荐）：保留只读底包，`fuck` / `firstboot` 可干净恢复出厂，默认 `ROOTFS_PARTSIZE=1024`。
  - **`ext4-sysupgrade.img.gz`**：可自由扩容根分区，但无只读底包回滚。
  - 若使用 Rufus / BalenaEtcher 刷写，如工具对 OpenWrt `fwtool` 尾部元数据有校验提示，可先解压并剥离 gzip 流末尾的 `fwtool` 尾标后再写入。
- **隐私与安全**：仓库不包含任何个人密码、WiFi 密钥、ZeroTier 身份私钥或代理订阅链接；首启后请及时设置 `root` 密码与无线加密。

### 构建缓存与清理

- GitHub Actions 缓存官方 ImageBuilder 原始压缩包，以运行环境、Target/Subtarget 和完整 OpenWrt 版本精确匹配；R2S / R2C / R3S / R4S 共用 `rockchip/armv8` 缓存，X86 使用独立缓存。
- 每轮构建结束后，按 Git ref 和平台仅保留最近创建的一份 `ib-v1-` 缓存；每周一北京时间 09:01 的 Cleaning 流程也会自动清理旧缓存、过期 Artifact 和旧 Release。
- 本地运行同样会复用 `.cache/imagebuilder/`（可通过 `IB_CACHE_DIR` 指定目录）。

### 鸣谢

- 上游项目：[QiuSimons/YAOF](https://github.com/QiuSimons/YAOF) & [OpenWrt-Add](https://github.com/QiuSimons/OpenWrt-Add)
- 集成组件：[XGHeaven/homebox](https://github.com/XGHeaven/homebox)、[ImmortalWrt](https://github.com/immortalwrt)（签名 `vlmcsd` APK）

|               [ImmortalWrt](https://github.com/immortalwrt)               |              [coolsnowwolf](https://github.com/coolsnowwolf)              |                    [Lienol](https://github.com/Lienol)                    |
| :-----------------------------------------------------------------------: | :-----------------------------------------------------------------------: | :-----------------------------------------------------------------------: |
| <img width="60" src="https://avatars.githubusercontent.com/u/53193414"/>  | <img width="60" src="https://avatars.githubusercontent.com/u/31687149" /> | <img width="60" src="https://avatars.githubusercontent.com/u/23146169" /> |
|            [NoTengoBattery](https://github.com/NoTengoBattery)            |                    [tty228](https://github.com/tty228)                    |                  [destan19](https://github.com/destan19)                  |
| <img width="60" src="https://avatars.githubusercontent.com/u/11285513" /> | <img width="60" src="https://avatars.githubusercontent.com/u/33397881" /> | <img width="60" src="https://avatars.githubusercontent.com/u/3950091" />  |
|                 [jerrykuku](https://github.com/jerrykuku)                 |                    [lisaac](https://github.com/lisaac)                    |             [rufengsuixing](https://github.com/rufengsuixing)             |
| <img width="60" src="https://avatars.githubusercontent.com/u/9485680" />  | <img width="60" src="https://avatars.githubusercontent.com/u/3320969" />  | <img width="60" src="https://avatars.githubusercontent.com/u/22387141" /> |
|                     [ElonH](https://github.com/ElonH)                     |                   [NateLol](https://github.com/NateLol)                   |                   [kiddin9](https://github.com/kiddin9)                   |
| <img width="60" src="https://avatars.githubusercontent.com/u/32666230" /> | <img width="60" src="https://avatars.githubusercontent.com/u/5166306" />  | <img width="60" src="https://avatars.githubusercontent.com/u/48883331" /> |
|              [AmadeusGhost](https://github.com/AmadeusGhost)              |                [1715173329](https://github.com/1715173329)                |                 [vernesong](https://github.com/vernesong)                 |
| <img width="60" src="https://avatars.githubusercontent.com/u/42570690" /> | <img width="60" src="https://avatars.githubusercontent.com/u/22235437" /> | <img width="60" src="https://avatars.githubusercontent.com/u/42875168" /> |
