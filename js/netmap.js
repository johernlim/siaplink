/* The network map, drawn as a topology. The site and its devices are made up. */
(function () {
  'use strict';
  const { $, el, clock, whenSeen, isCalm, onCalm } = window.App;
  const stage = $('#netmap');
  const info = $('#netmapInfo');
  const counter = $('#mapCount');
  const hint = info.textContent;
  const NS = 'http://www.w3.org/2000/svg';
  const svg$ = (tag, attrs, ...kids) => {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs || {})) n.setAttribute(k, v);
    n.append(...kids);
    return n;
  };

  const COLOR = { office: '#3db8ff', guest: '#ffc94a', mgmt: '#8890a6', trunk: '#ff6b2c', wan: '#8d96b3' };
  const NET = { office: 'Office, VLAN 10', guest: 'Guest, VLAN 20' };
  const ICON = {
    pc: 'M-11 -9h22v15h-22zM-6 11h12M0 6v5',
    laptop: 'M-9 -8h18v12h-18zM-13 9h26',
    printer: 'M-7 -5v-6h14v6M-7 5h-4v-10h22v10h-4M-7 1h14v10h-14z',
    phone: 'M-6 -11h12v22h-12zM-2 7h4',
    other: 'M-4 -5a4 4 0 1 1 5.5 3.7c-1 .5-1.5 1.2-1.5 2.3v1M0 8h.1',
    cloud: 'M-13 7a8 8 0 0 1 2-15a11 11 0 0 1 21 2a6.5 6.5 0 0 1 0 13z',
    router: 'M-13 0h26v9h-26zM-7 4.5h.1M-2 4.5h.1M-8 0l-3-9M8 0l3-9',
    switch: 'M-14 -7h28v14h-28zM-9 0h3M-3 0h3M3 0h3M9 0h.1',
  };
  const DEVICES = [
    { id: 'reception', name: 'Reception-PC', icon: 'pc', sw: 'sw1', port: 'Fa0/1', net: 'office' },
    { id: 'manager', name: 'Manager-Laptop', icon: 'laptop', sw: 'sw1', port: 'Fa0/2', net: 'office' },
    { id: 'printer', name: 'Printer', icon: 'printer', sw: 'sw1', port: 'Fa0/3', net: 'office' },
    { id: 'accounts', name: 'Accounts-PC', icon: 'pc', sw: 'sw2', port: 'GE0/0/1', net: 'office' },
    { id: 'spare', name: 'unnamed', note: '192.168.10.60', icon: 'other', sw: 'sw2', port: 'GE0/0/2', net: 'office' },
    { id: 'phone1', name: 'phone-1', icon: 'phone', sw: 'sw2', port: 'GE0/0/3', net: 'guest' },
    { id: 'phone2', name: 'phone-2', icon: 'phone', sw: 'sw2', port: 'GE0/0/3', net: 'guest' },
    { id: 'other', name: 'unnamed', icon: 'other', sw: 'sw2', port: 'GE0/0/3', net: 'guest' },
  ];
  const SWITCH = { sw1: 'Office-SW1', sw2: 'Office-SW2' };

  /* where everything sits, once for wide screens and once for phones */
  const WIDE = {
    box: [1000, 556],
    internet: [500, 46], r1: [500, 162], sw1: [270, 298], sw2: [730, 298],
    at: { reception: [110, 456], manager: [270, 456], printer: [430, 456], accounts: [590, 456], spare: [712, 456] },
    guest: { x: 884, y: 456, w: 200, gap: 62 },
    zones: [{ x: 40, y: 394, w: 732, h: 152, title: 'Office · VLAN 10' }],
    mgmt: [712, 162],
    mgmtWidth: 108,
  };
  const TALL = {
    box: [360, 806],
    internet: [180, 38], r1: [180, 132], sw1: [166, 244], sw2: [166, 488],
    at: { reception: [52, 358], manager: [166, 358], printer: [280, 358], accounts: [96, 602], spare: [236, 602] },
    guest: { x: 166, y: 730, w: 216, gap: 68 },
    zones: [{ x: 6, y: 310, w: 320, h: 126, title: 'Office · VLAN 10' }, { x: 34, y: 554, w: 264, h: 118, title: '' }],
    mgmt: [50, 38],
    mgmtWidth: 92,
  };

  const phone = matchMedia('(max-width: 720px)');
  let nodes = {};
  let links = {};
  let svg = null;
  let packetLayer = null;
  let ping = null;
  let pinned = null;
  let started = false;
  let done = false;
  let run = 0;

  /* ---------------- drawing ---------------- */
  const drop = (x1, y1, x2, y2) => `M ${x1} ${y1} C ${x1} ${y1 + (y2 - y1) * 0.65}, ${x2} ${y2 - (y2 - y1) * 0.65}, ${x2} ${y2}`;

  function link(id, d, color, pill) {
    const path = svg$('path', { class: 'nm-link', d, style: `--c:${color}` });
    links[id] = { path, color, pill: null, pillText: pill || '' };
    return path;
  }

  function node(id, x, y, shape, spec) {
    const g = svg$('g', { class: 'nm-node', transform: `translate(${x} ${y})`, tabindex: 0, role: 'button', 'aria-label': spec.say });
    g.append(svg$('g', { class: 'nm-pop' }, ...shape));
    nodes[id] = Object.assign({ g, x, y }, spec);
    g.addEventListener('pointerenter', () => trace(id));
    g.addEventListener('pointerleave', () => trace(pinned));
    g.addEventListener('focus', () => trace(id));
    g.addEventListener('blur', () => trace(pinned));
    g.addEventListener('click', (e) => { e.stopPropagation(); pinned = pinned === id ? null : id; trace(pinned); });
    g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); g.dispatchEvent(new MouseEvent('click', { bubbles: true })); } });
    return g;
  }

  const label = (text, y, cls) => svg$('text', cls ? { y, class: cls } : { y }, text);
  const icon = (name, x, y, scale) => svg$('path', { class: 'nm-icon', d: ICON[name], transform: `translate(${x} ${y}) scale(${scale || 1})` });

  function box(w, h, name, sub, iconName) {
    return [
      svg$('rect', { class: 'nm-box', x: -w / 2, y: -h / 2, width: w, height: h, rx: 14 }),
      icon(iconName, -w / 2 + 26, 0),
      svg$('text', { x: 18, y: sub ? -3 : 5 }, name),
      svg$('text', { x: 18, y: 14, class: 'nm-sub' }, sub || ''),
    ];
  }

  function draw() {
    const L = phone.matches ? TALL : WIDE;
    nodes = {};
    links = {};
    const [W, H] = L.box;
    svg = svg$('svg', { viewBox: `0 0 ${W} ${H}`, role: 'group', 'aria-label': 'Network topology: internet, one router, two switches and eight devices' });
    const zones = svg$('g', {});
    const wires = svg$('g', {});
    const pills = svg$('g', {});
    packetLayer = svg$('g', {});
    const things = svg$('g', {});

    for (const z of L.zones) {
      zones.append(svg$('rect', { class: 'nm-zone', x: z.x, y: z.y, width: z.w, height: z.h, rx: 18 }));
      if (z.title) zones.append(svg$('text', { class: 'nm-zone-title', x: z.x + 14, y: z.y + z.h - 11 }, z.title));
    }

    const [ix, iy] = L.internet;
    const [rx, ry] = L.r1;
    wires.append(link('wan', `M ${ix} ${iy + 24} L ${rx} ${ry - 30}`, COLOR.wan));
    for (const key of ['sw1', 'sw2']) {
      const [sx, sy] = L[key];
      let d;
      if (phone.matches && key === 'sw2') {
        /* the second switch is lower down, so its cable runs along the side */
        d = `M ${rx + 95} ${ry} L 328 ${ry} Q 342 ${ry} 342 ${ry + 14} L 342 ${sy - 14} Q 342 ${sy} 328 ${sy} L ${sx + 78} ${sy}`;
      } else {
        const from = rx + (sx < rx ? -34 : sx > rx ? 34 : 0);
        d = drop(from, ry + 30, sx, sy - 28);
      }
      wires.append(link(key, d, COLOR.trunk));
    }

    for (const dev of DEVICES.filter((d) => d.net === 'office')) {
      const [x, y] = L.at[dev.id];
      const [sx, sy] = L[dev.sw];
      const start = sx + Math.max(-44, Math.min(44, (x - sx) * 0.3));
      wires.append(link(dev.id, drop(start, sy + 28, x, y - 27), COLOR.office, dev.port));
    }
    const G = L.guest;
    const top = G.y - 48;
    const [gsx, gsy] = L.sw2;
    const gStart = phone.matches ? gsx : gsx + 44;
    wires.append(link('guest', drop(gStart, gsy + 28, G.x, top), COLOR.guest, 'GE0/0/3'));

    ping = svg$('circle', { class: 'nm-ping', r: 40 });
    things.append(svg$('g', { transform: `translate(${rx} ${ry})` }, ping));

    things.append(node('internet', ix, iy, [
      svg$('rect', { class: 'nm-box', x: -66, y: -24, width: 132, height: 48, rx: 24 }),
      icon('cloud', -36, 0),
      svg$('text', { x: 16, y: 5 }, 'Internet'),
    ], { path: [], say: 'Internet', text: 'Internet · your provider’s line' }));

    things.append(node('r1', rx, ry, box(190, 60, 'Office-R1', '192.168.99.1', 'router'),
      { path: ['wan'], say: 'Office-R1, router', text: 'Office-R1 · MikroTik hEX · 192.168.99.1 · the way out to the internet' }));

    for (const key of ['sw1', 'sw2']) {
      const [sx, sy] = L[key];
      const count = DEVICES.filter((d) => d.sw === key).length;
      things.append(node(key, sx, sy, box(156, 56, SWITCH[key], `${count} devices`, 'switch'),
        { path: [key, 'wan'], say: `${SWITCH[key]}, switch`, text: `${SWITCH[key]} · ${count} devices · connected to Office-R1` }));
    }

    const describe = (dev) => ({
      path: [dev.net === 'guest' ? 'guest' : dev.id, dev.sw, 'wan'],
      net: dev.net,
      say: `${dev.name}, ${NET[dev.net]}`,
      text: `${dev.name}${dev.note ? ` (${dev.note})` : ''} · ${NET[dev.net]} · ${SWITCH[dev.sw]} port ${dev.port} → Office-R1 → Internet`,
    });
    for (const dev of DEVICES.filter((d) => d.net === 'office')) {
      const [x, y] = L.at[dev.id];
      const shape = [svg$('circle', { class: 'nm-dot', r: 27, style: `--c:${COLOR.office}` }), icon(dev.icon, 0, 0), label(dev.name, 46)];
      if (dev.note) shape.push(label(dev.note, 61, 'nm-sub'));
      things.append(node(dev.id, x, y, shape, describe(dev)));
    }

    zones.append(
      svg$('rect', { class: 'nm-zone guest', x: G.x - G.w / 2, y: top, width: G.w, height: 122, rx: 18 }),
      svg$('text', { class: 'nm-zone-title guest', x: G.x, y: top + 112 }, 'Guest · VLAN 20'));
    DEVICES.filter((d) => d.net === 'guest').forEach((dev, i) => {
      const x = G.x + (i - 1) * G.gap;
      const shape = [svg$('circle', { class: 'nm-dot', r: 20, style: `--c:${COLOR.guest}` }), icon(dev.icon, 0, 0, 0.82), label(dev.name, 38)];
      things.append(node(dev.id, x, G.y, shape, describe(dev)));
    });

    const [mx, my] = L.mgmt;
    zones.append(svg$('g', { transform: `translate(${mx} ${my})`, class: 'nm-mgmt' },
      svg$('rect', { x: -L.mgmtWidth / 2, y: -24, width: L.mgmtWidth, height: 48, rx: 12 }),
      svg$('text', { y: -4 }, 'Management'),
      svg$('text', { y: 13, class: 'nm-sub' }, 'VLAN 99 · 0')));

    svg.append(zones, wires, pills, packetLayer, things);
    svg.addEventListener('click', () => { pinned = null; trace(null); });
    stage.textContent = '';
    stage.append(svg);

    /* port names sit on the cables, near the device end */
    for (const l of Object.values(links)) {
      const length = l.path.getTotalLength();
      l.length = length;
      l.path.style.strokeDasharray = `${length} ${length}`;
      if (!l.pillText) continue;
      const at = l.path.getPointAtLength(length * 0.6);
      const w = l.pillText.length * 6 + 12;
      l.pill = svg$('g', { class: 'nm-pill', transform: `translate(${at.x} ${at.y})` },
        svg$('rect', { x: -w / 2, y: -9, width: w, height: 18, rx: 9 }),
        svg$('text', { y: 3.5 }, l.pillText));
      pills.append(l.pill);
    }
  }

  /* ---------------- tracing a way through ---------------- */
  function highlight(ids, linkIds, text) {
    svg.classList.toggle('trace', ids.length > 0);
    for (const [id, n] of Object.entries(nodes)) n.g.classList.toggle('hot', ids.includes(id));
    for (const [id, l] of Object.entries(links)) {
      l.path.classList.toggle('hot', linkIds.includes(id));
      if (l.pill) l.pill.classList.toggle('hot', linkIds.includes(id));
    }
    info.textContent = text || hint;
  }
  /* the boxes a set of cables passes through */
  const through = (linkIds) => [['wan', 'internet'], ['wan', 'r1'], ['sw1', 'sw1'], ['sw2', 'sw2']]
    .filter(([cableId]) => linkIds.includes(cableId)).map(([, box]) => box);

  function trace(id) {
    $('#netmapLegend').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(id === `net:${b.dataset.net}`)));
    if (!id) { highlight([], [], ''); return; }
    if (id.startsWith('net:')) {
      const net = id.slice(4);
      const members = DEVICES.filter((d) => d.net === net);
      const used = [...new Set(members.flatMap((d) => nodes[d.id].path))];
      const text = members.length
        ? `${NET[net]} · ${members.length} devices`
        : 'Management, VLAN 99 · for the router and switches themselves · no other devices on it';
      highlight(members.length ? [...members.map((d) => d.id), ...through(used)] : ['r1', 'sw1', 'sw2'], members.length ? used : ['sw1', 'sw2'], text);
      return;
    }
    const n = nodes[id];
    highlight([id, ...through(n.path)], n.path, n.text);
  }

  const legend = $('#netmapLegend');
  [['office', 'Office'], ['guest', 'Guest'], ['mgmt', 'Management']].forEach(([net, name]) => {
    const total = DEVICES.filter((d) => d.net === net).length;
    const b = el('button', { type: 'button', 'aria-pressed': 'false', style: `--c:${COLOR[net]}` }, el('i'), name, el('b', null, String(total)));
    b.dataset.net = net;
    b.addEventListener('click', () => { pinned = pinned === `net:${net}` ? null : `net:${net}`; trace(pinned); });
    legend.append(b);
  });

  /* ---------------- discovering the site ---------------- */
  const time = clock($('.netmap-card'));
  const reveal = (id) => nodes[id].g.classList.add('show');
  function cable(id, p) {
    const l = links[id];
    l.path.style.strokeDashoffset = String(l.length * (1 - p));
    l.path.style.visibility = p > 0 ? 'visible' : 'hidden';
    if (l.pill) l.pill.classList.toggle('show', p >= 0.6);
  }

  function finished() {
    run++;
    Object.keys(links).forEach((id) => cable(id, 1));
    Object.keys(nodes).forEach(reveal);
    counter.textContent = String(DEVICES.length);
    done = true;
  }

  async function discover() {
    const mine = ++run;
    started = true;
    done = false;
    pinned = null;
    trace(null);
    if (isCalm()) { finished(); return; }
    const gone = () => mine !== run;
    Object.keys(links).forEach((id) => cable(id, 0));
    Object.values(nodes).forEach((n) => n.g.classList.remove('show'));
    packetLayer.textContent = '';
    counter.textContent = '0';

    const lay = (id, ms) => time.tween(ms, (p) => { if (!gone()) cable(id, p); });
    reveal('internet');
    await time.wait(250);
    if (gone()) return;
    await lay('wan', 300);
    if (gone()) return;
    reveal('r1');
    ping.classList.remove('on');
    void ping.getBoundingClientRect();
    ping.classList.add('on');
    await time.wait(350);
    await Promise.all([lay('sw1', 500), lay('sw2', 500)]);
    if (gone()) return;
    reveal('sw1');
    reveal('sw2');
    await time.wait(300);
    let found = 0;
    for (const dev of DEVICES) {
      if (gone()) return;
      const id = dev.net === 'guest' ? 'guest' : dev.id;
      if (dev.net !== 'guest' || dev.id === 'phone1') await lay(id, 260);
      if (gone()) return;
      reveal(dev.id);
      counter.textContent = String(++found);
      await time.wait(140);
    }
    if (!gone()) done = true;
  }

  /* ---------------- traffic ---------------- */
  let packets = [];
  let since = 0;
  let last = 0;
  function traffic(now) {
    const dt = Math.min(50, now - last || 16);
    last = now;
    if (done && time.active()) {
      since += dt;
      if (since > 420 && packets.length < 7) {
        since = 0;
        const dev = DEVICES[Math.floor(Math.random() * DEVICES.length)];
        const chain = nodes[dev.id].path.map((id) => links[id]);
        const total = chain.reduce((sum, l) => sum + l.length, 0);
        const dot = svg$('circle', { class: 'nm-packet', r: 4.5, style: `--c:${COLOR[dev.net]}` });
        packets.push({ dot, chain, total, gone: 0, up: Math.random() < 0.55 });
        packetLayer.append(dot);
      }
      packets = packets.filter((p) => {
        p.gone += dt * 0.26;
        if (p.gone >= p.total || !p.dot.isConnected) { p.dot.remove(); return false; }
        /* cables are drawn from the internet down, so going up means walking them backwards */
        let step = p.gone;
        for (const l of p.up ? p.chain : p.chain.slice().reverse()) {
          if (step <= l.length) {
            const at = l.path.getPointAtLength(p.up ? l.length - step : step);
            p.dot.setAttribute('cx', at.x);
            p.dot.setAttribute('cy', at.y);
            break;
          }
          step -= l.length;
        }
        return true;
      });
    }
    requestAnimationFrame(traffic);
  }

  function redraw() {
    run++;
    packets = [];
    pinned = null;
    draw();
    trace(null);
    if (started || isCalm()) finished();
    else {
      Object.keys(links).forEach((id) => cable(id, 0));
      counter.textContent = '0';
    }
  }

  redraw();
  phone.addEventListener('change', redraw);
  $('#netmapAgain').addEventListener('click', discover);
  whenSeen($('.netmap-card'), () => { if (!started) discover(); }, 0.25);
  onCalm((calm) => { if (calm) { packets = []; packetLayer.textContent = ''; finished(); } });
  requestAnimationFrame(traffic);
})();
