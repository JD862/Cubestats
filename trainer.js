'use strict';
/* Alg trainer page and the sidebar that switches pages. Uses helpers from app.js and cube.js. */
const Trainer = (() => {
  const COLORS = { U: '#f2d21b', D: '#f4f4f0', F: '#1f9d4d', B: '#2a62d6', R: '#f07c1a', L: '#d0312d' };
  const GREY = '#77777a', LAST_LAYER = ['oll', 'eoll', 'cpll', 'pll', 'ort', 'cll', 'pbl'], TWO = ['ort', 'cll', 'pbl'];
  // results: { caseId: [{ t, d }] } with t in ms, or null for a miss. pool: which marks are trained.
  // groups: the group last used in each event.
  const DEFAULTS = { view: 'home', event: '3x3', methods: { '3x3': 'CFOP' }, groups: { '3x3': 'PLL' }, order: 'random', band: 'all', sort: 'set', learnt: [], learning: [], pool: 'marked', extra: {}, picture: true, listBand: 'all', listShow: 'all', caseGroup: 'all', listGroup: 'all', listPicture: true, results: {}, edits: {}, alt: {}, useAlt: [], custom: [] };
  let st = structuredClone(DEFAULTS);
  let cur = null, queue = [], phase = 'idle', started = 0, frame = 0, last = null, editing = null, ready = false;
  let picked = new Set(), anchor = null; // cases selected with Ctrl+click, and where a Shift+click range starts

  const store = () => ready && setKV('trainer', st).catch(() => { $('trmsg').textContent = SAVE_FAILED; });
  const methodNames = () => Object.keys(METHODS[st.event]);
  const method = () => (methodNames().includes(st.methods[st.event]) ? st.methods[st.event] : methodNames()[0]);
  const MARKED = ['Learning', 'Learnt']; // sets made of every case with that mark, across the event
  const groupNames = () => [...METHODS[st.event][method()], 'Custom', ...MARKED];
  const allCases = () => [...new Map(Object.values(ALG_EVENTS[st.event]).flat().map(c => [c.id, c])).values()]; // sets shared by methods appear once
  const group = () => (groupNames().includes(st.groups[st.event]) ? st.groups[st.event] : groupNames()[0]);
  const customCases = () => st.custom.filter(c => (c.event || '3x3') === st.event);
  const cases = () => {
    if (group() === 'Custom') return customCases();
    if (group() === 'Learnt') return [...allCases(), ...customCases()].filter(isLearnt); // every learnt case of the event
    if (group() === 'Learning') return [...allCases(), ...customCases()].filter(isLearning);
    return ALG_EVENTS[st.event][group()];
  };
  // Every case has a main alg and may have a secondary one (st.alt); useAlt lists the cases trained with the secondary.
  const mainAlg = c => st.edits[c.id] || c.alg;
  const options = c => [...new Set([...(c.alts || []), mainAlg(c), st.alt[c.id]].filter(Boolean))]; // keeps algs typed in earlier
  const usesAlt = c => !!st.alt[c.id] && st.useAlt.includes(c.id);
  const algOf = c => (usesAlt(c) ? st.alt[c.id] : mainAlg(c));
  const isLearnt = c => st.learnt.includes(c.id);
  const isLearning = c => st.learning.includes(c.id) && !isLearnt(c);
  const hasStatus = (c, show) => (show === 'learnt' ? isLearnt(c) : show === 'learning' ? isLearning(c) : show === 'new' ? !isLearnt(c) : show === 'marked' ? isLearnt(c) || isLearning(c) : true);
  const resultsOf = c => st.results[c.id] || [];
  const afterOll = c => c.kind === 'pll' || c.kind === 'cpll'; // PLL algs that reuse OLL moves are easier for someone who knows OLL
  const level = c => Cube.difficulty(algOf(c), st.event === 'OH', afterOll(c));
  const effOf = (c, a = algOf(c)) => Cube.efficiency(a, options(c), st.event === 'OH', afterOll(c));
  const scores = (c, a) => `difficulty ${Cube.difficulty(a, st.event === 'OH', afterOll(c)).toFixed(1)}, efficiency ${effOf(c, a).toFixed(1)}`;
  // Chance of meeting a case: its share of all the states its set covers, the solved (skip) state included.
  // Worked out from the original alg, per set and kind, since 2-look sets mix stages.
  const chances = new Map();
  function chanceOf(c) {
    if (!c.kind || isText(c) || !c.set) return null;
    if (!chances.has(c.id)) {
      // A PBL case like "Adjacent / solved" also covers its upside-down twin. The CLL set leaves out the two cases that are already oriented, so its total is fixed.
      const twin = x => (x.kind === 'pbl' && new Set(x.name.replace(/^PBL /, '').split(' / ')).size > 1 ? 2 : 1);
      const set = (ALG_EVENTS[st.event] || {})[c.set] || [], same = set.filter(x => x.kind === c.kind), count = x => Cube.orbit(x.kind, Cube.invert(Cube.parse(x.alg))) * twin(x);
      const total = { cll: 648 }[c.kind] || same.reduce((a, x) => a + count(x), Cube.orbit(c.kind, []));
      for (const x of same) chances.set(x.id, count(x) ? [count(x), total] : null);
    }
    return chances.get(c.id) || null;
  }
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  const chanceText = c => { const p = chanceOf(c); if (!p) return ''; const g = gcd(p[0], p[1]); return `${p[0] / g}/${p[1] / g}`; };
  const chancePct = c => { const p = chanceOf(c); return p ? `${(100 * p[0] / p[1]).toFixed(p[0] / p[1] < 0.1 ? 2 : 1)}%` : ''; };
  const bandOf = d => (d < 4.5 ? 'easy' : d < 6 ? 'medium' : 'hard');
  const sorted = () => st.order === 'easy' || st.order === 'hard';
  const byLevel = (a, b) => (st.order === 'hard' ? level(b) - level(a) : level(a) - level(b));
  // Other sets of the event that are trained along with the chosen one.
  const extraSets = () => (st.extra[st.event] || []).filter(g => g !== group() && !MARKED.includes(g) && groupNames().includes(g));
  const extraCases = () => {
    const own = new Set(cases().map(c => c.id));
    return extraSets().flatMap(g => (g === 'Custom' ? customCases() : ALG_EVENTS[st.event][g])).filter(c => !own.has(c.id));
  };
  const groupOf = c => (MARKED.includes(group()) ? c.set || 'Custom' : c.group || 'No group'); // the Learning and Learnt sets are grouped by set
  const caseGroups = () => [...new Set(cases().map(groupOf))];
  const matches = (c, band, show, grp) => (grp === 'all' || groupOf(c) === grp) && (band === 'all' || bandOf(level(c)) === band) && hasStatus(c, show);
  // Cases to train: in the chosen difficulty, easiest or hardest first when that order is chosen.
  const visible = () => {
    const pool = MARKED.includes(group()) ? 'all' : st.pool; // these sets are already chosen by their mark
    const list = [...cases().filter(c => matches(c, st.band, pool, st.caseGroup)), ...extraCases().filter(c => matches(c, st.band, pool, 'all'))];
    return sorted() ? list.sort(byLevel) : list;
  };
  // The case list has its own filters and order; they never change what is trained.
  const byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true });
  const SORTS = {
    name: byName, nameDesc: (a, b) => byName(b, a),
    diff: (a, b) => level(a) - level(b) || byName(a, b), diffDesc: (a, b) => level(b) - level(a) || byName(a, b),
    eff: (a, b) => effOf(a) - effOf(b) || byName(a, b), effDesc: (a, b) => effOf(b) - effOf(a) || byName(a, b),
    // cases with no chance (F2L, custom algs, other puzzles) go last either way
    chanceDesc: (a, b) => share(b, -1) - share(a, -1) || byName(a, b), chance: (a, b) => share(a, 2) - share(b, 2) || byName(a, b),
  };
  const share = (c, none) => { const p = chanceOf(c); return p ? p[0] / p[1] : none; };
  const listed = () => {
    const list = cases().filter(c => matches(c, st.listBand, st.listShow, st.listGroup)), order = caseGroups();
    return list.sort(SORTS[st.sort] || ((a, b) => order.indexOf(groupOf(a)) - order.indexOf(groupOf(b))));
  };
  function stats(c) {
    const r = resultsOf(c), t = r.filter(x => x.t != null).map(x => x.t), s = Stats.summary(t);
    return { n: r.length, miss: r.length - t.length, avg: s.average };
  }
  // Cases on other puzzles (kind 'text') have no simulator here: no picture, and their setup is the alg read backwards.
  const isText = c => c.kind === 'text';
  const reverseAlg = a => (a.match(/\S+/g) || []).reverse().map(m => (m.endsWith("'") ? m.slice(0, -1) : m.endsWith('2') ? m : m + "'")).join(' ');
  const setupState = (c, moves) => (isText(c) ? null : Cube.apply(c.kind === 'f2l' ? Cube.maskedF2L() : c.kind === 'layer1' ? Cube.maskedLayer1() : Cube.solved(), moves || Cube.invert(Cube.parse(algOf(c)))));
  // How to draw a case: 'top', 'iso', or '' when a picture would not help.
  function view(c, state) {
    if (!state || isText(c)) return '';
    if (c.kind === 'f2l' || c.kind === 'layer1' || c.kind === 'pbl') return 'iso';
    if (c.kind) return c.kind === 'blind' ? '' : 'top';
    return st.event !== '2x2' && st.event !== 'Blind' && Cube.keepsF2L(state) ? 'top' : '';
  }
  function picture(c, state, size) {
    const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), two = TWO.includes(c.kind), iso = view(c, state) === 'iso';
    const add = (tag, attrs) => {
      const e = document.createElementNS(ns, tag);
      for (const [k, v] of Object.entries({ ...attrs, stroke: '#0006', 'stroke-width': 0.03 })) e.setAttribute(k, v);
      svg.append(e);
    };
    const r = iso ? (two ? 2.1 : 3.1) : two ? 1.6 : 2.1;
    for (const [k, v] of Object.entries({ viewBox: `${-r} ${-r} ${2 * r} ${2 * r}`, width: size, height: size, role: 'img', 'aria-label': 'Picture of the case' })) svg.setAttribute(k, v);
    if (iso) {
      for (const q of Cube.isoView(state, two)) add('polygon', { points: q.pts.map(p => p.map(v => v.toFixed(3)).join()).join(' '), fill: q.f === 'X' ? GREY : COLORS[q.f] });
      return svg;
    }
    for (const q of Cube.topView(state)) {
      if (two && (!q.x || !q.y)) continue; // a 2x2 only has corners
      const corner = q.x && q.y, w = q.side === 'v' ? 0.3 : 0.94, h = q.side === 'h' ? 0.3 : 0.94, k = two ? 0.5 : 1, edge = two ? 1.22 : 1.72;
      const x = q.side === 'v' ? Math.sign(q.x) * edge : q.x * k, y = q.side === 'h' ? Math.sign(q.y) * edge : q.y * k;
      const orient = ['oll', 'eoll', 'ort'].includes(c.kind), grey = (orient && q.f !== 'U') || (c.kind === 'eoll' && corner) || (c.kind === 'cpll' && !corner);
      add('rect', { x: x - w / 2, y: y - h / 2, width: w, height: h, rx: 0.08, fill: grey ? GREY : COLORS[q.f] });
    }
    return svg;
  }

  /* ---------- choosing cases ---------- */
  function pick() {
    const list = visible();
    if (!list.length) return null;
    if (st.order === 'recap' || sorted()) { // every selected case once, shuffled or by difficulty, then again
      queue = queue.filter(id => list.some(c => c.id === id));
      if (!queue.length) {
        queue = list.map(c => c.id);
        if (!sorted()) for (let i = queue.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [queue[i], queue[j]] = [queue[j], queue[i]]; }
      }
      const id = queue.shift();
      return list.find(c => c.id === id);
    }
    const pool = list.length > 1 && cur ? list.filter(c => c.id !== cur.c.id) : list;
    if (st.order === 'random') return pool[Math.floor(Math.random() * pool.length)];
    const avgs = pool.map(c => stats(c)), known = avgs.map(s => s.avg).filter(Number.isFinite), top = known.length ? Math.max(...known) : 1;
    // Weak cases first: new cases count as the slowest, misses add extra weight.
    const w = avgs.map(s => (Number.isFinite(s.avg) ? s.avg / top : 1) ** 2 + (s.n ? s.miss / s.n : 0) + 0.02);
    let r = Math.random() * w.reduce((a, b) => a + b, 0);
    return pool[w.findIndex(x => (r -= x) < 0)] || pool.at(-1);
  }
  function next() {
    const c = pick();
    if (!c) { cur = null; return drawCase(); }
    if (isText(c)) {
      const turn = ['', 'U ', "U' "][Math.floor(Math.random() * 3)]; // Pyraminx turns are thirds
      cur = { c, text: (c.id.startsWith('L4E') ? turn : '') + reverseAlg(algOf(c)), state: null, shown: false };
      return drawCase();
    }
    const inv = Cube.invert(Cube.parse(algOf(c))), rnd = () => Math.floor(Math.random() * 4);
    let moves = inv;
    // A random angle and random U turn give many setups for one last-layer case; F2L only varies the U layer.
    if (LAST_LAYER.includes(c.kind) || (!c.kind && view(c, setupState(c)))) moves = [{ f: 'U', n: rnd() }, ...(c.kind === 'pbl' ? [{ f: 'D', n: rnd() }] : []), ...Cube.turnY(inv, rnd())];
    else if (c.kind === 'f2l' || c.kind === 'layer1') moves = [{ f: 'U', n: rnd() }, ...inv];
    moves = Cube.simplify(moves);
    cur = { c, moves, state: setupState(c, moves), shown: false };
    drawCase();
  }

  /* ---------- timer ---------- */
  function clock() {
    $('trtime').textContent = format(performance.now() - started, 1);
    frame = requestAnimationFrame(clock);
  }
  function press() {
    if (phase === 'running') return finish();
    if (phase !== 'idle' || !cur) return;
    phase = 'ready';
    $('trtime').textContent = '0.00';
    $('trtime').className = 'ready';
  }
  function release() {
    if (phase === 'stopped') phase = 'idle';
    if (phase !== 'ready') return;
    phase = 'running';
    $('trtime').className = '';
    started = performance.now();
    clock();
  }
  function cancel() {
    cancelAnimationFrame(frame);
    phase = 'idle';
    $('trtime').className = '';
    $('trtime').textContent = '0.00';
  }
  function finish() {
    cancelAnimationFrame(frame);
    const t = Math.round(performance.now() - started);
    phase = 'stopped';
    $('trtime').textContent = format(t);
    record(t);
  }
  function record(t) {
    const c = cur.c, id = c.id;
    (st.results[id] ||= []).push({ t, d: Date.now() });
    last = { id, name: c.name, alg: algOf(c), t };
    store();
    next();
    drawLast();
    drawList();
  }

  const NO_POOL = { marked: 'Tick Learning or Learnt for the cases you want to train.', learning: 'Tick Learning for the cases you want to train.', learnt: 'Tick Learnt for the cases you want to train.' };

  /* ---------- drawing ---------- */
  const label = c => (extraSets().length && (c.set || 'Custom') !== group() ? `${c.set || 'Custom'} – ${c.name}` : c.name); // says which other set a case is from
  function drawCase() {
    $('trpic').replaceChildren();
    $('trname').textContent = '';
    $('tralg').textContent = '';
    for (const b of ['trshow', 'trskip', 'trmiss', 'trlearn', 'trlearning']) $(b).disabled = !cur;
    for (const [id, has, on, off] of [['trlearn', isLearnt, 'Learnt ✓', 'Mark learnt'], ['trlearning', isLearning, 'Learning ✓', 'Mark learning']]) {
      const yes = !!cur && has(cur.c);
      $(id).textContent = yes ? on : off;
      $(id).setAttribute('aria-pressed', yes);
    }
    if (!cur) {
      $('trsetup').textContent = (cases().length || extraCases().length) ? ([...cases(), ...extraCases()].some(c => hasStatus(c, st.pool)) ? 'No cases match the trainer’s filters.' : NO_POOL[st.pool]) : group() === 'Learnt' ? 'Mark cases as learnt and they will appear here.' : group() === 'Learning' ? 'Mark cases as learning and they will appear here.' : 'Add your own algs below to train them.';
      return;
    }
    $('trsetup').textContent = cur.text ?? (Cube.text(cur.moves) || '(already set up)');
    if (st.picture && view(cur.c, cur.state)) $('trpic').append(picture(cur.c, cur.state, 150));
    if (cur.c.kind === 'blind') $('trname').textContent = label(cur.c); // the letter is the prompt
    $('trshow').textContent = cur.shown ? 'Hide alg' : 'Show alg';
    if (cur.shown) { $('trname').textContent = label(cur.c); $('tralg').textContent = Cube.grouped(algOf(cur.c)); }
  }
  // An alg that opens large when clicked.
  function algButton(c, alg) {
    const b = el('button', Cube.grouped(alg), 'alg');
    b.type = 'button';
    b.setAttribute('aria-label', `${c.name}: ${alg}. Open larger`);
    b.onclick = () => openAlg(c, alg);
    return b;
  }
  // Pop-up with one alg in large type; any other alg of the case can be viewed and chosen there.
  function openAlg(c, alg) {
    if (phase === 'running') return;
    const sel = $('algpick');
    sel.replaceChildren(...options(c).map(a => new Option(`${Cube.grouped(a)}  – ${scores(c, a)}`, a)));
    sel.value = alg;
    const show = () => {
      const a = sel.value, state = setupState(c, Cube.invert(Cube.parse(a))), main = mainAlg(c), alt = st.alt[c.id], p = el('p', null, 'bigalg');
      p.append(...(Cube.grouped(a).match(/\([^)]*\)|\S+/g) || []).map(m => { const s = el('span', m); s.title = m.replace(/[()]/g, '').split(' ').map(t => `${t}: ${Notation.describe(t)}`).join('\n'); return s; })); // hover a group to read its moves
      $('algname').textContent = c.name;
      $('algpic').replaceChildren(...(view(c, state) ? [picture(c, state, 170)] : []));
      $('algtext').replaceChildren(p);
      const role = a === main ? 'Main alg' : a === alt ? 'Secondary alg' : 'Not chosen';
      $('algnote').textContent = `${groupOf(c)}. D${scores(c, a).slice(1)}.${chanceOf(c) ? ` Chance ${chanceText(c)} (${chancePct(c)}).` : ''} ${role}${a === algOf(c) ? ', training with this' : ''}.`;
      $('alguse').disabled = a === algOf(c);
      $('algalt').disabled = a === main || a === alt;
    };
    const choose = (...args) => { setAlgs(c, ...args); show(); };
    sel.onchange = show;
    $('alguse').onclick = () => { // the secondary alg stays secondary; any other one becomes the main alg
      const a = sel.value, alt = st.alt[c.id] || '';
      if (a === alt && a !== mainAlg(c)) choose(mainAlg(c), alt, true); else choose(a, alt === a ? '' : alt, false);
    };
    $('algalt').onclick = () => choose(mainAlg(c), sel.value, usesAlt(c));
    $('algpickbox').hidden = sel.options.length < 2;
    $('alguse').hidden = $('algalt').hidden = sel.options.length < 2;
    show();
    $('algdlg').showModal();
  }
  function drawLast() {
    $('trlast').hidden = !last;
    if (!last) return;
    $('trlasttext').replaceChildren(el('b', last.t == null ? 'Missed' : format(last.t)), ` ${last.name}: ${Cube.grouped(last.alg)}`);
  }
  function drawList() {
    const all = listed(), on = visible(), done = all.flatMap(c => resultsOf(c)), times = done.filter(x => x.t != null).map(x => x.t), s = Stats.summary(times);
    const set = cases();
    $('trsum').textContent = `${set.filter(isLearnt).length} of ${set.length} learnt, ${set.filter(isLearning).length} learning. Training ${on.length}, showing ${all.length}. ${done.length.toLocaleString()} attempts, average ${format(s.average)}, ${(done.length - times.length).toLocaleString()} missed.`;
    picked = new Set(all.filter(c => picked.has(c.id)).map(c => c.id)); // only listed cases can stay selected
    const head = el('tr');
    for (const h of ['Learnt', 'Learning', 'Case', 'Group', 'Algorithm', 'Diff.', 'Eff.', 'Chance', 'Tries', 'Avg', '']) head.append(el('th', h));
    let heading = null;
    $('trtable').replaceChildren(head, ...all.flatMap(c => {
      const extra = [];
      if (!SORTS[st.sort] && heading !== groupOf(c)) { // a heading above each case group in the default order
        heading = groupOf(c);
        const members = set.filter(x => groupOf(x) === heading), h = el('tr', null, 'trgroup'), th = el('th', `${heading} `);
        th.colSpan = 11;
        th.append(el('span', `${members.filter(isLearnt).length} of ${members.length} learnt`));
        h.append(th);
        extra.push(h);
      }
      const tr = el('tr'), cell = (...x) => { const td = el('td'); td.append(...x); tr.append(td); }, x = stats(c);
      tr.dataset.id = c.id;
      const mark = el('input');
      mark.type = 'checkbox';
      mark.checked = isLearnt(c);
      mark.setAttribute('aria-label', `${c.name} learnt`);
      mark.onchange = () => { mark.blur(); setStatus(c, mark.checked ? 'learnt' : ''); };
      cell(mark);
      const prog = el('input');
      prog.type = 'checkbox';
      prog.checked = isLearning(c);
      prog.setAttribute('aria-label', `Learning ${c.name}`);
      prog.onchange = () => { prog.blur(); setStatus(c, prog.checked ? 'learning' : ''); };
      cell(prog);
      const wrap = el('div', null, 'trcase'), state = setupState(c);
      if (st.listPicture && view(c, state)) wrap.append(picture(c, state, 36));
      wrap.append(c.name);
      cell(wrap);
      cell(el('span', groupOf(c), 'trg'));
      if (editing === c.id) {
        const err = el('div', '', 'note'), box = el('div', null, 'treditor');
        err.setAttribute('role', 'alert');
        const field = (label, control) => { const l = el('label', label); l.append(control); box.append(l); return control; };
        // Built-in cases choose from known algs or type their own; custom cases have nothing to choose from, so they are typed.
        const OWN = '(own)'; // option value for typing an alg; no real alg looks like this
        const pickAlg = (label, none, current) => {
          const typed = el('input', null, 'tredit'), wrap = el('div', null, 'trpick');
          typed.placeholder = "Type an alg, such as R U R' U'";
          typed.setAttribute('aria-label', label + ', typed');
          if (!c.kind) { typed.value = current; wrap.append(typed); return { wrap, typed, value: () => typed.value }; }
          const sel = el('select', null, 'tredit');
          sel.setAttribute('aria-label', label);
          if (none) sel.add(new Option('None', ''));
          for (const a of options(c)) sel.add(new Option(`${Cube.grouped(a)}  – ${scores(c, a)}`, a));
          sel.add(new Option('Type your own…', OWN));
          sel.value = current;
          const sync = () => { typed.hidden = sel.value !== OWN; if (!typed.hidden) typed.focus(); };
          sel.onchange = sync;
          typed.hidden = true;
          wrap.append(sel, typed);
          return { wrap, typed, value: () => (sel.value === OWN ? typed.value : sel.value) };
        };
        const mainPick = pickAlg('Main alg', false, mainAlg(c)), altPick = pickAlg('Secondary alg', true, st.alt[c.id] || '');
        field('Main alg', mainPick.wrap);
        field('Secondary alg (optional)', altPick.wrap);
        const use = field('Train with', el('select', null, 'truse'));
        use.append(new Option('Main alg', 'main'), new Option('Secondary alg', 'alt'));
        use.value = usesAlt(c) ? 'alt' : 'main';
        const save = () => { err.textContent = setAlgs(c, mainPick.value(), altPick.value(), use.value === 'alt'); };
        const close = () => { editing = null; drawList(); };
        for (const p of [mainPick, altPick]) p.typed.onkeydown = e => { if (e.key === 'Enter') save(); };
        box.onkeydown = e => { if (e.key === 'Escape') close(); };
        const bar = el('div', null, 'actions'), ok = el('button', 'Save', 'primary'), no = el('button', 'Cancel');
        ok.type = no.type = 'button';
        ok.onclick = save;
        no.onclick = close;
        bar.append(ok, no);
        box.append(err, bar);
        cell(box);
      } else {
        const lines = [algButton(c, mainAlg(c))];
        if (st.alt[c.id]) {
          lines.push(algButton(c, st.alt[c.id]));
          lines[usesAlt(c) ? 0 : 1].classList.add('unused');
          lines.forEach((b, i) => { // right-click the alg that is not in use to train with it
            const inUse = usesAlt(c) === (i === 1);
            b.title = `${i ? 'Secondary' : 'Main'} alg (${inUse ? 'training with this' : 'right-click to train with this'})`;
            b.oncontextmenu = e => {
              if (e.ctrlKey || e.metaKey) return;
              e.preventDefault();
              if (!inUse && phase === 'idle') option('swap', c);
            };
          });
        }
        cell(...lines);
      }
      const d = level(c);
      cell(d.toFixed(1));
      cell(effOf(c).toFixed(1));
      const ch = el('span', chanceText(c) || '–', 'trchance');
      if (chanceOf(c)) ch.title = `${chancePct(c)} of the time`;
      cell(ch);
      cell(String(x.n));
      cell(format(x.avg));
      const menu = el('select');
      menu.setAttribute('aria-label', `Options for ${c.name}`);
      menu.append(new Option('…', ''), new Option('Edit algs', 'edit'));
      if (st.alt[c.id]) menu.add(new Option(usesAlt(c) ? 'Train with main alg' : 'Train with secondary alg', 'swap'));
      if (st.edits[c.id]) menu.add(new Option('Restore original main alg', 'restore'));
      if (x.n) menu.add(new Option('Clear times', 'clear'));
      if (!c.kind) menu.add(new Option('Remove', 'remove'));
      menu.onchange = () => { const v = menu.value; menu.value = ''; menu.blur(); option(v, c); };
      cell(menu);
      return [...extra, tr];
    }));
    drawPicked();
    if (editing) $('trtable').querySelector('.tredit')?.focus();
  }
  /* ---------- several cases at once ---------- */
  function drawPicked() {
    for (const tr of $('trtable').rows) if (tr.dataset.id) { const on = picked.has(tr.dataset.id); tr.classList.toggle('picked', on); tr.setAttribute('aria-selected', on); }
    $('trbulk').hidden = !picked.size;
    $('trbulkn').textContent = `${picked.size} selected`;
  }
  function pickRow(e) {
    const id = e.target.closest('tr')?.dataset.id;
    if (!id || !(e.ctrlKey || e.metaKey || e.shiftKey) || e.target.closest('.treditor')) return;
    e.preventDefault(); // the click selects the row instead of using the checkbox, alg or menu under it
    e.stopPropagation();
    if (e.type !== 'click') return;
    if (e.shiftKey) {
      const ids = listed().map(c => c.id), a = ids.indexOf(picked.size && ids.includes(anchor) ? anchor : id), b = ids.indexOf(id);
      for (const x of ids.slice(Math.min(a, b), Math.max(a, b) + 1)) picked.add(x);
    } else {
      if (picked.has(id)) picked.delete(id); else picked.add(id);
      anchor = id;
    }
    drawPicked();
  }
  function bulk(op) {
    const ids = [...picked], not = list => list.filter(i => !picked.has(i));
    st.learning = not(st.learning);
    st.learnt = not(st.learnt);
    if (op !== 'none') st[op].push(...ids);
    if (MARKED.includes(group())) fillCaseGroups();
    selectionChanged();
    if (phase === 'idle') drawCase();
  }
  function clearPicked() { picked.clear(); anchor = null; drawPicked(); }

  function putStatus(id, status) { // 'learning', 'learnt' or '' for neither
    for (const k of ['learning', 'learnt']) {
      st[k] = st[k].filter(i => i !== id);
      if (k === status) st[k].push(id);
    }
    if (MARKED.includes(group())) fillCaseGroups();
  }
  function setStatus(c, status) {
    putStatus(c.id, status);
    selectionChanged();
    if (phase === 'idle') drawCase();
  }
  function selectionChanged() {
    queue = [];
    if (phase === 'idle' && !(cur && visible().some(c => c.id === cur.c.id))) next();
    store();
    drawList();
  }

  /* ---------- editing ---------- */
  // Problem with an alg as text, or '' when it is fine. For built-in cases it must solve that same case.
  function check(text, c) {
    let moves;
    try { moves = Cube.parse(text); } catch (e) { return e.message + '.'; }
    if (!moves.length) return 'Enter at least one move.';
    if (!c || !c.kind || isText(c)) return ''; // custom algs and other puzzles can only be checked for valid moves
    if (c.kind === 'blind') return Cube.apply(Cube.solved(), moves).join() === Cube.apply(Cube.solved(), Cube.parse(c.alg)).join() ? '' : `That alg does not do the same as the original for ${c.name}.`;
    const inv = Cube.invert(Cube.parse(c.alg));
    for (let y = 0; y < (c.kind === 'f2l' || c.kind === 'layer1' ? 1 : 4); y++) {
      for (let a = 0; a < 4; a++) {
        const s = Cube.apply(Cube.solved(), [...Cube.turnY(inv, y), { f: 'U', n: a }, ...moves]);
        if (Cube.reached(c.kind, s)) return '';
      }
    }
    return `That alg does not solve ${c.name}.`;
  }
  function setAlgs(c, mainText, altText, useAlt) {
    const tidy = t => t.trim().replace(/[’‘`]/g, "'"), t = tidy(mainText), a = tidy(altText);
    const bad = check(t, c), badAlt = a ? (a === t ? 'Choose a different alg from the main one.' : check(a, c)) : useAlt ? 'Choose a secondary alg to train with it.' : '';
    if (bad) return 'Main alg: ' + bad;
    if (badAlt) return 'Secondary alg: ' + badAlt;
    if (!c.kind) c.alg = t;
    else if (t === c.alg) delete st.edits[c.id];
    else st.edits[c.id] = t;
    st.useAlt = st.useAlt.filter(i => i !== c.id);
    if (a) st.alt[c.id] = a; else delete st.alt[c.id];
    if (a && useAlt) st.useAlt.push(c.id);
    editing = null;
    if (cur?.c.id === c.id && phase === 'idle') next();
    store();
    drawList();
    return '';
  }
  async function option(op, c) {
    if (op === 'edit') { editing = c.id; return drawList(); }
    if (op === 'swap') st.useAlt = usesAlt(c) ? st.useAlt.filter(i => i !== c.id) : [...st.useAlt, c.id];
    if (op === 'restore') delete st.edits[c.id];
    if (op === 'clear') {
      if (!(await ask(`Clear all ${resultsOf(c).length} times for ${c.name}? This cannot be undone.`, 'Clear'))) return;
      delete st.results[c.id];
    }
    if (op === 'remove') {
      if (!(await ask(`Remove ${c.name} and its times? This cannot be undone.`, 'Remove'))) return;
      st.custom = st.custom.filter(x => x.id !== c.id);
      st.learnt = st.learnt.filter(i => i !== c.id);
      st.learning = st.learning.filter(i => i !== c.id);
      st.useAlt = st.useAlt.filter(i => i !== c.id);
      delete st.alt[c.id];
      fillCaseGroups();
      delete st.results[c.id];
    }
    if (last?.id === c.id && (op === 'clear' || op === 'remove')) { last = null; drawLast(); }
    if (cur?.c.id === c.id && op !== 'clear') next();
    store();
    drawList();
  }

  // Fills both case group menus, going back to All when a group is gone.
  function fillCaseGroups() {
    const names = caseGroups();
    for (const [id, k] of [['trcasegroup', 'caseGroup'], ['trlistgroup', 'listGroup']]) {
      if (!names.includes(st[k])) st[k] = 'all';
      $(id).replaceChildren(new Option('All', 'all'), ...names.map(n => new Option(n, n)));
      $(id).value = st[k];
    }
  }
  function fillExtra() {
    const on = extraSets();
    $('trextralist').replaceChildren(...groupNames().filter(g => g !== group() && !MARKED.includes(g)).map(g => {
      const l = el('label'), b = el('input');
      b.type = 'checkbox';
      b.value = g;
      b.checked = on.includes(g);
      l.append(b, g);
      return l;
    }));
    $('trextrasum').textContent = on.length ? on.join(', ') : 'None';
  }
  function refresh() {
    $('trmsg').textContent = '';
    cancel();
    queue = [];
    cur = null;
    editing = null;
    picked.clear();
    anchor = null;
    $('trevent').value = st.event;
    $('trtitle').textContent = `${st.event} · ${group()}`;
    $('trmethod').replaceChildren(...methodNames().map(m => new Option(m, m)));
    $('trmethod').value = method();
    $('trmethodbox').hidden = methodNames().length < 2;
    $('trset').replaceChildren(...groupNames().map(g => new Option(g, g)));
    $('trset').value = group();
    $('trhold').textContent = {
      Blind: 'Do this setup on a solved cube, then run the alg for the letter. Letters are Speffz; buffers are DF for edges and UBL for corners.',
      Pyraminx: 'Hold a solved Pyraminx with one corner on top and a face toward you, then do this setup. U is the top corner, L and R the front corners. Tips are left out.',
      '4x4': 'Hold a solved 4x4 with yellow on top and green in front, then do this setup. r and l turn the inner slice only; Rw and Uw turn two layers.',
      '5x5': 'Hold a solved 5x5 with yellow on top and green in front, then do this setup. r and l turn the second layer only; Rw and Uw turn two layers.',
    }[st.event] || `Hold a solved ${st.event === '2x2' ? '2x2' : 'cube'} with yellow on top and green in front, then do this setup:`;
    $('trorder').value = st.order;
    $('trband').value = st.band;
    $('trsort').value = st.sort;
    $('trpool').value = st.pool;
    $('trlistband').value = st.listBand;
    $('trlistshow').value = st.listShow;
    $('trlistpic').checked = st.listPicture;
    $('trpicture').checked = st.picture;
    fillCaseGroups();
    fillExtra();
    $('trcustom').hidden = group() !== 'Custom';
    next();
    drawLast();
    drawList();
  }

  /* ---------- pages ---------- */
  const onPage = () => !$('page-trainer').hidden;
  const onTrainer = () => !$('page-trainer').hidden && !$('trtrain').hidden; // the timer only listens on the training view

  /* ---------- printable alg sheet ---------- */
  // A sheet of every case marked learning in one event, laid out like a printed alg list. The browser's print window saves it as a PDF.
  // Runs fn as if `event` were the chosen one, for the helpers that read the event from st.
  const during = (event, fn) => { const was = st.event; st.event = event; try { return fn(); } finally { st.event = was; } };
  const learningIn = event => during(event, () => [...allCases(), ...customCases()].filter(isLearning));
  // The sections of one cube: its cases marked learning, by set. `named` puts the cube's name in the headings.
  function sheetSections(event, named) {
    const bySet = new Map(), out = [], list = learningIn(event);
    for (const c of list) { const k = c.set || 'Custom'; if (!bySet.has(k)) bySet.set(k, []); bySet.get(k).push(c); }
    for (const [set, cs] of bySet) {
      const sec = el('section', null, 'sheetset'), grid = el('div', null, 'sheetgrid');
      sec.append(el('h2', `${named ? event + ' · ' : ''}${set} (${cs.length})`));
      for (const c of cs.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))) {
        const card = el('article', null, 'sheetcard'), state = setupState(c), alg = algOf(c), other = [mainAlg(c), st.alt[c.id]].find(a => a && a !== alg);
        if (state && view(c, state)) card.append(picture(c, state, 84));
        const text = el('div', null, 'sheettext');
        // each bracketed group stays on one line
        const algLine = (a, cls, lead = '') => { const p = el('p', lead, cls); for (const g of Cube.grouped(a).match(/\([^)]*\)|\S+/g) || []) p.append(el('span', g), ' '); return p; };
        const name = el('h3', c.name);
        if (chanceOf(c)) { const ch = el('span', chanceText(c), 'sheetchance'); ch.title = 'Chance of this case'; name.append(' ', ch); }
        text.append(name, algLine(alg, 'sheetalg'));
        if (other) text.append(algLine(other, 'sheetalt', 'Also: '));
        card.append(text);
        grid.append(card);
      }
      sec.append(grid);
      out.push(sec);
    }
    return out;
  }
  // The printable sheet. It opens with one cube ticked; any other cubes with cases marked learning can be added.
  function openSheet(event) {
    const sheet = $('sheet'), body = el('div', null, 'sheetbody'), counts = new Map(Object.keys(ALG_EVENTS).map(e => [e, learningIn(e).length]));
    const picks = el('fieldset', null, 'sheetpick'), chosen = new Set(counts.get(event) ? [event] : []);
    picks.append(el('legend', 'Cubes to include'));
    for (const [e, n] of counts) {
      const box = el('input'), l = el('label');
      box.type = 'checkbox';
      box.checked = chosen.has(e);
      box.disabled = !n;
      box.onchange = () => { if (box.checked) chosen.add(e); else chosen.delete(e); draw(); };
      l.append(box, `${e} (${n})`);
      if (!n) l.title = `No ${e} cases are marked learning`;
      picks.append(l);
    }
    function draw() {
      const events = [...counts.keys()].filter(e => chosen.has(e)), n = events.reduce((a, e) => a + counts.get(e), 0), head = el('header', null, 'sheethead');
      const names = events.length > 1 ? `${events.slice(0, -1).join(', ')} and ${events.at(-1)}` : events[0] || '';
      head.append(el('h1', names ? `${names} algs I'm learning` : "Algs I'm learning"), el('p', `${n} case${n === 1 ? '' : 's'} · ${dayKey(new Date())}`));
      body.replaceChildren(head, ...events.flatMap(e => during(e, () => sheetSections(e, events.length > 1))));
      if (!n) body.append(el('p', [...counts.values()].some(Boolean) ? (counts.get(event) ? 'Tick at least one cube above.' : `No ${event} cases are marked learning yet. Tick another cube above.`) : 'No cases are marked learning yet. Tick Learning in the case list, then come back.', 'sheetempty'));
      print.disabled = !n;
    }
    const bar = el('div', null, 'sheetbar'), print = el('button', 'Print / Save as PDF', 'primary'), close = el('button', 'Close');
    print.type = close.type = 'button';
    print.onclick = () => print_();
    close.onclick = closeSheet;
    bar.append(picks, el('p', 'In the print window, choose "Save as PDF" to keep a copy.', 'note'), print, close);
    draw();
    sheet.replaceChildren(bar, body);
    sheet.hidden = false;
    document.body.classList.add('sheeton');
    scrollTo(0, 0);
  }
  const print_ = () => window.print();
  function closeSheet() { $('sheet').hidden = true; document.body.classList.remove('sheeton'); }

  /* ---------- home ---------- */
  const casesOf = (event, set) => (set === 'Custom' ? st.custom.filter(c => (c.event || '3x3') === event) : ALG_EVENTS[event][set] || []);
  function progress(list) {
    const learnt = list.filter(isLearnt).length, learning = list.filter(isLearning).length, n = list.length;
    const bar = el('div', null, 'trbar'), a = el('span', null, 'trbarlearnt'), b = el('span', null, 'trbarlearning');
    a.style.width = (n ? 100 * learnt / n : 0) + '%';
    b.style.width = (n ? 100 * learning / n : 0) + '%';
    bar.append(a, b);
    bar.setAttribute('role', 'img');
    bar.setAttribute('aria-label', `${learnt} of ${n} learnt, ${learning} learning`);
    return { bar, text: `${learnt}/${n} learnt${learning ? `, ${learning} learning` : ''}`, learnt, learning, n };
  }
  function lastPractised(ids) {
    let t = 0;
    for (const id of ids) for (const r of st.results[id] || []) if (r.d > t) t = r.d;
    return t;
  }
  // Opens the training view on a set; with no arguments it continues where you left off.
  function openSet(event, methodName, set) {
    if (event) {
      st.event = event;
      st.methods = { ...st.methods, [event]: methodName };
      st.groups = { ...st.groups, [event]: set };
    }
    st.view = 'train';
    store();
    showView();
    refresh();
  }
  function goHome() {
    if (phase !== 'idle') cancel();
    st.view = 'home';
    store();
    showView();
  }
  function showView() {
    const home = st.view !== 'train';
    $('trhome').hidden = !home;
    $('trtrain').hidden = home;
    if (home) drawHome();
  }
  function drawHome() {
    const m = METHODS[st.event] ? method() : '', set = st.groups[st.event] || '';
    const here = set && !MARKED.includes(set) ? progress(casesOf(st.event, set)) : null, c = $('trcontinue');
    const go = el('button', 'Continue training', 'primary');
    go.type = 'button';
    go.onclick = () => openSet();
    c.replaceChildren(el('h2', 'Continue'), el('p', `${st.event} · ${m} · ${group()}`, 'trwhere'), ...(here ? [here.bar, el('p', here.text, 'note')] : []), go);

    // totals across every event
    const all = Object.keys(ALG_EVENTS).flatMap(e => [...new Map(Object.values(ALG_EVENTS[e]).flat().map(x => [x.id, x])).values()]);
    const attempts = Object.values(st.results).reduce((a, r) => a + r.length, 0);
    $('trtotals').replaceChildren(...[[all.filter(isLearnt).length, 'cases learnt'], [all.filter(isLearning).length, 'cases learning'], [attempts.toLocaleString(), 'timed attempts']]
      .map(([v, k]) => { const d = el('div'); d.append(el('b', String(v)), el('span', k)); return d; }));

    $('trevents').replaceChildren(...Object.keys(ALG_EVENTS).map(event => {
      const card = el('section', null, 'card trevent'), every = [...new Map(Object.values(ALG_EVENTS[event]).flat().map(x => [x.id, x])).values()], p = progress(every);
      const when = lastPractised(every.map(x => x.id)), head = el('div', null, 'trevhead');
      head.append(el('h2', event), el('span', when ? `Last trained ${dayKey(new Date(when))}` : 'Not trained yet', 'note'));
      card.append(head, p.bar, el('p', p.text, 'note'));
      // Only the chosen method's sets are shown; events with several methods get a switch to choose one.
      const names = Object.keys(METHODS[event]), name = METHODS[event][st.methods[event]] ? st.methods[event] : names[0];
      if (names.length > 1) {
        const pick = el('div', null, 'trmethods');
        pick.setAttribute('role', 'radiogroup');
        pick.setAttribute('aria-label', `${event} method`);
        for (const n of names) {
          const b = el('button', n);
          b.type = 'button';
          b.setAttribute('role', 'radio');
          b.setAttribute('aria-checked', n === name);
          b.onclick = () => { st.methods = { ...st.methods, [event]: n }; if (st.event === event) refresh(); store(); drawHome(); };
          pick.append(b);
        }
        card.append(el('p', 'Method', 'trmlabel'), pick);
      }
      const grid = el('div', null, 'trsets');
      for (const s of METHODS[event][name]) {
        const list = casesOf(event, s), q = progress(list), b = el('button', null, 'trsetbtn');
        b.type = 'button';
        b.append(el('b', s), el('span', `${list.length} cases`), q.bar, el('span', q.text, 'note'));
        b.onclick = () => openSet(event, name, s);
        grid.append(b);
      }
      card.append(grid);
      const extras = el('div', null, 'actions'), custom = casesOf(event, 'Custom').length;
      // Mark every case of the chosen method learnt, or take those marks off again.
      const methodCases = [...new Map(METHODS[event][name].flatMap(g => casesOf(event, g)).map(x => [x.id, x])).values()];
      const done = methodCases.length > 0 && methodCases.every(isLearnt), whole = el('button', done ? `Unmark ${name}` : `Mark all of ${name} learnt`, done ? '' : 'primary');
      whole.type = 'button';
      whole.onclick = async () => {
        const ids = new Set(methodCases.map(x => x.id));
        const q = done ? `Take the learnt mark off all ${ids.size} ${event} ${name} cases?` : `Mark all ${ids.size} ${event} ${name} cases as learnt? Cases marked learning become learnt.`;
        if (!(await ask(q, done ? 'Unmark all' : 'Mark learnt'))) return;
        st.learning = st.learning.filter(id => !ids.has(id));
        st.learnt = st.learnt.filter(id => !ids.has(id));
        if (!done) st.learnt.push(...ids);
        queue = [];
        store();
        refresh();
        drawHome();
      };
      extras.append(whole);
      const nLearning = every.filter(isLearning).length + casesOf(event, 'Custom').filter(isLearning).length;
      const pdf = el('button', `Alg sheet of learning (${nLearning})`);
      pdf.type = 'button';
      pdf.onclick = () => openSheet(event);
      extras.append(pdf);
      for (const [label, s] of [[`Train all learning (${nLearning})`, 'Learning'], [`Learnt cases (${every.filter(isLearnt).length})`, 'Learnt'], [`Custom algs (${custom})`, 'Custom']]) {
        const b = el('button', label);
        b.type = 'button';
        b.onclick = () => openSet(event, METHODS[event][st.methods[event]] ? st.methods[event] : Object.keys(METHODS[event])[0], s); // keep the event's method
        extras.append(b);
      }
      card.append(extras);
      return card;
    }));
  }
  function showPage(name) {
    if (phase !== 'idle') cancel();
    for (const p of ['stats', 'trainer']) {
      $('page-' + p).hidden = p !== name;
      const b = $('nav-' + p);
      if (p === name) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    }
    try { localStorage.setItem('cubestats-page', name); } catch { /* only a convenience */ }
    if (name === 'stats') draw();
  }

  async function init() {
    $('trevent').append(...Object.keys(ALG_EVENTS).map(e => new Option(e, e)));
    $('trevent').onchange = () => { st.event = $('trevent').value; $('trevent').blur(); refresh(); store(); };
    for (const p of ['stats', 'trainer']) $('nav-' + p).onclick = () => { if (p === 'trainer' && onPage()) return goHome(); showPage(p); }; // clicking Alg trainer again goes home
    $('trhomebtn').onclick = goHome;
    $('trsheetbtn').onclick = () => openSheet(st.event);
    $('trnotation').onclick = $('trnotation2').onclick = $('algnotation').onclick = () => Notation.open();
    $('notclose').onclick = () => $('notdlg').close();
    $('notdlg').onclick = e => { if (e.target === $('notdlg')) $('notdlg').close(); };
    addEventListener('keydown', e => { if (e.key === 'Escape' && !$('sheet').hidden) closeSheet(); });
    $('trmethod').onchange = () => { st.methods = { ...st.methods, [st.event]: $('trmethod').value }; $('trmethod').blur(); refresh(); store(); };
    $('trset').onchange = () => { st.groups = { ...st.groups, [st.event]: $('trset').value }; $('trset').blur(); refresh(); store(); };
    $('trorder').onchange = () => { st.order = $('trorder').value; $('trorder').blur(); queue = []; if (phase === 'idle') next(); store(); drawList(); };
    $('trband').onchange = () => { st.band = $('trband').value; $('trband').blur(); selectionChanged(); };
    $('trextralist').onchange = () => {
      st.extra = { ...st.extra, [st.event]: [...[...$('trextralist').querySelectorAll(':checked')].map(b => b.value), ...(st.extra[st.event] || []).filter(g => g === group())] };
      $('trextrasum').textContent = extraSets().join(', ') || 'None';
      selectionChanged();
    };
    addEventListener('pointerdown', e => { if (!$('trextramenu').contains(e.target)) $('trextramenu').open = false; });
    $('trextramenu').onkeydown = e => { if (e.key === 'Escape') { $('trextramenu').open = false; $('trextrasum').focus(); } };
    $('trcasegroup').onchange = () => { st.caseGroup = $('trcasegroup').value; $('trcasegroup').blur(); selectionChanged(); };
    $('trpool').onchange = () => { st.pool = $('trpool').value; $('trpool').blur(); selectionChanged(); };
    $('trlearning').onclick = () => setStatus(cur.c, isLearning(cur.c) ? '' : 'learning');
    $('trlearn').onclick = () => setStatus(cur.c, isLearnt(cur.c) ? '' : 'learnt');
    for (const [id, k] of [['trlistband', 'listBand'], ['trlistshow', 'listShow'], ['trlistgroup', 'listGroup']]) $(id).onchange = () => { st[k] = $(id).value; $(id).blur(); store(); drawList(); };
    $('trlistpic').onchange = () => { st.listPicture = $('trlistpic').checked; $('trlistpic').blur(); store(); drawList(); };
    $('trsort').onchange = () => { st.sort = $('trsort').value; $('trsort').blur(); store(); drawList(); };
    $('trpicture').onchange = () => { st.picture = $('trpicture').checked; $('trpicture').blur(); drawCase(); store(); };
    $('trall').onclick = () => { picked = new Set(listed().map(c => c.id)); drawPicked(); };
    $('trshow').onclick = () => { cur.shown = !cur.shown; drawCase(); };
    for (const t of ['mousedown', 'click']) $('trtable').addEventListener(t, pickRow, true);
    for (const b of $('trbulk').querySelectorAll('button[value]')) b.onclick = () => bulk(b.value);
    $('trbulkclear').onclick = clearPicked;
    $('tralg').onclick = () => openAlg(cur.c, algOf(cur.c));
    $('algclose').onclick = () => $('algdlg').close();
    $('algdlg').onclick = e => { if (e.target === $('algdlg')) $('algdlg').close(); };
    $('trskip').onclick = () => { cancel(); next(); };
    $('trmiss').onclick = () => { cancel(); record(null); };
    $('trundo').onclick = () => { // removes the last attempt
      st.results[last.id]?.pop();
      if (!st.results[last.id]?.length) delete st.results[last.id];
      last = null;
      drawLast();
      selectionChanged();
      if (phase === 'idle') drawCase();
    };
    $('trcustom').onsubmit = e => {
      e.preventDefault();
      const name = $('trnewname').value.trim(), alg = $('trnewalg').value.trim().replace(/[’‘`]/g, "'"), problem = name ? check(alg) : 'Enter a name.';
      $('trmsg').textContent = problem;
      if (problem) return;
      st.custom.push({ id: 'custom-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7), event: st.event, group: $('trnewgroup').value.trim(), name, alg });
      fillCaseGroups();
      $('trnewname').value = $('trnewalg').value = '';
      if (!cur) next();
      store();
      drawList();
    };
    // Mouse clicks should not leave a button focused, or the space bar would press it again.
    $('page-trainer').addEventListener('click', e => { const b = e.target.closest('button'); if (b && e.detail) b.blur(); });
    addEventListener('keydown', e => {
      if (!ready || !onTrainer() || document.querySelector('dialog[open]')) return;
      if (phase === 'running') { e.preventDefault(); if (!e.repeat) { if (e.key === 'Escape') cancel(); else press(); } return; }
      if (e.key === 'Escape' && picked.size && !editing) return clearPicked();
      if (e.code !== 'Space' || e.target.closest('input, select, textarea, button, summary')) return;
      e.preventDefault();
      if (!e.repeat) press();
    });
    addEventListener('keyup', e => {
      if (!ready || !onTrainer()) return;
      if (phase === 'stopped') { phase = 'idle'; e.preventDefault(); }
      else if (phase === 'ready' && e.code === 'Space') { e.preventDefault(); release(); }
    });
    addEventListener('blur', () => { if (phase === 'ready' || phase === 'stopped') { if (phase === 'ready') cancel(); phase = 'idle'; } });
    const pad = $('trtime');
    pad.onpointerdown = e => { e.preventDefault(); pad.setPointerCapture(e.pointerId); press(); };
    pad.onpointerup = release;
    pad.onpointercancel = () => { if (phase === 'ready') cancel(); else if (phase === 'stopped') phase = 'idle'; };
    addEventListener('drop', () => showPage('stats'));

    let page = 'stats';
    try { page = localStorage.getItem('cubestats-page') === 'trainer' ? 'trainer' : 'stats'; } catch { /* default page */ }
    showPage(page);
    let saved = null;
    try { saved = await getKV('trainer'); } catch { /* starts empty */ }
    ready = true;
    load(saved);
    Sync.loaded();
  }
  function load(saved) { // also used when syncing brings newer data
    st = { ...structuredClone(DEFAULTS), ...saved };
    delete st.off; // from before training followed the marks
    delete st.show;
    if (!ALG_EVENTS[st.event]) st.event = '3x3';
    last = null;
    refresh();
    showView();
  }
  return { init, load, busy: () => phase !== 'idle' || !!editing };
})();
Trainer.init();
Sync.init();
