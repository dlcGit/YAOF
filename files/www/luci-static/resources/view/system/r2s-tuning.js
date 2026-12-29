'use strict';
'require view';
'require fs';
'require form';
'require poll';
'require uci';

function readText(path) {
	return L.resolveDefault(fs.read_direct(path), '').then(function(val) {
		return (val || '').trim();
	});
}

function fmtFreq(khzStr) {
	var n = parseInt(khzStr, 10);
	if (!n || isNaN(n)) return '-';
	return (n / 1000).toFixed(0) + ' MHz';
}

function fmtTemp(mcStr) {
	var n = parseInt(mcStr, 10);
	if (!n || isNaN(n)) return '-';
	return (n / 1000).toFixed(1) + ' °C';
}

function splitTokens(s) {
	return (s || '').trim().split(/\s+/).filter(Boolean);
}

return view.extend({
	load: function() {
		return Promise.all([
			readText('/sys/devices/system/cpu/cpufreq/policy0/scaling_available_governors'),
			readText('/sys/devices/system/cpu/cpufreq/policy0/scaling_available_frequencies'),
			readText('/sys/devices/system/cpu/cpufreq/policy0/scaling_governor'),
			readText('/sys/devices/system/cpu/cpufreq/policy0/scaling_cur_freq'),
			readText('/sys/class/thermal/thermal_zone0/temp'),
			readText('/proc/sys/net/ipv4/tcp_available_congestion_control'),
			readText('/proc/sys/net/ipv4/tcp_congestion_control'),
			uci.load('firewall'),
			uci.load('network')
		]);
	},

	render: function(data) {
		var govs = splitTokens(data[0]);
		var freqs = splitTokens(data[1]);
		var curGov = data[2] || '-';
		var curFreq = data[3] || '';
		var curTemp = data[4] || '';
		var availCc = splitTokens(data[5]);
		var curCc = data[6] || '-';

		var fwDefs = uci.sections('firewall', 'defaults');
		var fwDef = (fwDefs && fwDefs.length) ? fwDefs[0] : {};
		var foState = (fwDef.flow_offloading === '1') ? '已开启' : '已关闭';
		var foHwState = (fwDef.flow_offloading_hw === '1') ? '已开启' : '已关闭';
		var psVal = uci.get('network', 'globals', 'packet_steering') || '0';

		var m, s, o;

		var freqEl = E('span', { id: 'r2s-cur-freq', style: 'font-weight:bold' }, fmtFreq(curFreq));
		var tempEl = E('span', { id: 'r2s-cur-temp', style: 'font-weight:bold' }, fmtTemp(curTemp));
		var govEl = E('span', { id: 'r2s-cur-gov', style: 'font-weight:bold' }, curGov);
		var ccEl = E('span', { id: 'r2s-cur-cc', style: 'font-weight:bold' }, curCc);

		poll.add(function() {
			return Promise.all([
				readText('/sys/devices/system/cpu/cpufreq/policy0/scaling_cur_freq'),
				readText('/sys/class/thermal/thermal_zone0/temp'),
				readText('/sys/devices/system/cpu/cpufreq/policy0/scaling_governor'),
				readText('/proc/sys/net/ipv4/tcp_congestion_control')
			]).then(function(res) {
				var f = document.getElementById('r2s-cur-freq');
				var t = document.getElementById('r2s-cur-temp');
				var g = document.getElementById('r2s-cur-gov');
				var c = document.getElementById('r2s-cur-cc');
				if (f) f.textContent = fmtFreq(res[0]);
				if (t) t.textContent = fmtTemp(res[1]);
				if (g) g.textContent = res[2] || '-';
				if (c) c.textContent = res[3] || '-';
			});
		}, 3);

		var statusSection = E('div', { class: 'cbi-section' }, [
			E('h3', {}, '实时状态'),
			E('table', { class: 'table' }, [
				E('tr', { class: 'tr' }, [
					E('td', { class: 'td left', style: 'width:25%' }, '当前 CPU 频率'),
					E('td', { class: 'td left', style: 'width:25%' }, freqEl),
					E('td', { class: 'td left', style: 'width:25%' }, 'SoC 温度'),
					E('td', { class: 'td left', style: 'width:25%' }, tempEl)
				]),
				E('tr', { class: 'tr' }, [
					E('td', { class: 'td left' }, '当前调频策略'),
					E('td', { class: 'td left' }, govEl),
					E('td', { class: 'td left' }, 'TCP 拥塞控制'),
					E('td', { class: 'td left' }, ccEl)
				]),
				E('tr', { class: 'tr' }, [
					E('td', { class: 'td left' }, '软件 / 硬件分载 (当前防火墙)'),
					E('td', { class: 'td left' }, foState + ' / ' + foHwState),
					E('td', { class: 'td left' }, 'Packet Steering (当前网络)'),
					E('td', { class: 'td left' }, psVal)
				])
			])
		]);

		m = new form.Map('r2s_cpufreq', 'CPU 调频与 Turbo ACC 加速',
			'调节 NanoPi R2S 的 CPU 调频策略/频率范围，并统一管理防火墙分载、Packet Steering 与 TCP 拥塞控制。FullCone NAT 请在 FlowCone 页面配置，多核中断均衡请在 irqbalance 页面配置，队列流控请在 SQM 页面配置。');

		s = m.section(form.NamedSection, 'main', 'cpufreq', 'CPU 调频设置');
		s.anonymous = true;

		o = s.option(form.Flag, 'enabled', '启用开机调频');
		o.rmempty = false;
		o.default = '1';

		o = s.option(form.ListValue, 'governor', '调频策略 (Governor)');
		(govs.length ? govs : [ 'schedutil', 'performance', 'powersave' ]).forEach(function(g) {
			o.value(g, g);
		});
		o.default = 'schedutil';

		o = s.option(form.ListValue, 'min_freq', '最小频率');
		(freqs.length ? freqs : [ '408000', '600000', '816000', '1008000', '1200000', '1296000' ]).forEach(function(f) {
			o.value(f, fmtFreq(f));
		});
		o.default = '816000';

		o = s.option(form.ListValue, 'max_freq', '最大频率');
		(freqs.length ? freqs : [ '816000', '1008000', '1200000', '1296000', '1392000', '1512000' ]).forEach(function(f) {
			o.value(f, fmtFreq(f));
		});
		o.default = '1296000';

		s = m.section(form.NamedSection, 'turbo', 'turbo', 'Turbo ACC 网络加速');
		s.anonymous = true;

		o = s.option(form.Flag, 'flow_offloading', '软件流量分载 (Flow Offloading)');
		o.rmempty = false;
		o.default = '1';

		o = s.option(form.Flag, 'flow_offloading_hw', '硬件流量分载 (R2S 网卡无硬件卸载，保持关闭)');
		o.rmempty = false;
		o.default = '0';

		o = s.option(form.ListValue, 'packet_steering', '多核收发包导向 (Packet Steering)');
		o.value('0', '关闭 (0)');
		o.value('1', '开启 - 全部 CPU (1)');
		o.value('2', '开启 - 高级/RPS 优化 (2)');
		o.default = '2';

		o = s.option(form.Value, 'steering_flows', 'Steering Flows');
		o.datatype = 'uinteger';
		o.default = '128';

		o = s.option(form.ListValue, 'tcp_cc', 'TCP 拥塞控制算法');
		(availCc.length ? availCc : [ 'bbr', 'cubic' ]).forEach(function(cc) {
			o.value(cc, cc);
		});
		o.default = 'bbr';

		return m.render().then(function(formEl) {
			return E('div', {}, [ statusSection, formEl ]);
		});
	}
});
