/* The before/after slider and the four-step story that follows the scroll. */
(function () {
  'use strict';
  const { $, $$, el, clock, whenSeen, isCalm, onCalm } = window.App;

  /* ---------------- typing it by hand ---------------- */
  const term = $('#oldterm');
  const LINES = [
    ['Switch> ', 'enable'],
    ['Switch# ', 'configure terminal'],
    ['Switch(config)# ', 'hostname SW1'],
    ['SW1(config)# ', 'vlan 10'],
    ['SW1(config-vlan)# ', 'name Offce'],
    ['SW1(config-vlan)# ', 'exit'],
    ['SW1(config)# ', 'interface rage fa0/1 - 8'],
    ['err', '                       ^\n% Invalid input detected at \'^\' marker.'],
    ['SW1(config)# ', 'interface range fa0/1 - 8'],
    ['SW1(config-if-range)# ', 'swichport mode access'],
    ['err', '                        ^\n% Invalid input detected at \'^\' marker.'],
    ['SW1(config-if-range)# ', 'switchport mode access'],
    ['SW1(config-if-range)# ', 'switchport access vlan 10'],
    ['SW1(config-if-range)# ', 'interface fa0/24'],
    ['SW1(config-if)# ', 'switchport trunk encapsulation dot1q'],
    ['err', '                           ^\n% Invalid input detected at \'^\' marker.'],
    ['SW1(config-if)# ', 'switchport mode trunk'],
    ['SW1(config-if)# ', 'switchport trunk allowed vlan 20'],
    ['err', 'Connection closed by foreign host.'],
  ];
  const cursor = el('span', { class: 'cur' });

  function row(entry) {
    const [prompt, text] = entry;
    if (prompt === 'err') return el('div', { class: 'err' }, text);
    return el('div', null, el('span', { class: 'dim' }, prompt), el('span', null, text));
  }
  function showAll() {
    term.textContent = '';
    LINES.forEach((l) => term.append(row(l)));
    term.scrollTop = term.scrollHeight;
  }

  const time = clock($('#compare'));
  let typing = 0;
  async function type() {
    const mine = ++typing;
    while (mine === typing) {
      term.textContent = '';
      for (const entry of LINES) {
        const [prompt, text] = entry;
        if (prompt === 'err') {
          term.append(row(entry));
          term.scrollTop = term.scrollHeight;
          await time.wait(750);
        } else {
          const typed = el('span');
          term.append(el('div', null, el('span', { class: 'dim' }, prompt), typed, cursor));
          term.scrollTop = term.scrollHeight;
          for (const ch of text) {
            if (mine !== typing) return;
            typed.textContent += ch;
            await time.wait(14 + Math.random() * 26);
          }
          await time.wait(180);
        }
        if (mine !== typing) return;
      }
      await time.wait(4500);
    }
  }
  /* something is on screen straight away, then it starts again as typing */
  showAll();
  whenSeen($('#compare'), () => { if (!isCalm()) type(); }, 0.35);
  onCalm((calm) => { typing++; if (calm) showAll(); else type(); });

  /* ---------------- the handle ---------------- */
  const compare = $('#compare');
  const range = $('.compare-range', compare);
  let touched = false;
  const set = (v) => { compare.style.setProperty('--pos', `${v}%`); };
  range.addEventListener('input', () => { touched = true; set(range.value); });
  range.addEventListener('pointerdown', () => { touched = true; });
  whenSeen(compare, async () => {
    if (isCalm()) return;
    const path = [55, 22, 82, 55];
    for (let i = 1; i < path.length && !touched; i++) {
      await time.tween(900, (p) => {
        if (touched) return;
        const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        const v = path[i - 1] + (path[i] - path[i - 1]) * e;
        set(v);
        range.value = v;
      });
    }
  }, 0.6);

  /* ---------------- four steps, one screen ---------------- */
  const steps = $$('.step');
  const shots = Object.fromEntries($$('.shot').map((s) => [s.dataset.shot, s]));
  const marks = $$('.window-steps li');
  const body = $('.window-body');
  const STEP_OF = { plan: 0, connect: 1, wrong: 1, apply: 2, done: 2, hand: 3 };
  const clamp = (v) => Math.max(0, Math.min(1, v));

  function pan(name, t) {
    const img = $('img', shots[name]);
    const room = Math.max(0, img.offsetHeight - body.clientHeight);
    img.style.transform = `translateY(${-room * clamp(t)}px)`;
  }

  let shown = '';
  function show(name) {
    if (name === shown) return;
    shown = name;
    Object.entries(shots).forEach(([key, node]) => node.classList.toggle('on', key === name));
    marks.forEach((li, i) => {
      li.classList.toggle('on', i === STEP_OF[name]);
      li.classList.toggle('was', i < STEP_OF[name]);
    });
  }

  let queued = false;
  function update() {
    queued = false;
    const middle = innerHeight * 0.55;
    let index = 0;
    steps.forEach((s, i) => { if (s.getBoundingClientRect().top < middle) index = i; });
    steps.forEach((s, i) => s.classList.toggle('on', i === index));
    const r = steps[index].getBoundingClientRect();
    const p = clamp((middle - r.top) / r.height);
    if (index === 0) { show('plan'); pan('plan', (p - 0.34) * 1.7); }
    else if (index === 1) {
      if (p < 0.55) { show('connect'); pan('connect', (p - 0.25) * 0.8); } else show('wrong');
    } else if (index === 2) {
      if (p < 0.6) { show('apply'); pan('apply', 0.35 + p * 1.1); } else { show('done'); pan('done', (p - 0.65) * 3); }
    } else { show('hand'); pan('hand', (p - 0.2) * 1.5); }
  }
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', queue);
  $$('.shot img').forEach((img) => img.addEventListener('load', queue));
  update();
})();
