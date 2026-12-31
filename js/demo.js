/* The live demo: plug virtual devices into a plan. Everything shown was recorded from the app. */
(function () {
  'use strict';
  const { $, $$, el, brand, isCalm } = window.App;
  const DATA = window.DEMO_DATA;

  const SHELF = [
    { id: 'mk-r', kind: 'router', brand: 'mikrotik', name: 'MikroTik hEX', sub: 'Router' },
    { id: 'cs-r', kind: 'router', brand: 'cisco', name: 'Cisco ISR4321', sub: 'Router' },
    { id: 'mk-s', kind: 'switch', brand: 'mikrotik', name: 'MikroTik CRS326', sub: '24-port switch' },
    { id: 'cs-s', kind: 'switch', brand: 'cisco', name: 'Catalyst 2960', sub: 'Cisco switch' },
    { id: 'box', kind: 'unknown', name: 'Unmarked box', sub: 'No idea' },
  ];
  const NET_COLOR = { Office: 'var(--blue)', Staff: 'var(--blue)', Guest: 'var(--yellow)', Cameras: 'var(--violet)', Lab: 'var(--green)' };

  const view = $('#demoView');
  const stageName = $('#demoStage');
  const templates = $('#demoTemplates');
  const shelf = $('#demoShelf');

  let key = 'office';
  let slots = {};      // R1, SW1, SW2: { item, done }
  let current = null;  // slot on screen
  let busy = false;
  let token = 0;       // cancels timers when the person moves on

  const plan = () => DATA[key];
  const names = () => ['R1', ...Object.keys(plan().switches)];
  const deviceFor = (slot, item) => (slot === 'R1' ? plan().routers[item.brand] : plan().switches[slot][item.brand]);
  const later = (ms) => new Promise((r) => setTimeout(r, isCalm() ? 0 : ms));
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : (word.endsWith('ch') ? 'es' : 's')}`;

  /* ---------------- left column ---------------- */
  Object.keys(DATA).forEach((k) => {
    const b = el('button', { type: 'button', 'aria-pressed': 'false' }, DATA[k].title);
    b.addEventListener('click', () => choose(k));
    b.dataset.key = k;
    templates.append(b);
  });
  SHELF.forEach((item, i) => {
    const ico = el('span', { class: `dev-ico ${item.kind}`, 'aria-hidden': 'true' }, item.kind === 'unknown' ? '?' : null);
    const b = el('button', { type: 'button' }, ico, el('span', null, item.name, el('small', null, item.sub)));
    b.dataset.id = item.id;
    if (i === 0) b.classList.add('hint');
    b.addEventListener('click', () => plug(item));
    shelf.append(b);
  });
  $('#demoReset').addEventListener('click', () => choose(key));

  /* ---------------- middle column ---------------- */
  function drawMap() {
    const topo = $('#demoTopo');
    topo.textContent = '';
    const node = (name, i) => {
      const slot = slots[name];
      const kind = name === 'R1' ? 'router' : 'switch';
      const cls = `node${slot && slot.done ? ' done' : current === name ? ' now' : ''}`;
      const sub = slot ? slot.item.name : `${kind} not plugged in`;
      return el('div', { class: cls, style: `--i:${i}` }, el('b', null, name), el('small', null, slot && slot.done ? `${sub}, set up` : sub));
    };
    const link = (live, i) => el('div', { class: `link${live ? ' live' : ''}`, style: `--i:${i}` });
    const routerDone = !!(slots.R1 && slots.R1.done);
    topo.append(el('div', { class: 'node cloud', style: '--i:0' }, el('b', null, 'Internet')), link(routerDone, 1), node('R1', 1));
    const switches = names().slice(1);
    const row = el('div', { style: 'display:flex;gap:10px;justify-content:center;width:100%' });
    switches.forEach((name, n) => {
      const live = routerDone && slots[name] && slots[name].done;
      row.append(el('div', { style: 'display:flex;flex-direction:column;align-items:center;flex:1;min-width:0;max-width:210px' }, link(live, 2 + n), node(name, 2 + n)));
    });
    topo.append(row);

    const nets = $('#demoSubnets');
    nets.textContent = '';
    for (const n of plan().subnets) {
      const flags = !n.internet ? ' · no internet' : n.isolated ? ' · kept apart' : n.watch_only ? ' · watch only' : '';
      nets.append(el('li', null,
        el('i', { style: `--c:${NET_COLOR[n.name] || '#8890a6'}` }),
        el('b', null, n.name), `VLAN ${n.vlan}${flags}`,
        el('span', null, `${n.network}/${n.prefix}`)));
    }
    const warn = $('#demoWarnings');
    warn.textContent = '';
    for (const w of plan().notices.filter((n) => n.level === 'warn')) {
      warn.append(el('li', null, el('b', null, brand(w.title)), brand(w.line)));
    }
  }

  function drawShelf() {
    $$('button', shelf).forEach((b) => {
      const used = names().find((n) => slots[n] && slots[n].item.id === b.dataset.id);
      b.classList.toggle('used', !!used && slots[used].done);
      b.classList.toggle('plugged', !!used && used === current);
      b.disabled = busy;
    });
    $$('button', templates).forEach((b) => { b.setAttribute('aria-pressed', String(b.dataset.key === key)); b.disabled = busy; });
    $('#demoReset').disabled = busy;
  }

  /* ---------------- right column ---------------- */
  function screen(stage, ...content) {
    stageName.textContent = stage;
    view.textContent = '';
    view.scrollTop = 0;
    view.append(...content);
  }
  function refresh() { drawMap(); drawShelf(); }

  function idle() {
    const left = names().filter((n) => !(slots[n] && slots[n].done));
    const text = left.length === names().length
      ? 'Pick a device, as if you were plugging its console cable into your laptop.'
      : `Now plug in the next one. Still to do: ${left.join(', ')}.`;
    screen('Connect', el('div', { class: 'idle' }, el('div', { class: 'socket-mini', 'aria-hidden': 'true' }), el('p', null, text)));
  }

  function verdict(kind, title, meta, say, undo) {
    return el('div', { class: `verdict ${kind}` },
      el('h4', null, title),
      meta ? el('p', { class: 'meta' }, meta) : null,
      say ? el('p', { class: 'say' }, say) : null,
      undo ? el('p', { class: 'undo' }, undo) : null);
  }

  function stop(title, message) {
    current = null;
    refresh();
    screen(title, verdict(title === 'Unknown device' ? 'meh' : 'bad', title, null, message));
  }

  async function plug(item) {
    if (busy) return;
    $$('.hint', shelf).forEach((b) => b.classList.remove('hint'));
    const mine = ++token;
    /* a device that was never set up counts as unplugged once you plug in something else */
    names().forEach((n) => { if (slots[n] && !slots[n].done && slots[n].item.id !== item.id) delete slots[n]; });
    const taken = names().find((n) => slots[n] && slots[n].item.id === item.id);
    bringIntoView();

    if (item.kind === 'unknown') { stop('Unknown device', plan().unknown); return; }

    let slot = taken;
    if (slot && slots[slot].done) {
      current = null;
      refresh();
      screen('Connect', verdict('meh', 'Already set up', null, `This is the same device you already set up as ${slot}. Check or change it, or connect a different one.`));
      return;
    }
    if (!slot) {
      const switches = names().slice(1);
      if (item.kind === 'router') {
        if (slots.R1) {
          const need = switches.filter((n) => !slots[n]).length;
          stop('Wrong device', `This is a ROUTER. You already have 1 of 1 router.${need ? ` You still need ${plural(need, 'switch')}. Please unplug it and connect a switch.` : ''} Nothing was changed on this device.`);
          return;
        }
        slot = 'R1';
      } else {
        slot = switches.find((n) => !slots[n]);
        if (!slot) {
          stop('Wrong device', `This is a SWITCH. You already have ${switches.length} of ${plural(switches.length, 'switch')}.${slots.R1 ? '' : ' You still need 1 router. Please unplug it and connect a router.'} Nothing was changed on this device.`);
          return;
        }
      }
      slots[slot] = { item, done: false };
    }
    current = slot;
    refresh();
    screen('Connect', el('div', { class: 'idle' }, el('span', { class: 'spin', style: 'display:block;width:38px;height:38px;border-width:4px;margin:0 auto 16px' }), el('p', null, 'Reading the device…')));
    await later(800);
    if (mine !== token) return;
    check(slot);
  }

  function check(slot) {
    const d = deviceFor(slot, slots[slot].item);
    const box = verdict('good', `Correct device: this is ${slot}`,
      `${d.brand} ${d.model} · serial ${d.serial} · software ${d.version}`,
      `${d.commands.length} commands are ready. Nothing is sent until you press Set it up.`,
      d.undo.length ? brand(d.undo[0]) : null);

    const list = el('ul', { class: 'group-steps' });
    const tabs = el('div', { class: 'groups', role: 'tablist' });
    const pick = (i) => {
      $$('button', tabs).forEach((b, n) => b.setAttribute('aria-selected', String(n === i)));
      list.textContent = '';
      d.groups[i].steps.forEach((s) => list.append(el('li', null, brand(s))));
      list.scrollTop = 0;
    };
    d.groups.forEach((g, i) => {
      const b = el('button', { type: 'button', role: 'tab' }, g.title);
      b.addEventListener('click', () => pick(i));
      tabs.append(b);
    });

    const go = el('button', { type: 'button', class: 'btn btn-primary' }, 'Set it up');
    go.addEventListener('click', () => apply(slot));
    screen('Check', box, tabs, list, el('div', { class: 'demo-actions' }, go, el('span', null, 'A backup is saved first.')));
    pick(0);
  }

  async function apply(slot) {
    const mine = ++token;
    const d = deviceFor(slot, slots[slot].item);
    busy = true;
    drawShelf();

    const head = el('div', { class: 'app-status' }, el('span', { class: 'spin' }), `Setting up ${slot}`);
    const term = el('div', { class: 'app-term' });
    const fill = el('i');
    const count = el('span');
    screen('Setting up', head, term, el('div', { class: 'app-bar' }, fill), el('div', { class: 'app-count' }, el('span', null, 'Backup saved'), count));

    const total = d.commands.length;
    const per = isCalm() ? 0 : Math.max(2, Math.ceil(total / 48));
    for (let i = 0; i < total; i += per || total) {
      const upto = per ? Math.min(total, i + per) : total;
      for (let n = i; n < upto; n++) term.append(el('div', null, el('span', { class: 'p' }, '>'), ` ${brand(d.commands[n])}`));
      while (term.children.length > 40) term.firstChild.remove();
      fill.style.transform = `scaleX(${upto / total})`;
      count.textContent = `${upto} of ${total}`;
      if (per) await later(75);
      if (mine !== token) return;
    }
    await later(350);
    if (mine !== token) return;
    busy = false;
    slots[slot].done = true;
    current = null;
    refresh();
    done(slot, d);
  }

  function done(slot, d) {
    const passes = el('ul', { class: 'passes' }, d.tests.map((t, i) => el('li', { style: `animation-delay:${i * 90}ms` }, el('b', null, 'PASS'), brand(t))));
    const extra = d.notes.slice(0, 2).map((n) => el('p', { class: 'demo-note' }, brand(n)));
    const all = names().every((n) => slots[n] && slots[n].done);

    if (!all) {
      const next = el('button', { type: 'button', class: 'btn btn-primary' }, 'Plug in the next device');
      next.addEventListener('click', () => { idle(); refresh(); });
      screen('Done', verdict('good', `${slot} is set up`, `${d.brand} ${d.model}`), passes, ...extra, el('div', { class: 'demo-actions' }, next));
      return;
    }
    const again = el('button', { type: 'button', class: 'btn btn-ghost btn-small' }, 'Start over');
    again.addEventListener('click', () => choose(key));
    const burst = el('div', { class: 'burst' },
      el('h4', null, 'All set up. Siap.'),
      el('p', null, 'In the app, Hand over comes next: run the checks and print the pages.'),
      el('div', { class: 'cta-row', style: 'justify-content:center' }, el('a', { class: 'btn btn-primary btn-small', href: '#handover' }, 'See the handover pages'), again));
    if (window.App.S.headline[1] !== 'Siap.') $('h4', burst).textContent = 'All set up.';
    screen('Done', burst, verdict('good', `${slot} is set up`, `${d.brand} ${d.model}`), passes, ...extra);
    if (!isCalm()) {
      const colors = ['var(--orange)', 'var(--green)', 'var(--blue)', 'var(--yellow)', 'var(--violet)'];
      for (let i = 0; i < 34; i++) {
        const a = (i / 34) * Math.PI * 2;
        const r = 90 + Math.random() * 120;
        const s = el('i', { class: 'spark', style: `--x:${Math.cos(a) * r}px;--y:${Math.sin(a) * r * 0.7}px;background:${colors[i % 5]}` });
        burst.append(s);
        setTimeout(() => s.remove(), 1300);
      }
    }
  }

  /* on a narrow screen the device screen sits below the shelf */
  function bringIntoView() {
    const box = view.parentElement;
    if (box.getBoundingClientRect().top > innerHeight * 0.6) {
      box.scrollIntoView({ behavior: isCalm() ? 'auto' : 'smooth', block: 'start' });
    }
  }

  function choose(k) {
    token++;
    busy = false;
    key = k;
    slots = {};
    current = null;
    $('#demoAbout').textContent = plan().about;
    refresh();
    idle();
  }
  choose('office');
})();
