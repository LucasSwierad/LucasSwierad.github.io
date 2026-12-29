{
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];

  // Menu
  const btn = $('#menuBtn'), nav = $('#nav');
  const setMenu = open => { nav.classList.toggle('open', open); btn.setAttribute('aria-expanded', open); };
  btn.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
  nav.addEventListener('click', e => { if (e.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && nav.classList.contains('open')) { setMenu(false); btn.focus(); }
  });

  // Video thumbnail opens a dialog; without <dialog> the link opens the MP4
  const dlg = $('#ballbot-dialog'), play = $('#ballbot-play');
  if (dlg.showModal) {
    const vid = $('video', dlg);
    play.addEventListener('click', e => {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault(); dlg.showModal(); vid.play()?.catch(() => {});
    });
    dlg.addEventListener('close', () => vid.pause());
    dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  }

  // Clock error -> range error: distance = speed of sound in seawater (~1,500 m/s) x time
  const slider = $('#offset');
  const sig = n => Number(n.toPrecision(2)).toLocaleString('en-US');
  const drawClock = () => {
    const x = +slider.value, us = 10 ** x, m = us * 1e-6 * 1500;
    const time = us < 1000 ? `${sig(us)} µs` : us < 1e6 ? `${sig(us / 1000)} ms` : `${sig(us / 1e6)} s`;
    const dist = m < .01 ? `${sig(m * 1000)} mm` : m < 1 ? `${sig(m * 100)} cm` : `${sig(m)} m`;
    $('#outTime').textContent = time;
    $('#outDist').textContent = dist;
    $('#ring').setAttribute('r', 16 + x * 27);
    slider.setAttribute('aria-valuetext', `${time} clock error, ${dist} range error`);
  };
  slider.addEventListener('input', drawClock);
  drawClock();

  // Skill map, built from the plain HTML lists so there is one source of truth
  const NS = 'http://www.w3.org/2000/svg', map = $('#map'), tip = $('#tip'), idle = tip.innerHTML;
  const el = (tag, at, parent, text) => {
    const n = document.createElementNS(NS, tag);
    for (const k in at) n.setAttribute(k, at[k]);
    if (text) n.textContent = text;
    parent.append(n);
    return n;
  };
  const cats = $$('.lists>li').map(c => ({
    name: $('h3', c).textContent, r: +c.dataset.r || 175, color: c.style.getPropertyValue('--c'),
    groups: $$(':scope>ul>li', c).map(g => ({
      name: $('h4', g).textContent,
      leaves: $$('li', g).map(l => ({ name: l.textContent, at: l.dataset.in ? l.dataset.in.split('|') : [], note: l.dataset.note }))
    }))
  }));
  const C = 760, R2 = 395, R3 = 540, GAP = .75, CGAP = .7;
  let units = 0;
  cats.forEach(c => { units += CGAP; c.groups.forEach(g => units += g.leaves.length + GAP); });
  const step = 2 * Math.PI / units;
  const P = (a, r) => [C + r * Math.cos(a), C + r * Math.sin(a)];
  const curve = (a1, r1, a2, r2) => {
    const m = (r1 + r2) / 2;
    return `M${P(a1, r1)}C${P(a1, m)} ${P(a2, m)} ${P(a2, r2)}`;
  };
  // Text that follows a spoke and never reads upside down
  const spoke = (a, r, outward) => {
    const flip = Math.cos(a) < 0, deg = a * 180 / Math.PI + (flip ? 180 : 0), [x, y] = P(a, r);
    return { x, y, transform: `rotate(${deg} ${x} ${y})`, 'dominant-baseline': 'central', 'text-anchor': outward !== flip ? 'start' : 'end' };
  };
  const select = (nodes, html) => {
    $$('.on', map).forEach(n => n.classList.remove('on'));
    map.classList.toggle('sel', !!nodes);
    if (nodes) nodes.forEach(n => n.classList.add('on'));
    tip.replaceChildren();
    if (!nodes) { tip.innerHTML = idle; return; }
    const b = document.createElement('b');
    b.textContent = html[0];
    tip.append(b, html[1]);
  };
  const bind = (node, nodes, words) => {
    ['pointerenter', 'focus', 'click'].forEach(t => node.addEventListener(t, () => select(nodes, words)));
    ['pointerleave', 'blur'].forEach(t => node.addEventListener(t, () => select(null)));
  };
  const words = l => l.note || (l.at.length ? `used in ${l.at.join(', ')}` : 'from coursework and other work');
  const links = el('g', {}, map), nodes = el('g', {}, map), pills = el('g', {}, map);
  let u = -units * .25;
  cats.forEach(c => {
    u += CGAP / 2;
    const start = u, all = [], len = c.groups.reduce((n, g) => n + g.leaves.length + GAP, 0);
    const ca = (start + len / 2) * step;
    const trunk = el('path', { d: `M${C} ${C}L${P(ca, c.r)}`, stroke: c.color, 'stroke-width': 6, 'stroke-opacity': .5, fill: 'none', class: 'link' }, links);
    all.push(trunk);
    c.groups.forEach(g => {
      const ga = (u + GAP / 2 + g.leaves.length / 2) * step;
      const gl = el('path', { d: curve(ca, c.r, ga, R2), stroke: c.color, 'stroke-width': 4, 'stroke-opacity': .42, fill: 'none', class: 'link' }, links);
      const gg = el('g', { class: 'grp' }, nodes), [gx, gy] = P(ga, R2);
      el('circle', { cx: gx, cy: gy, r: 9, fill: '#fffefa', stroke: c.color, 'stroke-width': 4 }, gg);
      el('text', { ...spoke(ga, R2 - 18, false), fill: c.color, 'font-size': 19, 'font-weight': 650, stroke: '#fffefa', 'stroke-width': 7, 'paint-order': 'stroke', 'stroke-linejoin': 'round' }, gg, g.name);
      all.push(gl, gg);
      g.leaves.forEach((l, i) => {
        const a = (u + GAP / 2 + i + .5) * step, [x, y] = P(a, R3), often = l.at.length > 1;
        const ll = el('path', { d: curve(ga, R2 + 9, a, R3), stroke: c.color, 'stroke-width': 2.5, 'stroke-opacity': .42, fill: 'none', class: 'link' }, links);
        const n = el('g', { class: 'leaf' + (often ? ' often' : ''), tabindex: 0, role: 'img', 'aria-label': `${l.name}. ${words(l)}` }, nodes);
        el('circle', { cx: x, cy: y, r: 8 + Math.min(l.at.length, 4) * 2.2, fill: c.color, 'fill-opacity': l.at.length ? 1 : .6 }, n);
        el('text', { ...spoke(a, R3 + 26, true), 'font-size': 20 }, n, l.name);
        all.push(ll, n);
        bind(n, [trunk, gl, gg, ll, n], [l.name, `: ${words(l)}.`]);
      });
      u += g.leaves.length + GAP;
    });
    const [px, py] = P(ca, c.r), pg = el('g', { class: 'cat', tabindex: 0, role: 'img', 'aria-label': c.name }, pills);
    const w = c.name.length * 11.5 + 44;
    el('rect', { x: px - w / 2, y: py - 23, width: w, height: 46, rx: 23, fill: c.color }, pg);
    el('text', { x: px, y: py + 1, fill: '#fff', 'font-size': 20, 'font-weight': 700, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, pg, c.name);
    bind(pg, all, [c.name, `: ${c.groups.map(g => g.name.toLowerCase()).join(', ')}.`]);
    u += CGAP / 2;
  });
  el('circle', { cx: C, cy: C, r: 17, fill: '#14293b' }, pills);
  $('#skills').classList.add('map-on');
}
