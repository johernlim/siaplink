/* Shared pieces: settings, navigation, reveals, the running cable. */
(function () {
  'use strict';

  const S = Object.assign(
    { name: 'SiapLink', headline: ['Plug in.', 'Siap.'], note: '', currency: 'RM', price: '', priceUnit: 'per month', freeMonths: 0, whatsapp: '', email: '', version: '1.7.0' },
    window.SITE || {}
  );

  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => Array.from(el.querySelectorAll(sel));
  const root = document.documentElement;

  const slug = S.name.toLowerCase().replace(/[^a-z0-9]+/g, '') || 'app';
  /* the demo data was recorded from the app under its old name */
  const brand = (text) => String(text).replace(/NetSetup/g, S.name).replace(/netsetup/g, slug).replace(/NETSETUP/g, slug.toUpperCase());

  function el(tag, attrs, ...kids) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs || {})) {
      if (value === false || value === null || value === undefined) continue;
      if (key === 'class') node.className = value;
      else if (key === 'style') node.style.cssText = value;
      else node.setAttribute(key, value === true ? '' : value);
    }
    for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) node.append(kid);
    return node;
  }

  /* ---------------- motion preference ---------------- */
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let calm = reduced.matches;
  const calmFns = [];
  function setCalm(value) {
    calm = value;
    root.classList.toggle('calm', calm);
    if (calm) $$('.reveal, #timeline').forEach((n) => n.classList.add('in'));
    calmFns.forEach((fn) => fn(calm));
  }
  reduced.addEventListener('change', (e) => setCalm(e.matches));

  /* A clock that only runs while its scene is on screen, so loops never play to nobody. */
  function clock(scene) {
    let visible = false;
    new IntersectionObserver((entries) => { visible = entries[entries.length - 1].isIntersecting; }, { threshold: 0.05 }).observe(scene);
    const active = () => visible && !document.hidden && !calm;
    function tween(ms, fn) {
      return new Promise((resolve) => {
        let elapsed = 0;
        let last = null;
        function step(now) {
          if (active()) {
            if (last !== null) elapsed += Math.min(now - last, 60);
            last = now;
            const p = Math.min(1, elapsed / ms);
            fn(p);
            if (p >= 1) { resolve(); return; }
            requestAnimationFrame(step);
          } else {
            last = null;
            setTimeout(() => requestAnimationFrame(step), 250);
          }
        }
        requestAnimationFrame(step);
      });
    }
    return { active, tween, wait: (ms) => tween(ms, () => {}), visible: () => visible };
  }

  /* calls fn once, the first time the element is on screen */
  function whenSeen(node, fn, threshold = 0.2) {
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { io.disconnect(); fn(node); }
    }, { threshold, rootMargin: '0px 0px -6% 0px' });
    io.observe(node);
  }

  window.App = { S, $, $$, el, brand, clock, whenSeen, isCalm: () => calm, onCalm: (fn) => calmFns.push(fn) };

  /* ---------------- settings into the page ---------------- */
  document.title = `${S.name} · Set up routers and switches without typing commands`;
  $$('[data-name]').forEach((n) => { n.textContent = S.name; });
  $$('[data-version]').forEach((n) => { n.textContent = S.version; });
  $$('[data-note]').forEach((n) => { n.textContent = S.note; n.hidden = !S.note; });

  let letter = 0;
  S.headline.forEach((line, i) => {
    const target = $(`[data-h1="${i}"]`);
    if (!target) return;
    target.textContent = '';
    target.setAttribute('aria-hidden', 'true');
    line.split(' ').forEach((word, w) => {
      if (w) target.append(' ');
      const box = el('span', { style: 'display:inline-block;white-space:nowrap' });
      for (const ch of word) box.append(el('span', { class: 'ch', style: `--i:${letter++}` }, ch));
      target.append(box);
    });
  });
  $('.hero-title').setAttribute('aria-label', S.headline.join(' '));
  if (S.headline[1] !== 'Siap.') $('.contact-copy .serif').textContent = 'Let’s go.';

  /* ---------------- price, promotion, and whether anyone can be reached ---------------- */
  const free = Math.max(0, Math.floor(Number(S.freeMonths) || 0));
  const amount = String(S.price).trim();
  const money = amount ? `${S.currency} ${amount}`.trim() : '';
  const reachable = !!(String(S.whatsapp).replace(/\D/g, '') || S.email);
  const offer = free === 1 ? '1 month free' : `${free} months free`;
  const firstFree = free === 1 ? 'first month free' : `first ${free} months free`;
  const yourFree = free === 1 ? 'your free month' : `your ${free} free months`;
  const capital = (t) => t.charAt(0).toUpperCase() + t.slice(1);

  if (amount) {
    $('#priceValue').textContent = '';
    $('#priceValue').append(el('small', null, S.currency), ' ', amount);
    $('#priceUnit').textContent = free ? `${S.priceUnit}, after ${yourFree}` : S.priceUnit;
  }
  $$('[data-promo]').forEach((n) => { n.hidden = !free; });
  $$('[data-needs-contact]').forEach((n) => { n.hidden = !reachable; });
  $$('[data-no-contact]').forEach((n) => { n.hidden = reachable; });

  if (free) {
    $('[data-eyebrow]').textContent = `Promotion: ${offer}`;
    $('#freeBig').textContent = offer;
    $('#priceTitle').textContent = '';
    $('#priceTitle').append('One app. ', el('span', { class: 'mark-under' }, `${capital(firstFree)}.`));
  }
  if (free || money) {
    const line = $('#heroOffer');
    line.hidden = false;
    if (free) line.append(el('b', null, `${capital(firstFree)}`), money ? `, then ${money} a month.` : '.');
    else line.append(el('b', null, money), ' a month.');

    const faq = $('#faqCost');
    faq.hidden = false;
    $('p', faq).textContent = [
      money ? `${money} a month.` : '',
      free ? `There is a promotion now: your ${firstFree.replace(' free', '')} ${free === 1 ? 'is' : 'are'} free.` : '',
      reachable ? '' : 'Sign-ups are not open yet.',
    ].filter(Boolean).join(' ');
  }

  /* with nowhere to send a sign-up yet, the buttons lead to what a visitor can actually do */
  const nav0 = $('[data-cta="nav"]');
  const hero0 = $('[data-cta="hero"]');
  const price0 = $('[data-cta="price"]');
  if (free) {
    nav0.textContent = offer;
    $('span', hero0).textContent = reachable ? `Start with ${offer}` : `${offer} trial`;
    price0.textContent = reachable ? `Start with ${offer}` : 'Try the live demo';
  } else if (!reachable) {
    nav0.textContent = 'See the price';
    $('span', hero0).textContent = 'See the price';
    price0.textContent = 'Try the live demo';
  }
  if (!reachable) {
    nav0.href = '#price';
    hero0.href = '#price';
    price0.href = '#try';
    $('#contactForm').hidden = true;
    $('#soon').hidden = false;
    if (free) $('#soonTitle').textContent = `Your ${firstFree.replace(' free', '')} will be free.`;
    $('#contactLead').textContent = 'The first testers help decide what gets proven next. Sign-ups open soon.';
  }

  /* ---------------- navigation ---------------- */
  const nav = $('#nav');
  const bar = $('.progress i');
  const menu = $('#menu');
  const burger = $('.burger');
  const links = $$('a', menu);
  const targets = links.map((a) => $(a.getAttribute('href'))).filter(Boolean);

  function closeMenu() { menu.classList.remove('open'); burger.setAttribute('aria-expanded', 'false'); }
  burger.addEventListener('click', () => {
    const open = !menu.classList.contains('open');
    menu.classList.toggle('open', open);
    burger.setAttribute('aria-expanded', String(open));
  });
  menu.addEventListener('click', (e) => { if (e.target.closest('a')) closeMenu(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });
  document.addEventListener('click', (e) => { if (!nav.contains(e.target)) closeMenu(); });

  let ticking = false;
  function onScroll() {
    ticking = false;
    const max = root.scrollHeight - innerHeight;
    bar.style.transform = `scaleX(${max > 0 ? Math.min(1, scrollY / max) : 0})`;
    nav.classList.toggle('solid', scrollY > 24);
    let current = null;
    for (const t of targets) if (t.getBoundingClientRect().top < innerHeight * 0.4) current = t.id;
    links.forEach((a) => a.classList.toggle('active', a.getAttribute('href') === `#${current}`));
  }
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  onScroll();

  /* ---------------- reveals and counters ---------------- */
  $$('.reveal, #timeline').forEach((node) => whenSeen(node, () => node.classList.add('in'), 0.12));

  $$('.count').forEach((node) => whenSeen(node, () => {
    const to = Number(node.dataset.to);
    if (calm) return;
    const t0 = performance.now();
    node.textContent = '0';
    (function step(now) {
      const p = Math.min(1, Math.max(0, now - t0) / 1400);
      node.textContent = String(Math.round(to * (1 - Math.pow(1 - p, 3))));
      if (p < 1) requestAnimationFrame(step);
    })(t0);
  }, 0.4));

  /* ---------------- pointer niceties ---------------- */
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  $$('.magnetic').forEach((btn) => {
    btn.addEventListener('pointermove', (e) => {
      if (calm || !fine.matches) return;
      const r = btn.getBoundingClientRect();
      btn.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.16}px, ${(e.clientY - r.top - r.height / 2) * 0.3}px)`;
    });
    btn.addEventListener('pointerleave', () => { btn.style.transform = ''; });
  });
  $$('.tile, .spot').forEach((card) => card.addEventListener('pointermove', (e) => {
    const r = card.getBoundingClientRect();
    card.style.setProperty('--mx', `${e.clientX - r.left}px`);
    card.style.setProperty('--my', `${e.clientY - r.top}px`);
  }));

  /* ---------------- enlarge a page ---------------- */
  const box = $('#lightbox');
  const big = $('img', box);
  let opener = null;
  function openBox(node) {
    opener = node;
    big.src = node.dataset.full;
    big.alt = $('img', node).alt;
    box.hidden = false;
    document.body.style.overflow = 'hidden';
    $('.lightbox-close', box).focus();
  }
  function closeBox() {
    if (box.hidden) return;
    box.hidden = true;
    document.body.style.overflow = '';
    if (opener) opener.focus({ preventScroll: true });
  }
  $$('.zoomable').forEach((node) => {
    node.addEventListener('click', () => openBox(node));
    node.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openBox(node); } });
  });
  box.addEventListener('click', (e) => { if (e.target !== big) closeBox(); });
  document.addEventListener('keydown', (e) => {
    if (box.hidden) return;
    if (e.key === 'Escape') closeBox();
    if (e.key === 'Tab') { e.preventDefault(); $('.lightbox-close', box).focus(); }
  });

  /* ---------------- questions open smoothly ---------------- */
  $$('.qa details').forEach((details) => {
    const summary = $('summary', details);
    const body = $('div', details);
    summary.addEventListener('click', (e) => {
      if (calm || !body.animate) return;
      e.preventDefault();
      const opening = !details.open || details.dataset.closing === '1';
      body.getAnimations().forEach((a) => a.cancel());
      if (opening) {
        delete details.dataset.closing;
        details.open = true;
        body.animate([{ height: '0px', opacity: 0 }, { height: `${body.scrollHeight}px`, opacity: 1 }], { duration: 320, easing: 'cubic-bezier(.2,.7,.2,1)' });
      } else {
        details.dataset.closing = '1';
        const anim = body.animate([{ height: `${body.scrollHeight}px`, opacity: 1 }, { height: '0px', opacity: 0 }], { duration: 240, easing: 'ease' });
        anim.onfinish = () => { details.open = false; delete details.dataset.closing; };
      }
    });
  });

  /* ---------------- the cable that runs down the page ---------------- */
  const NS = 'http://www.w3.org/2000/svg';
  const svgEl = (tag, attrs) => {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs || {})) n.setAttribute(k, v);
    return n;
  };
  const main = $('#main');
  const socket = $('#socket');
  const wide = matchMedia('(min-width: 1320px)');
  let spine = null;

  function buildSpine() {
    if (spine) { spine.svg.remove(); spine = null; }
    if (!wide.matches) return;
    const ports = $$('[data-port]');
    /* layout positions, so a section still sliding into place does not skew the cable */
    const offset = (node) => {
      let x = 0;
      let y = 0;
      for (let n = node; n && n !== main; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
      return { x, y };
    };
    const gutter = (main.clientWidth - 1240) / 2;
    const x = Math.max(20, Math.min(gutter / 2 + 14, 70));
    const sway = Math.min(14, x - 16);
    const svg = svgEl('svg', { class: 'spine', width: main.clientWidth, height: main.offsetHeight, 'aria-hidden': 'true' });

    const jacks = ports.map((sec) => ({ y: offset(sec).y + 120 }));
    let y = offset(ports[0]).y - 30;
    let d = `M ${x} ${y}`;
    let side = 1;
    for (const jack of jacks) {
      d += ` C ${x + sway * side} ${y + (jack.y - y) * 0.35}, ${x + sway * side} ${y + (jack.y - y) * 0.65}, ${x} ${jack.y}`;
      y = jack.y;
      side *= -1;
    }
    /* the last stretch leaves the gutter and plugs into the socket from below */
    const s = offset(socket);
    const sx = s.x + socket.offsetWidth / 2;
    const end = s.y + 112;
    const low = end + 100;
    d += ` C ${x + sway * side} ${y + (low - y) * 0.45}, ${x} ${low - 160}, ${x} ${low - 70}`;
    d += ` C ${x} ${low + 30}, ${sx} ${low + 30}, ${sx} ${end}`;

    const run = svgEl('path', { class: 'run', d });
    const hi = svgEl('path', { class: 'run-hi', d });
    svg.append(run, hi);
    for (const jack of jacks) {
      const g = svgEl('g', { class: 'jack', transform: `translate(${x} ${jack.y})` });
      g.append(
        svgEl('rect', { class: 'body', x: -15, y: -14, width: 30, height: 28, rx: 7 }),
        svgEl('path', { d: 'M-8 -6h16v10h-4v4h-8v-4h-4z' }),
        svgEl('circle', { cx: 10, cy: -9, r: 2.6 })
      );
      svg.append(g);
      jack.g = g;
    }
    const head = svgEl('g', { class: 'head-plug' });
    head.append(
      svgEl('rect', { x: -22, y: -6, width: 12, height: 12, rx: 3, fill: '#c94a12' }),
      svgEl('rect', { x: -11, y: -9, width: 22, height: 18, rx: 3, fill: '#ff8a4f' }),
      svgEl('path', { d: 'M2 -6h7M2 -2h7M2 2h7M2 6h7', stroke: '#ffd66b', 'stroke-width': 1.6 })
    );
    svg.append(head);
    main.append(svg);

    const total = run.getTotalLength();
    const samples = [];
    let maxY = 0;
    for (let l = 0; l <= total; l += 12) {
      const p = run.getPointAtLength(l);
      samples.push([l, p.y]);
      maxY = Math.max(maxY, p.y);
    }
    run.style.strokeDasharray = hi.style.strokeDasharray = `${total} ${total}`;
    spine = { svg, run, hi, head, jacks, total, samples, maxY, at: 0, running: false };
    chase();
  }

  function targetLength() {
    if (calm) return spine.total;
    const top = main.getBoundingClientRect().top + scrollY;
    const y = scrollY + innerHeight * 0.66 - top;
    if (scrollY + innerHeight > root.scrollHeight - 60 || y >= spine.maxY - 12) return spine.total;
    const hit = spine.samples.find((s) => s[1] >= y);
    return hit ? hit[0] : spine.total;
  }

  function chase() {
    if (!spine || spine.running) return;
    spine.running = true;
    const mine = spine;
    (function frame() {
      if (spine !== mine) return;
      const goal = targetLength();
      mine.at = calm || Math.abs(goal - mine.at) < 0.8 ? goal : mine.at + (goal - mine.at) * 0.1;
      const hidden = mine.total - mine.at;
      mine.run.style.strokeDashoffset = mine.hi.style.strokeDashoffset = hidden;
      const here = mine.run.getPointAtLength(mine.at);
      const back = mine.run.getPointAtLength(Math.max(0, mine.at - 10));
      const angle = Math.atan2(here.y - back.y, here.x - back.x) * 180 / Math.PI;
      mine.head.setAttribute('transform', `translate(${here.x} ${here.y}) rotate(${mine.at < 1 ? 90 : angle})`);
      for (const jack of mine.jacks) jack.g.classList.toggle('lit', here.y >= jack.y - 4);
      socket.classList.toggle('plugged', mine.total - mine.at < 6);
      if (mine.at !== goal) requestAnimationFrame(frame);
      else mine.running = false;
    })();
  }

  let rebuild = 0;
  function scheduleSpine() { clearTimeout(rebuild); rebuild = setTimeout(buildSpine, 220); }
  addEventListener('scroll', () => chase(), { passive: true });
  addEventListener('resize', scheduleSpine);
  addEventListener('load', scheduleSpine);
  if (window.ResizeObserver) {
    let lastHeight = 0;
    new ResizeObserver(() => {
      if (Math.abs(main.offsetHeight - lastHeight) > 4) { lastHeight = main.offsetHeight; scheduleSpine(); }
    }).observe(main);
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(scheduleSpine);
  calmFns.push(() => chase());

  /* without the long cable, the socket lights up on its own */
  whenSeen(socket, () => setTimeout(() => { if (!spine) socket.classList.add('plugged'); }, 500), 0.6);

  setCalm(calm);
})();
