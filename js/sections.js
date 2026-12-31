/* Undo dial, network separation, handover fan, device list and contact form. */
(function () {
  'use strict';
  const { S, $, $$, el, clock, whenSeen, isCalm, onCalm } = window.App;
  const clamp = (v) => Math.max(0, Math.min(1, v));

  /* ---------------- what happens if a setup goes wrong ---------------- */
  const UNDO = {
    mikrotik: { seconds: 660, small: 'until it reverts', say: 'Puts the old settings back by itself about 10 to 11 minutes after the start, and restarts.' },
    cisco: { seconds: 900, small: 'until it restarts', say: 'Restarts by itself after about 15 minutes and comes back with its saved settings.' },
    timer: { seconds: 300, small: 'on the device’s own timer', say: 'The device runs its own 5-minute timer and takes the change back.' },
    power: { big: 'Off, on', small: 'by hand', say: 'No timer on these. Switch the device off and on to get the saved settings back.', ring: 0.5, color: 'var(--yellow)' },
    none: { big: 'No undo', small: 'check before you send', say: 'Fortinet has no undo. Read the commands carefully before you press Set it up.', ring: 1, color: 'var(--red)' },
  };
  const tabs = $$('.undo-tabs button');
  const fill = $('.dial-fill');
  const big = $('#dialBig');
  const small = $('#dialSmall');
  const ROUND = 427.3;
  const dialTime = clock($('#undo'));
  let dialRun = 0;
  const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

  async function dial(name) {
    const mine = ++dialRun;
    const u = UNDO[name];
    tabs.forEach((t) => t.setAttribute('aria-selected', String(t.dataset.undo === name)));
    $('#undoSay').textContent = u.say;
    small.textContent = u.small;
    fill.style.stroke = u.color || 'var(--orange)';
    big.style.fontSize = u.seconds ? '' : '1.55rem';
    if (!u.seconds) {
      big.textContent = u.big;
      fill.style.strokeDasharray = name === 'none' ? '6 12' : `${ROUND}`;
      fill.style.strokeDashoffset = String(ROUND * (1 - u.ring) * (name === 'none' ? 0 : 1));
      return;
    }
    fill.style.strokeDasharray = `${ROUND}`;
    big.textContent = mmss(u.seconds);
    fill.style.strokeDashoffset = '0';
    while (mine === dialRun && !isCalm()) {
      await dialTime.wait(700);
      await dialTime.tween(5200, (p) => {
        if (mine !== dialRun) return;
        big.textContent = mmss(Math.ceil(u.seconds * (1 - p)));
        fill.style.strokeDashoffset = String(ROUND * p);
      });
      if (mine !== dialRun) return;
      big.textContent = 'Back';
      small.textContent = 'old settings again';
      fill.style.stroke = 'var(--green)';
      fill.style.strokeDashoffset = '0';
      await dialTime.wait(1700);
      if (mine !== dialRun) return;
      small.textContent = u.small;
      fill.style.stroke = 'var(--orange)';
      big.textContent = mmss(u.seconds);
    }
  }
  tabs.forEach((t) => t.addEventListener('click', () => dial(t.dataset.undo)));
  dial('mikrotik');
  onCalm(() => dial(tabs.find((t) => t.getAttribute('aria-selected') === 'true').dataset.undo));

  /* ---------------- who can reach what ---------------- */
  const NS = 'http://www.w3.org/2000/svg';
  const make = (tag, attrs, ...kids) => {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs || {})) n.setAttribute(k, v);
    n.append(...kids);
    return n;
  };
  const NODES = {
    internet: { x: 320, y: 58, w: 150, title: 'Internet', sub: 'your provider', icon: 'M-12 6a8 8 0 0 1 2-15a11 11 0 0 1 21 2a6.5 6.5 0 0 1 0 13z' },
    router: { x: 320, y: 206, w: 170, title: 'Router', sub: 'firewall rules', icon: 'M-16 0h32v10h-32zM-9 5h.1M-3 5h.1M-10 0l-3-10M10 0l3-10' },
    office: { x: 83, y: 362, w: 140, title: 'Office', sub: 'staff computers', icon: 'M-13 -9h26v16h-26zM-7 12h14M0 7v5' },
    guest: { x: 241, y: 362, w: 140, title: 'Guest Wi-Fi', sub: 'visitors', icon: 'M-14 -3a20 20 0 0 1 28 0M-9 3a13 13 0 0 1 18 0M-4 8a6 6 0 0 1 8 0M0 12h.1' },
    cameras: { x: 399, y: 362, w: 140, title: 'Cameras', sub: 'no internet', icon: 'M-14 -8h20v14h-20zM6 -4l9 -4v14l-9 -4M-6 6v7' },
    recorder: { x: 557, y: 362, w: 140, title: 'Recorder', sub: 'on camera net', icon: 'M-15 -7h30v17h-30zM-9 2a3.4 3.4 0 1 0 .1 0M4 -1h7M4 4h7' },
  };
  const CHECKS = [
    { from: 'guest', to: 'internet', ok: true, label: 'Guest Wi-Fi reaches the internet' },
    { from: 'guest', to: 'office', ok: false, label: 'Guest Wi-Fi cannot reach the office' },
    { from: 'office', to: 'recorder', ok: true, label: 'The office can watch the recorder' },
    { from: 'cameras', to: 'office', ok: false, label: 'Cameras cannot reach the office' },
    { from: 'cameras', to: 'internet', ok: false, label: 'Cameras have no internet' },
    { from: 'recorder', to: 'internet', ok: true, label: 'Only the recorder gets out' },
    { from: 'office', to: 'internet', ok: true, label: 'The office reaches the internet' },
  ];

  const svg = make('svg', { viewBox: '0 0 640 430', role: 'img', 'aria-label': 'A diagram of which networks can reach which' });
  const wires = {};
  const boxes = {};
  for (const [name, n] of Object.entries(NODES)) {
    if (name === 'router') continue;
    const r = NODES.router;
    const up = n.y < r.y;
    const d = up
      ? `M ${n.x} ${n.y + 42} L ${r.x} ${r.y - 46}`
      : `M ${n.x} ${n.y - 52} C ${n.x} ${n.y - 112}, ${r.x} ${r.y + 108}, ${r.x} ${r.y + 46}`;
    wires[name] = make('path', { class: 'wire', d });
    svg.append(wires[name]);
  }
  for (const [name, n] of Object.entries(NODES)) {
    const h = name === 'internet' || name === 'router' ? 88 : 104;
    const g = make('g', { transform: `translate(${n.x} ${n.y})` },
      make('rect', { class: 'box', x: -n.w / 2 + 4, y: -h / 2, width: n.w - 8, height: h, rx: 16 }),
      make('path', { class: 'icon', d: n.icon, transform: `translate(0 ${-h / 2 + 24})` }),
      make('text', { y: h / 2 - 30 }, n.title),
      make('text', { class: 'sub', y: h / 2 - 13 }, n.sub));
    boxes[name] = g;
    svg.append(g);
  }
  const packet = make('circle', { class: 'packet', r: 9, opacity: 0 });
  const stopMark = make('g', { class: 'stop' },
    make('circle', { r: 21, fill: '#ff5468' }),
    make('path', { d: 'M-8 -8L8 8M8 -8L-8 8', stroke: '#fff', 'stroke-width': 4.5, 'stroke-linecap': 'round' }));
  const stopHold = make('g', {}, stopMark);
  svg.append(packet, stopHold);
  $('#flowMap').append(svg);

  const list = $('#flowList');
  const items = CHECKS.map((c, i) => {
    const b = el('button', { type: 'button', class: c.ok ? 'pass' : null }, el('b', null, c.ok ? 'ALLOWED' : 'BLOCKED'), c.label);
    b.addEventListener('click', () => flow(i, true));
    list.append(el('li', null, b));
    return b;
  });

  const flowTime = clock($('#flowMap'));
  let flowRun = 0;

  function along(path, p, backwards) {
    const len = path.getTotalLength();
    const pt = path.getPointAtLength(len * (backwards ? 1 - p : p));
    packet.setAttribute('cx', pt.x);
    packet.setAttribute('cy', pt.y);
  }

  async function flow(index, byHand) {
    const mine = ++flowRun;
    const c = CHECKS[index];
    const color = c.ok ? '#2ee59d' : '#ff5468';
    items.forEach((b, i) => b.classList.toggle('on', i === index));
    Object.values(wires).forEach((w) => { w.classList.remove('hot'); w.style.removeProperty('--c'); });
    Object.values(boxes).forEach((g) => g.classList.remove('src', 'dst', 'deny'));
    stopMark.classList.remove('show');
    boxes[c.from].classList.add('src');
    const first = wires[c.from];
    const second = wires[c.to];
    first.classList.add('hot');
    first.style.setProperty('--c', '#3db8ff');
    packet.setAttribute('fill', '#3db8ff');
    packet.style.color = '#3db8ff';

    const arrive = () => {
      if (c.ok) {
        second.classList.add('hot');
        second.style.setProperty('--c', color);
        boxes[c.to].classList.add('dst');
      } else {
        const r = NODES.router;
        stopHold.setAttribute('transform', `translate(${r.x + 66} ${r.y - 34})`);
        stopMark.classList.add('show');
        boxes[c.to].classList.add('deny');
      }
    };

    if (isCalm()) { packet.setAttribute('opacity', 0); arrive(); return; }
    packet.setAttribute('opacity', 1);
    /* wires are drawn from the node to the router; the internet one too */
    await flowTime.tween(750, (p) => { if (mine === flowRun) along(first, p, false); });
    if (mine !== flowRun) return;
    packet.setAttribute('fill', color);
    packet.style.color = color;
    arrive();
    if (c.ok) await flowTime.tween(750, (p) => { if (mine === flowRun) along(second, p, true); });
    if (mine !== flowRun) return;
    packet.setAttribute('opacity', 0);
    await flowTime.wait(byHand ? 3600 : 1100);
    if (mine !== flowRun) return;
    flow((index + 1) % CHECKS.length, false);
  }
  whenSeen($('#flowMap'), () => { if (!flowRun) flow(0, false); }, 0.35);
  onCalm(() => flow(0, false));

  /* ---------------- the handover pages fan out ---------------- */
  const fan = $('#fan');
  const docs = $$('.doc', fan);
  let fanQueued = false;
  function spread() {
    fanQueued = false;
    const r = fan.getBoundingClientRect();
    const p = isCalm() ? 1 : clamp((innerHeight - r.top) / (innerHeight * 0.75));
    const e = 1 - Math.pow(1 - p, 3);
    const w = docs[0].offsetWidth;
    const step = Math.min(176, Math.max(0, (Math.min(fan.clientWidth, 1120) - w - 16) / (docs.length - 1)));
    docs.forEach((doc, i) => {
      const k = i - (docs.length - 1) / 2;
      doc.style.setProperty('--x', `${k * step * e}px`);
      doc.style.setProperty('--y', `${k * k * (w < 220 ? 3 : 7) * e}px`);
      doc.style.setProperty('--a', `${k * (1.5 + 3 * e)}deg`);
    });
  }
  const fanQueue = () => { if (!fanQueued) { fanQueued = true; requestAnimationFrame(spread); } };
  addEventListener('scroll', fanQueue, { passive: true });
  addEventListener('resize', fanQueue);
  onCalm(fanQueue);
  spread();

  /* ---------------- device list ---------------- */
  const BRANDS = [
    ['MikroTik', 3, 'Routers and CRS switches', 'Not CSS switches'],
    ['Cisco', 3, 'Switches and routers', 'Not CBS or Catalyst 1200 and 1300'],
    ['Huawei', 3, 'S switches and AR routers', 'Some router features are left to you'],
    ['TP-Link', 3, 'JetStream switches', 'Not TP-Link routers'],
    ['Ruijie', 2, 'Switches', 'Parts are left to you'],
    ['H3C', 2, 'Switches', 'Parts are left to you'],
    ['HPE Aruba', 2, 'Aruba CX switches', 'Not AOS-S'],
    ['Juniper', 2, 'Newer EX switches', 'Parts are left to you'],
    ['Fortinet', 2, 'FortiSwitch, and a factory-new FortiGate as the only router', 'No undo if a setup goes wrong'],
    ['Arista', 2, 'EOS switches', 'Parts are left to you'],
    ['Allied Telesis', 2, 'AlliedWare Plus switches', 'Parts are left to you'],
    ['Peplink', 1, 'Internet settings', 'The rest you set yourself'],
  ];
  const LEVEL = { 3: ['Sets up', 'var(--green-ink)'], 2: ['Partly', 'var(--orange-deep)'], 1: ['Internet only', '#868ea4'] };
  const grid = $('#brandGrid');
  function drawBrands(filter) {
    grid.textContent = '';
    BRANDS.filter((b) => filter === 'all' || String(b[1]) === filter).forEach(([name, level, what, left], i) => {
      const [word, color] = LEVEL[level];
      grid.append(el('li', { class: 'brand-card', style: `--i:${i};--c:${color}` },
        el('h3', null, name),
        el('div', { class: 'meter', role: 'img', 'aria-label': word },
          [1, 2, 3].map((n) => el('i', { class: n <= level ? 'f' : null })), el('span', null, word)),
        el('p', null, what),
        el('p', { class: 'left' }, left)));
    });
  }
  $$('.filters button').forEach((b) => b.addEventListener('click', () => {
    $$('.filters button').forEach((o) => o.classList.toggle('on', o === b));
    drawBrands(b.dataset.filter);
  }));
  drawBrands('all');

  /* ---------------- contact ---------------- */
  const form = $('#contactForm');
  const statusLine = $('#formStatus');
  ['MikroTik', 'Cisco', 'Huawei', 'TP-Link', 'Ruijie', 'HPE Aruba', 'Fortinet', 'CCTV', 'Other'].forEach((name) => {
    const b = el('button', { type: 'button', 'aria-pressed': 'false' }, name);
    b.addEventListener('click', () => b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true')));
    $('#pick').append(b);
  });

  const phone = String(S.whatsapp).replace(/\D/g, '');
  if (phone || S.email) {
    $('[data-send="whatsapp"]').hidden = !phone;
    $('[data-send="email"]').hidden = !S.email;
    if (!phone) $('[data-send="email"]').className = 'btn btn-primary';
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const way = (e.submitter && e.submitter.dataset.send) || (phone ? 'whatsapp' : 'email');
    const name = form.elements.name;
    const warn = (text) => { statusLine.className = 'form-status warn'; statusLine.textContent = text; };
    if (!name.value.trim()) {
      name.classList.remove('bad');
      void name.offsetWidth;
      name.classList.add('bad');
      name.focus();
      warn('Please add your name.');
      return;
    }
    name.classList.remove('bad');
    const devices = $$('#pick [aria-pressed="true"]').map((b) => b.textContent);
    const text = [
      `Hi, I would like early access to ${S.name}.`,
      `Name: ${name.value.trim()}`,
      form.elements.business.value.trim() && `Business: ${form.elements.business.value.trim()}`,
      devices.length && `Devices: ${devices.join(', ')}`,
      form.elements.message.value.trim() && `Note: ${form.elements.message.value.trim()}`,
    ].filter(Boolean).join('\n');

    if (way === 'whatsapp' && phone) {
      window.open(`https://wa.me/${phone}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
      statusLine.className = 'form-status';
      statusLine.textContent = 'WhatsApp opens with your message ready. Press send there.';
    } else if (way === 'email' && S.email) {
      location.href = `mailto:${S.email}?subject=${encodeURIComponent(`${S.name} early access`)}&body=${encodeURIComponent(text)}`;
      statusLine.className = 'form-status';
      statusLine.textContent = 'Your mail app opens with the message ready. Press send there.';
    } else {
      warn('This button is not connected yet, so nothing was sent.');
    }
  });
})();
