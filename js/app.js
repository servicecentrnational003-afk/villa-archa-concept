// Villa Archa — walk through doorways, drag the sun.
(() => {
  const $ = s => document.querySelector(s);
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- frames: the opening you walk through next, as [x, y, w, h] of the image (0..1) ---------- */
  const FR = [
    { door: [.423, .385, .157, .235], kb: [.5, .55] },  // path → walnut door
    { door: [.51, .35, .14, .24], kb: [.58, .48] },     // courtyard → aivan glass doors
    { door: [.18, .27, .68, .45], kb: [.5, .45] },      // living → the big window
    { door: [.35, .30, .24, .24], kb: [.47, .42] },     // kitchen → glass door to the court
    { door: [.68, .34, .30, .38], kb: [.8, .5] },       // bedroom → east window
    { door: [.25, .23, .50, .50], kb: [.5, .5] },       // aivan → between the columns
    { door: [.4, .4, .2, .2], kb: [.62, .62] },          // pool (last)
  ];
  const N = FR.length, IW = 1536, IH = 1024;
  const HOLD = .6, MOVE = 1.05, SEG = HOLD + MOVE; // in screen heights
  const T0 = 760, T1 = 1220; // 12:40 → 20:20

  /* ---------- i18n ---------- */
  const qs = new URLSearchParams(location.search);
  let lang = qs.get('lang') || localStorage.getItem('archa-lang') || (navigator.language || 'ru').slice(0, 2);
  if (!L[lang]) lang = 'ru';
  const onLang = [];
  function applyLang(l) {
    lang = l; localStorage.setItem('archa-lang', l);
    const D = L[l]; document.documentElement.lang = l; document.title = D.title;
    document.querySelectorAll('[data-i]').forEach(e => { const v = D[e.dataset.i]; if (typeof v === 'string') e.textContent = v; });
    document.querySelectorAll('[data-i-aria]').forEach(e => e.setAttribute('aria-label', D[e.dataset.iAria] || ''));
    document.querySelectorAll('[data-lang]').forEach(b => b.setAttribute('aria-pressed', b.dataset.lang === l));
    onLang.forEach(f => f());
  }
  document.querySelectorAll('[data-lang]').forEach(b => b.addEventListener('click', () => applyLang(b.dataset.lang)));

  /* ---------- build frames ---------- */
  const stage = $('.stage'), framesEl = $('#frames'), walk = $('#walk');
  const frames = FR.map((f, i) => {
    const el = document.createElement('div'); el.className = 'frame';
    el.innerHTML = `<img class="d" src="img/f${i + 1}-day.jpg" alt="" decoding="async"${i > 1 ? ' loading="lazy"' : ''}><img class="n" src="img/f${i + 1}-dusk.jpg" alt="" decoding="async"${i > 1 ? ' loading="lazy"' : ''}>`;
    framesEl.appendChild(el); return { el, ...f };
  });
  // eager-load the rest once the first frames are in
  addEventListener('load', () => frames.forEach(f => f.el.querySelectorAll('img').forEach(im => im.loading = 'eager')));

  let W = innerWidth, H = innerHeight, cov = { c: 1, ox: 0, oy: 0 };
  function measure() {
    W = stage.clientWidth; H = stage.clientHeight;
    const c = Math.max(W / IW, H / IH); cov = { c, ox: (W - IW * c) / 2, oy: (H - IH * c) / 2 };
    drawSky(); render(true);
  }
  const doorRect = f => ({ x: cov.ox + f.door[0] * IW * cov.c, y: cov.oy + f.door[1] * IH * cov.c, w: f.door[2] * IW * cov.c, h: f.door[3] * IH * cov.c });

  /* ---------- sun ---------- */
  let tAuto = T0, tUser = null;
  const sunEl = $('#sun'), sunTime = $('#sun-time'), range = $('#sun-range'), autoBtn = $('#sun-auto');
  const arcEl = $('#sky-arc'), doneEl = $('#sky-done'), hzEl = $('#sky-hz'), clock = $('#clock');
  const fmt = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.round(m % 60)).padStart(2, '0')}`;
  const sunXY = u => { const x0 = W * .07, x1 = W * .93, hy = H * .84, hh = H * .58; return [lerp(x0, x1, u), hy - hh * Math.cos(u * Math.PI / 2) ** .8]; };
  function drawSky() {
    const pts = []; for (let i = 0; i <= 48; i++) pts.push(sunXY(i / 48));
    arcEl.setAttribute('d', 'M' + pts.map(p => p.map(v => v.toFixed(1)).join(' ')).join(' L'));
    doneEl.setAttribute('d', arcEl.getAttribute('d'));
    const hy = H * .84; hzEl.setAttribute('x1', W * .58); hzEl.setAttribute('x2', W); hzEl.setAttribute('y1', hy); hzEl.setAttribute('y2', hy);
    arcLen = arcEl.getTotalLength(); doneEl.style.strokeDasharray = arcLen;
  }
  let arcLen = 1; const hint = $('#sky-hint');
  const gsh = $('#g-sh'), giant = $('#giant'), room = $('#room'), plan = $('#plan-card');
  function applySun(t) {
    const u = clamp((t - T0) / (T1 - T0));
    const [sx, sy] = sunXY(u);
    sunEl.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`;
    hint.style.transform = `translate(${(sx + 24).toFixed(1)}px, ${(sy + 10).toFixed(1)}px)`;
    sunTime.textContent = fmt(t); clock.textContent = fmt(t); range.value = Math.round(t);
    doneEl.style.strokeDashoffset = arcLen * (1 - u);
    // light: day → sunset photos
    const mix = clamp((t - 1035) / (1215 - 1035)); const m = mix * mix * (3 - 2 * mix);
    stage.style.setProperty('--mix', m.toFixed(3));
    document.documentElement.style.setProperty('--mix', m.toFixed(3));
    // long shadow cast away from the sun; longer as the sun gets lower
    const elev = lerp(1.25, .06, u);
    const len = clamp(1 / Math.tan(elev), .3, 9);
    const gr = giant.getBoundingClientRect();
    let dx = gr.left + gr.width / 2 - sx, dy = gr.top + gr.height / 2 - sy; const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
    dy = Math.max(dy, .15); // shadows fall onto the ground, never up into the sky
    const side = dx < 0 ? -1 : 1;
    const ang = clamp(len * 11, 6, 64) * side, k = clamp(.18 + len * .11, .18, 1.05);
    gsh.style.transform = `skewX(${(-ang).toFixed(1)}deg) scaleY(${(-k).toFixed(3)})`;
    gsh.style.opacity = (lerp(.2, .42, m) * clamp(1.2 - len * .05, .55, 1)).toFixed(3);
    gsh.style.filter = `blur(${(1 + len * .9).toFixed(1)}px)`;
    const bx = (dx * (6 + len * 4)).toFixed(1), by = (Math.abs(dy) * (6 + len * 3)).toFixed(1);
    document.documentElement.style.setProperty('--cast', `${bx}px ${by}px 0 rgba(30,18,12,${(.16 + .14 * m).toFixed(2)})`);
  }
  const curT = () => tUser ?? tAuto;
  function setUser(t) { hint.classList.add('gone'); tUser = clamp(t, T0, T1); autoBtn.hidden = false; applySun(curT()); }
  let dragging = false;
  const fromX = x => T0 + clamp((x - W * .07) / (W * .86)) * (T1 - T0);
  sunEl.addEventListener('pointerdown', e => { dragging = true; sunEl.setPointerCapture(e.pointerId); sunEl.classList.add('drag'); e.preventDefault(); });
  sunEl.addEventListener('pointermove', e => { if (dragging) setUser(fromX(e.clientX - stage.getBoundingClientRect().left)); });
  const endDrag = () => { dragging = false; sunEl.classList.remove('drag'); };
  sunEl.addEventListener('pointerup', endDrag); sunEl.addEventListener('pointercancel', endDrag);
  sunEl.tabIndex = 0; sunEl.setAttribute('role', 'slider'); sunEl.setAttribute('aria-valuemin', T0); sunEl.setAttribute('aria-valuemax', T1);
  sunEl.addEventListener('keydown', e => {
    const step = e.shiftKey ? 60 : 15;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { setUser(curT() + step); e.preventDefault(); }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { setUser(curT() - step); e.preventDefault(); }
    sunEl.setAttribute('aria-valuenow', Math.round(curT())); sunEl.setAttribute('aria-valuetext', fmt(curT()));
  });
  range.addEventListener('input', () => setUser(+range.value));
  autoBtn.addEventListener('click', () => { tUser = null; autoBtn.hidden = true; applySun(curT()); sunEl.focus(); });
  onLang.push(() => sunEl.setAttribute('aria-label', L[lang].sunAria));

  /* ---------- floor plan ---------- */
  const SVGNS = 'http://www.w3.org/2000/svg';
  const ROOMS = [ // [x, y, w, h], frame index, kind
    { r: [130, 160, 40, 40], f: 1 }, { r: [100, 95, 100, 65], f: 1, open: true },
    { r: [200, 95, 85, 65], f: 2 }, { r: [25, 95, 75, 65], f: 3 }, { r: [25, 30, 85, 65], f: 4 },
    { r: [110, 30, 175, 65], f: 5 }, { r: [130, 6, 150, 16], f: 6, water: true },
  ];
  const LABEL_AT = [null, [150, 132], [242, 132], [62, 132], [67, 67], [197, 67], [205, 18]];
  const roomsG = $('#rooms');
  const el = (n, a) => { const e = document.createElementNS(SVGNS, n); for (const k in a) e.setAttribute(k, a[k]); return e; };
  // site: path + two junipers
  roomsG.append(el('line', { x1: 150, y1: 228, x2: 150, y2: 200, class: 'p-path' }));
  roomsG.append(el('circle', { cx: 126, cy: 212, r: 8, class: 'p-tree' }), el('circle', { cx: 174, cy: 212, r: 8, class: 'p-tree' }));
  const roomEls = ROOMS.map((R, i) => {
    const g = el('g', { class: 'p-room' + (R.open ? ' open' : '') + (R.water ? ' water' : ''), tabindex: 0, role: 'button' });
    const [x, y, w, h] = R.r;
    const fill = el('rect', { x, y, width: w, height: h, class: 'p-fill' });
    const ghost = el('rect', { x, y, width: w, height: h, class: 'p-ghost' });
    const line = el('rect', { x, y, width: w, height: h, class: 'p-line' });
    const per = 2 * (w + h); line.style.strokeDasharray = per; line.style.strokeDashoffset = per; line.dataset.per = per;
    g.append(fill, ghost, line); roomsG.append(g);
    g.addEventListener('click', () => goTo(R.f)); g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); goTo(R.f); } });
    return { g, line, f: R.f };
  });
  const labels = LABEL_AT.map(p => { if (!p) return null; const t = el('text', { x: p[0], y: p[1], class: 'p-t', 'text-anchor': 'middle' }); roomsG.append(t); return t; });
  onLang.push(() => {
    labels.forEach((t, i) => { if (t) t.textContent = L[lang].roomShort[i]; });
    roomEls.forEach(r => r.g.setAttribute('aria-label', L[lang].roomShort[r.f]));
  });
  const V = [[150, 222], [150, 176], [150, 128], [242, 124], [150, 120], [62, 124], [66, 60], [196, 60], [205, 20]];
  const STOPV = [0, 2, 3, 5, 6, 7, 8];
  const cum = [0]; for (let i = 1; i < V.length; i++) cum.push(cum[i - 1] + Math.hypot(V[i][0] - V[i - 1][0], V[i][1] - V[i - 1][1]));
  const TOT = cum[cum.length - 1];
  const routeD = 'M' + V.map(v => v.join(' ')).join(' L');
  $('#route').setAttribute('d', routeD); const routeDone = $('#route-done'); routeDone.setAttribute('d', routeD);
  routeDone.style.strokeDasharray = TOT;
  const me = $('#me'), meH = $('#me-h');
  function atLen(l) { let i = 1; while (i < cum.length - 1 && cum[i] < l) i++; const t = clamp((l - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1)); return [lerp(V[i - 1][0], V[i][0], t), lerp(V[i - 1][1], V[i][1], t)]; }
  function placeMe(p) {
    const k = Math.min(N - 1, Math.floor(p)), fr = p - k;
    const l = k >= N - 1 ? TOT : lerp(cum[STOPV[k]], cum[STOPV[k + 1]], fr);
    const [x, y] = atLen(l); me.setAttribute('cx', x); me.setAttribute('cy', y); meH.setAttribute('cx', x); meH.setAttribute('cy', y);
    routeDone.style.strokeDashoffset = TOT - l;
  }
  let shownRoom = -1;
  function setRoom(i) {
    if (i === shownRoom) return; shownRoom = i;
    roomEls.forEach(r => { r.line.style.strokeDashoffset = r.f <= i ? 0 : r.line.dataset.per; r.g.classList.toggle('on', r.f === i); r.g.classList.toggle('seen', r.f < i); });
    const D = L[lang].rooms[i];
    room.classList.remove('in'); void room.offsetWidth;
    $('#room-i').textContent = String(i + 1).padStart(2, '0'); $('#room-t').textContent = D[0]; $('#room-d').textContent = D[1]; $('#room-a').textContent = D[2];
    room.classList.add('in');
  }
  onLang.push(() => { const i = shownRoom; shownRoom = -1; setRoom(Math.max(0, i)); });
  function goTo(i) {
    const u = i === 0 ? 0 : i * SEG + HOLD * .35;
    scrollTo({ top: walk.offsetTop + u * innerHeight, behavior: reduce ? 'auto' : 'smooth' });
  }

  /* ---------- walk render ---------- */
  const intro = $('#intro'), bar = $('#bar');
  walk.style.height = `${((N - 1) * SEG + HOLD + 1) * 100}vh`;
  let lastKey = '';
  function render(force) {
    const u = clamp((scrollY - walk.offsetTop) / innerHeight, 0, (N - 1) * SEG + HOLD);
    let k = Math.floor(u / SEG), f = u - k * SEG, move = 0, hold = 0;
    if (k >= N - 1) { k = N - 1; hold = clamp(f / HOLD); } else if (f < HOLD) hold = f / HOLD; else move = (f - HOLD) / MOVE;
    const p = k + move;
    const key = u.toFixed(4) + W + 'x' + H;
    if (key === lastKey && !force) return; lastKey = key;
    // frames
    frames.forEach((fr, i) => {
      const s = fr.el.style;
      if (i === k) {
        const kb = 1 + .035 * hold + (move ? .035 : 0);
        if (move > 0 && !reduce) {
          const e = ease(move), d = doorRect(fr), cx = d.x + d.w / 2, cy = d.y + d.h / 2;
          const S = Math.max(W / d.w, H / d.h) * 1.08, sc = Math.pow(S, e) * kb;
          s.transformOrigin = `${cx}px ${cy}px`; s.transform = `scale(${sc})`; s.opacity = 1; s.visibility = 'visible'; s.clipPath = 'none'; s.zIndex = 1;
          s.filter = `brightness(${(1 - .25 * e).toFixed(3)})`;
        } else {
          s.transformOrigin = `${fr.kb[0] * 100}% ${fr.kb[1] * 100}%`; s.transform = `scale(${kb})`; s.opacity = reduce && move ? 1 - move : 1; s.visibility = 'visible'; s.clipPath = 'none'; s.zIndex = 1; s.filter = 'none';
        }
      } else if (i === k + 1 && move > 0) {
        const prev = frames[k], e = ease(move), d = doorRect(prev), cx = d.x + d.w / 2, cy = d.y + d.h / 2;
        const S = Math.max(W / d.w, H / d.h) * 1.08, sc = Math.pow(S, e);
        // the doorway of the previous frame, as it grows on screen
        const x0 = cx + (d.x - cx) * sc, y0 = cy + (d.y - cy) * sc, x1 = cx + (d.x + d.w - cx) * sc, y1 = cy + (d.y + d.h - cy) * sc;
        s.transformOrigin = '50% 50%'; s.transform = `scale(${lerp(1.3, 1, e).toFixed(4)})`; s.visibility = 'visible'; s.zIndex = 2; s.filter = 'none';
        if (reduce) { s.clipPath = 'none'; s.opacity = move; }
        else { s.opacity = 1; const r = lerp(Math.min(d.w, d.h) * .04, 0, e); s.clipPath = `inset(${Math.max(0, y0).toFixed(1)}px ${Math.max(0, W - x1).toFixed(1)}px ${Math.max(0, H - y1).toFixed(1)}px ${Math.max(0, x0).toFixed(1)}px round ${r.toFixed(1)}px)`; }
      } else { s.visibility = 'hidden'; s.zIndex = 0; }
    });
    // ui
    const introA = clamp(1 - u / .45);
    intro.style.opacity = introA; intro.style.transform = `translateY(${(-u * 60).toFixed(1)}px)`; intro.style.pointerEvents = introA > .5 ? 'auto' : 'none';
    plan.style.opacity = clamp((u - .25) / .3); plan.style.pointerEvents = u > .3 ? 'auto' : 'none';
    room.style.opacity = clamp((u - .3) / .3) * (move > 0 ? clamp(1 - move * 3) + clamp(move * 3 - 2) : 1);
    setRoom(move > .5 ? k + 1 : k);
    placeMe(p);
    bar.style.transform = `scaleX(${(p / (N - 1)).toFixed(4)})`;
    document.body.classList.toggle('past', scrollY > walk.offsetTop + walk.offsetHeight - innerHeight - 40);
    tAuto = lerp(T0, T1, clamp(p / (N - 1))); applySun(curT());
  }
  let raf = 0; addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; render(); }); }, { passive: true });
  addEventListener('resize', measure);
  $('#walk-in').addEventListener('click', e => { e.preventDefault(); goTo(1); });

  /* ---------- numbers as dimension lines ---------- */
  const dims = $('#nums'), DW = [.64, .96, .3, .8, .5, .42];
  function renderNums() {
    dims.innerHTML = L[lang].nums.map((n, i) => `<div class="dim" style="--w:${DW[i]}"><span class="dim-v">${n[0]}<small>${n[1]}</small></span><i class="dim-l" aria-hidden="true"></i><span class="dim-c">${n[2]}</span></div>`).join('');
    io && dims.querySelectorAll('.dim').forEach(d => io.observe(d));
  }
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('seen'); io.unobserve(e.target); } }), { threshold: .4 }) : null;
  onLang.push(renderNums);

  /* ---------- gallery: day | sunset ---------- */
  let gi = 6;
  const cmpR = $('#cmp-range'), cmpWrap = $('#cmp-dusk-wrap'), cmpLine = $('#cmp-line'), thumbs = $('#thumbs');
  function setCmp() { const v = +cmpR.value; cmpWrap.style.clipPath = `inset(0 0 0 ${v}%)`; cmpLine.style.left = v + '%'; }
  cmpR.addEventListener('input', setCmp);
  function setG(i) {
    gi = i; $('#cmp-day').src = `img/f${i + 1}-day.jpg`; $('#cmp-dusk').src = `img/f${i + 1}-dusk.jpg`;
    $('#cmp-day').alt = L[lang].rooms[i][0] + ' — 13:00'; $('#cmp-dusk').alt = L[lang].rooms[i][0] + ' — 20:15';
    thumbs.querySelectorAll('button').forEach((b, j) => b.setAttribute('aria-selected', j === i));
  }
  function renderThumbs() {
    thumbs.innerHTML = L[lang].roomShort.map((n, i) => `<button role="tab" aria-selected="${i === gi}"><span>${String(i + 1).padStart(2, '0')}</span>${n}</button>`).join('');
    thumbs.querySelectorAll('button').forEach((b, i) => b.addEventListener('click', () => setG(i)));
    setG(gi);
  }
  onLang.push(renderThumbs); setCmp();

  /* ---------- place ---------- */
  onLang.push(() => { $('#route-list').innerHTML = L[lang].routeList.map(r => `<li>${r}</li>`).join(''); });

  /* ---------- viewing (demo) ---------- */
  const TIMES = ['17:00', '18:00', '19:00', '19:45'];
  let vd = null, vt = null;
  const days = [...Array(7)].map((_, i) => { const d = new Date(); d.setDate(d.getDate() + i + 1); return d; });
  function renderV() {
    const D = L[lang];
    $('#v-days').innerHTML = days.map((d, i) => `<button type="button" aria-pressed="${vd === i}"><small>${D.days[d.getDay()]}</small>${d.getDate()}</button>`).join('');
    $('#v-days').querySelectorAll('button').forEach((b, i) => b.addEventListener('click', () => { vd = i; renderV(); }));
    $('#v-times').innerHTML = TIMES.map((t, i) => `<button type="button" aria-pressed="${vt === i}">${t}${i === 3 ? ' ☀' : ''}</button>`).join('');
    $('#v-times').querySelectorAll('button').forEach((b, i) => b.addEventListener('click', () => { vt = i; renderV(); }));
  }
  onLang.push(renderV);
  $('#v-form').addEventListener('submit', e => {
    e.preventDefault(); const name = $('#v-name').value.trim(), ok = $('#v-ok'), D = L[lang];
    ok.hidden = false;
    if (vd === null || vt === null || !name) { ok.textContent = D.vErr; ok.classList.add('err'); return; }
    const d = days[vd]; ok.classList.remove('err');
    ok.textContent = D.vOk(name, `${d.getDate()} ${D.months[d.getMonth()]}`, TIMES[vt]);
  });

  /* ---------- go ---------- */
  applyLang(lang);
  measure();
})();
