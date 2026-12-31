/* The hero scene: a router and a switch get plugged in, recognised and set up. */
(function () {
  'use strict';
  const { $, $$, el, brand, clock, isCalm, onCalm } = window.App;
  const DATA = window.DEMO_DATA.cctv;
  const router = DATA.routers.cisco;
  const sw = DATA.switches.SW1.mikrotik;

  const rig = $('#rig');
  const stage = rig.parentElement;
  const fit = () => rig.style.setProperty('--s', String(stage.clientWidth / 640));
  fit();
  addEventListener('resize', fit);
  if (window.ResizeObserver) new ResizeObserver(fit).observe(stage);

  const space = el('div', { class: 'rig-3d' });
  rig.append(space);

  const at = (x, y, extra = '') => `left:${x}px;top:${y}px;${extra}`;
  const tick = () => {
    const i = el('i');
    i.innerHTML = '<svg viewBox="0 0 20 20"><use href="#tick"/></svg>';
    return i;
  };

  /* ---------------- devices ---------------- */
  function unit(cls, x, y, w, h, label) {
    const node = el('div', { class: `unit ${cls}`, style: at(x, y, `width:${w}px;height:${h}px`) },
      el('span', { class: 'unit-label' }, label),
      el('span', { class: 'unit-model' }, 'not plugged in'),
      el('span', { class: 'unit-badge' }, 'SET UP'),
      el('span', { class: 'pwr' }));
    space.append(node);
    return node;
  }
  function port(parent, x, y, label, small) {
    const p = el('span', { class: `port${small ? ' small' : ''}`, style: at(x, y) });
    parent.append(p);
    if (label) parent.append(el('span', { class: 'port-no', style: at(x - (small ? 2 : 0), y + (small ? 20 : 25)) }, label));
    return p;
  }

  const r1 = unit('r1', 30, 52, 360, 110, 'R1');
  const rCon = port(r1, 150, 50, 'CON');
  const rWan = port(r1, 220, 50, '0/0/0');
  const rLan = port(r1, 262, 50, '0/0/1');

  const s1 = unit('s1', 30, 210, 580, 102, 'SW1');
  const sCon = port(s1, 100, 58, 'CON');
  const ports = [];
  for (let n = 1; n <= 24; n++) {
    const col = Math.floor((n - 1) / 2);
    const row = (n - 1) % 2;
    ports.push(port(s1, 162 + col * 30 + Math.floor(col / 4) * 9, row ? 70 : 46, '', true));
  }
  const COLOR = (n) => (n <= 8 ? 'var(--blue)' : n <= 22 ? 'var(--violet)' : n === 24 ? 'var(--orange)' : null);
  const centre = (unitNode, p, small) => [
    parseFloat(unitNode.style.left) + parseFloat(p.style.left) + (small ? 11 : 13),
    parseFloat(unitNode.style.top) + parseFloat(p.style.top) + (small ? 9 : 11),
  ];

  const cloud = el('div', { class: 'net-cloud', style: at(446, 100) }, 'Internet');
  space.append(cloud);

  /* ---------------- cables ---------------- */
  const NS = 'http://www.w3.org/2000/svg';
  const make = (tag, attrs) => {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    return n;
  };
  const svg = make('svg', { class: 'rig-cables', viewBox: '0 0 640 640' });
  space.append(svg);

  function cable(color) {
    const g = make('g', {});
    const line = make('path', { class: 'cable', stroke: color });
    const hi = make('path', { class: 'cable-hi' });
    const plug = make('g', {});
    plug.append(
      make('rect', { x: -9, y: -8, width: 18, height: 16, rx: 3, fill: color }),
      make('rect', { x: -4, y: -5, width: 10, height: 10, rx: 1.5, fill: 'rgba(255,255,255,.55)' })
    );
    const dot = make('circle', { class: 'pulse-dot', r: 2.8, opacity: 0 });
    g.append(line, hi, plug, dot);
    svg.append(g);
    let length = 0;
    const api = {
      g, line, dot,
      shape(d) {
        line.setAttribute('d', d);
        hi.setAttribute('d', d);
        length = line.getTotalLength();
        line.style.strokeDasharray = hi.style.strokeDasharray = `${length} ${length}`;
      },
      draw(p) {
        line.style.strokeDashoffset = hi.style.strokeDashoffset = String(length * (1 - p));
        g.style.opacity = p > 0.001 ? '1' : '0';
        const a = line.getPointAtLength(length * p);
        const b = line.getPointAtLength(Math.max(0, length * p - 6));
        plug.setAttribute('transform', `translate(${a.x} ${a.y}) rotate(${Math.atan2(a.y - b.y, a.x - b.x) * 180 / Math.PI})`);
      },
      packet(p) {
        const a = line.getPointAtLength(length * p);
        dot.setAttribute('cx', a.x);
        dot.setAttribute('cy', a.y);
        dot.setAttribute('opacity', p > 0.02 && p < 0.98 ? 1 : 0);
      },
    };
    return api;
  }

  const [rcx, rcy] = centre(r1, rCon);
  const [wx, wy] = centre(r1, rWan);
  const [lx, ly] = centre(r1, rLan);
  const [scx, scy] = centre(s1, sCon);
  const [ux, uy] = centre(s1, ports[23], true);

  const wan = cable('#8d96b3');
  wan.shape(`M ${wx} ${wy} C ${wx} ${wy + 82}, 472 196, 478 126`);
  const patch = cable('#ff6b2c');
  patch.shape(`M ${lx} ${ly} C ${lx} ${ly + 96}, ${ux} 150, ${ux} ${uy}`);
  const con = cable('#3db8ff');
  const conToRouter = `M 92 350 C 6 300, 18 128, ${rcx} ${rcy}`;
  const conToSwitch = `M 92 350 C 92 296, ${scx} 330, ${scx} ${scy}`;
  con.shape(conToRouter);

  /* ---------------- the app window ---------------- */
  const status = el('div', { class: 'app-status' });
  const term = el('div', { class: 'app-term' });
  const barFill = el('i');
  const countL = el('span');
  const countR = el('span');
  space.append(el('div', { class: 'app-card' },
    el('div', { class: 'window-bar' },
      el('span', { class: 'dots' }, el('i'), el('i'), el('i')),
      el('span', { class: 'bar-title' }, `${window.App.S.name} · demo run`)),
    el('div', { class: 'app-body' },
      status, term,
      el('div', { class: 'app-bar' }, barFill),
      el('div', { class: 'app-count' }, countL, countR))));

  function say(text, kind) {
    status.className = `app-status${kind === 'ok' ? ' ok' : ''}`;
    status.textContent = '';
    if (kind === 'busy') status.append(el('span', { class: 'spin' }));
    status.append(text);
  }
  function line(text, cls, mark) {
    const row = el('div', { class: cls || null });
    if (mark) row.append(el('span', { class: 'p' }, mark), ' ');
    row.append(text);
    term.append(row);
    while (term.children.length > 9) term.firstChild.remove();
  }

  /* ---------------- floating notes ---------------- */
  function note(text, x, y) {
    const n = el('div', { class: 'chip-float', style: at(x, y) }, tick(), text);
    space.append(n);
    return n;
  }
  const notes = {
    router: note('Cisco router recognised', 406, 44),
    backup: note('Backup saved', 404, 158),
    swit: note('MikroTik switch recognised', 0, 178),
    all: note('All set up. Print the handover', 326, 316),
  };

  const sample = (commands, n) => commands.filter((c) => !/^(exit|end|configure terminal)$/i.test(c.trim())).slice(0, n).map(brand);

  function reset() {
    [r1, s1].forEach((u) => {
      u.classList.remove('on', 'known', 'done');
      $('.unit-model', u).textContent = 'not plugged in';
    });
    $$('.port', space).forEach((p) => { p.classList.remove('lit', 'amber', 'flicker'); p.style.removeProperty('--c'); });
    Object.values(notes).forEach((n) => n.classList.remove('show'));
    cloud.classList.remove('on');
    [con, patch, wan].forEach((c) => { c.draw(0); c.dot.setAttribute('opacity', 0); });
    term.textContent = '';
    barFill.style.transform = 'scaleX(0)';
    countL.textContent = 'Virtual devices, nothing real';
    countR.textContent = '';
    say('Plug the console cable into R1', 'busy');
  }

  function known(u, text) {
    u.classList.add('known');
    $('.unit-model', u).textContent = text;
  }
  function light(p, color, flicker, i) {
    p.classList.remove('amber');
    p.classList.add('lit');
    if (flicker) { p.classList.add('flicker'); p.style.setProperty('--i', i); }
    if (color) p.style.setProperty('--c', color);
  }

  /* the finished picture, for people who asked for no motion */
  function finished() {
    reset();
    [r1, s1].forEach((u) => u.classList.add('on', 'done'));
    known(r1, 'Cisco ISR4321/K9');
    known(s1, 'MikroTik CRS326-24G-2S+');
    light(rWan); light(rLan);
    ports.forEach((p, i) => { if (COLOR(i + 1)) light(p, COLOR(i + 1)); else p.classList.add('off'); });
    con.shape(conToSwitch);
    [con, patch, wan].forEach((c) => c.draw(1));
    light(sCon, 'var(--blue)');
    cloud.classList.add('on');
    say('All set up', 'ok');
    sample(sw.commands, 5).forEach((c) => line(c, '', '>'));
    sw.tests.slice(0, 3).forEach((t) => line(`PASS  ${t}`, 'g'));
    barFill.style.transform = 'scaleX(1)';
    countL.textContent = `${router.commands.length + sw.commands.length} commands`;
    countR.textContent = 'none typed by hand';
    notes.all.classList.add('show');
  }

  const time = clock(stage);
  let run = 0;

  async function play() {
    const mine = ++run;
    const gone = () => mine !== run;
    const pause = async (ms) => { await time.wait(ms); return gone(); };
    const ease = (p) => 1 - Math.pow(1 - p, 3);

    async function send(device, name, total, lights) {
      say(`Setting up ${name}`, 'busy');
      const lines = sample(device.commands, total);
      for (let i = 0; i < lines.length; i++) {
        if (gone()) return true;
        line(lines[i], '', '>');
        const p = (i + 1) / lines.length;
        barFill.style.transform = `scaleX(${p})`;
        countR.textContent = `${Math.round(p * device.commands.length)} of ${device.commands.length} commands`;
        if (lights) lights(i, lines.length);
        if (await pause(150)) return true;
      }
      return false;
    }

    while (!gone()) {
      reset();
      con.shape(conToRouter);
      if (await pause(700)) return;
      await time.tween(900, (p) => { if (!gone()) con.draw(ease(p)); });
      if (gone()) return;
      r1.classList.add('on');
      rCon.classList.add('amber');
      say('Reading the device…', 'busy');
      line(`${router.model}  serial ${router.serial}`, 'd');
      if (await pause(800)) return;
      known(r1, 'Cisco ISR4321/K9');
      light(rCon, 'var(--blue)');
      notes.router.classList.add('show');
      say('Correct device: this is R1', 'ok');
      if (await pause(800)) return;
      notes.backup.classList.add('show');
      countL.textContent = 'Backup saved first';
      if (await pause(600)) return;
      if (await send(router, 'R1', 14)) return;
      await time.tween(700, (p) => { if (!gone()) { patch.draw(ease(p)); wan.draw(ease(p)); } });
      if (gone()) return;
      light(rWan); light(rLan); cloud.classList.add('on');
      for (const t of router.tests.slice(-3)) {
        line(`PASS  ${t}`, 'g');
        if (await pause(220)) return;
      }
      r1.classList.add('done');
      say('R1 is set up', 'ok');
      if (await pause(1000)) return;

      notes.router.classList.remove('show');
      notes.backup.classList.remove('show');
      rCon.classList.remove('lit');
      say('Move the console cable to SW1', 'busy');
      barFill.style.transform = 'scaleX(0)';
      countR.textContent = '';
      await time.tween(450, (p) => { if (!gone()) con.draw(1 - p); });
      if (gone()) return;
      con.shape(conToSwitch);
      await time.tween(600, (p) => { if (!gone()) con.draw(ease(p)); });
      if (gone()) return;
      s1.classList.add('on');
      sCon.classList.add('amber');
      say('Reading the device…', 'busy');
      line(`${sw.model}  serial ${sw.serial}`, 'd');
      if (await pause(700)) return;
      known(s1, 'MikroTik CRS326-24G-2S+');
      light(sCon, 'var(--blue)');
      notes.swit.classList.add('show');
      say('Correct device: this is SW1', 'ok');
      if (await pause(900)) return;
      let next = 0;
      if (await send(sw, 'SW1', 16, (i, n) => {
        const upto = Math.round(((i + 1) / n) * 24);
        for (; next < upto; next++) {
          const color = COLOR(next + 1);
          if (color) light(ports[next], color, next % 3 !== 1, next);
          else ports[next].classList.add('off');
        }
      })) return;
      for (const t of sw.tests.slice(-3)) {
        line(`PASS  ${t}`, 'g');
        if (await pause(220)) return;
      }
      s1.classList.add('done');
      say('All set up', 'ok');
      countL.textContent = `${router.commands.length + sw.commands.length} commands`;
      countR.textContent = 'none typed by hand';
      notes.swit.classList.remove('show');
      notes.all.classList.add('show');
      await time.tween(4200, (p) => {
        if (gone()) return;
        patch.packet((p * 4) % 1);
        wan.packet((p * 4 + 0.5) % 1);
      });
    }
  }

  function start() {
    if (isCalm()) { run++; finished(); } else play();
  }
  reset();
  start();
  onCalm(start);

  /* ---------------- tilt towards the pointer ---------------- */
  const hero = $('#top');
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  hero.addEventListener('pointermove', (e) => {
    if (isCalm() || !fine.matches) return;
    const dx = e.clientX / innerWidth - 0.5;
    const dy = e.clientY / innerHeight - 0.5;
    rig.style.setProperty('--ry', `${-7 + dx * 12}deg`);
    rig.style.setProperty('--rx', `${3 - dy * 9}deg`);
  });

  /* ---------------- the quiet network behind it all ---------------- */
  const canvas = $('.hero-net');
  const ctx = canvas.getContext('2d');
  let nodes = [];
  let edges = [];
  let packets = [];
  let width = 0;
  let height = 0;

  function seed() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    let s = 7;
    const rand = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    const gap = width < 700 ? 110 : 140;
    nodes = [];
    for (let y = gap / 2; y < height; y += gap) {
      for (let x = gap / 2; x < width; x += gap) {
        nodes.push({ x: x + (rand() - 0.5) * gap * 0.8, y: y + (rand() - 0.5) * gap * 0.8, p: rand() * 6.28 });
      }
    }
    edges = [];
    nodes.forEach((a, i) => {
      nodes.slice(i + 1).forEach((b) => { if (Math.hypot(a.x - b.x, a.y - b.y) < gap * 1.25 && rand() > 0.45) edges.push([a, b]); });
    });
    packets = edges.length ? Array.from({ length: Math.min(14, Math.ceil(edges.length / 7)) }, () => ({ e: Math.floor(rand() * edges.length), t: rand(), v: 0.1 + rand() * 0.25, c: ['#ff6b2c', '#2ee59d', '#3db8ff'][Math.floor(rand() * 3)] })) : [];
    draw(0);
  }

  function draw(now) {
    ctx.clearRect(0, 0, width, height);
    ctx.strokeStyle = 'rgba(150,170,220,.10)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const [a, b] of edges) { ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); }
    ctx.stroke();
    for (const n of nodes) {
      ctx.fillStyle = `rgba(170,190,240,${0.16 + 0.12 * Math.sin(now / 900 + n.p)})`;
      ctx.fillRect(n.x - 2, n.y - 2, 4, 4);
    }
    for (const pk of packets) {
      const [a, b] = edges[pk.e];
      const x = a.x + (b.x - a.x) * pk.t;
      const y = a.y + (b.y - a.y) * pk.t;
      ctx.fillStyle = pk.c;
      ctx.shadowColor = pk.c;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(x, y, 2.2, 0, 6.29);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
  }

  const netTime = clock(hero);
  let last = 0;
  (function loop(now) {
    if (netTime.active()) {
      const dt = Math.min(0.05, (now - last) / 1000 || 0);
      for (const pk of packets) {
        pk.t += pk.v * dt * 2;
        if (pk.t >= 1) {
          pk.t = 0;
          const end = edges[pk.e][1];
          const options = edges.map((e, i) => (e[0] === end ? i : -1)).filter((i) => i >= 0);
          pk.e = options.length ? options[Math.floor(Math.random() * options.length)] : Math.floor(Math.random() * edges.length);
        }
      }
      draw(now);
      last = now;
      requestAnimationFrame(loop);
    } else {
      last = now;
      setTimeout(() => requestAnimationFrame(loop), 300);
    }
  })(0);
  let resizeTimer = 0;
  addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(seed, 200); });
  seed();
})();
