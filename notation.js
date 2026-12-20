'use strict';
/* Notation helper: what each move letter means, with a picture of a solved cube just after that move. Uses Cube and el() at call time. */
const Notation = (() => {
  const COLORS = { U: '#f2d21b', D: '#f4f4f0', F: '#1f9d4d', B: '#2a62d6', R: '#f07c1a', L: '#d0312d' };
  const GROUPS = [
    ['Slices', 'Turn only a middle layer. M follows L, E follows D, and S follows F.', [
      ['M', 'Middle layer, like L'], ['E', 'Equator layer, like D'], ['S', 'Standing layer, like F'],
    ]],
    ['Rotations', 'Turn the whole cube in your hands; nothing changes relative to the cube. x follows R, y follows U, z follows F.', [
      ['x', 'Whole cube, like R'], ['y', 'Whole cube, like U'], ['z', 'Whole cube, like F'],
    ]],
    ['Face turns', 'Turn one outer layer a quarter turn clockwise, as if you were looking straight at that face.', [
      ['R', 'Right face'], ['L', 'Left face'], ['U', 'Up (top) face'], ['D', 'Down (bottom) face'], ['F', 'Front face'], ['B', 'Back face'],
    ]],
    ['Prime and double', 'A ′ or \' after a letter turns the other way (anticlockwise). A 2 turns it twice; the direction does not matter.', [
      ["R'", 'Right face, anticlockwise'], ['R2', 'Right face, half turn'], ["U'", 'Up face, anticlockwise'], ['U2', 'Up face, half turn'],
    ]],
    ['Wide turns', 'A lowercase letter, or the letter with a w (Rw), turns the outer layer and the middle layer next to it together.', [
      ['r', 'Right two layers (same as Rw)'], ['l', 'Left two layers'], ['u', 'Top two layers'], ['f', 'Front two layers'],
    ]],
  ];
  const BIG = [
    ['4x4 and 5x5', 'Rw, Uw and so on turn the two outer layers. In this app’s parity algs, lowercase r and l mean only the second layer (the inner slice). On a 5x5, 3Rw turns three layers.'],
    ['Pyraminx', 'U, L, R and B turn the big layer at that corner: U is the top, L and R the front left and right, B the back. Lowercase letters turn just the tip. A turn is a third of a full turn, clockwise as you look at that corner.'],
    ['Brackets', 'Brackets such as (R U R′ U′) only group easy sequences you would turn in one go. They do not change the moves.'],
  ];

  // Moves on faces you cannot see are drawn with the cube turned round, so the turned layer faces you.
  const VIEW = { L: ['y2', 'seen from the back'], B: ['y2', 'seen from the back'], D: ['x2', 'seen from below'], l: ['y2', 'seen from the back'], b: ['y2', 'seen from the back'], d: ['x2', 'seen from below'] };
  // The cube just after one move (or untouched, for an empty move), and which stickers are in the turned layer.
  function after(move) {
    const solved = Cube.solved(), layer = move ? Cube.inLayer(move) : solved.map(() => true), [turn] = VIEW[move[0]] || [''];
    const moved = Cube.applyLayers(solved.map((_, i) => i), `${move} ${turn}`);
    return { colors: moved.map(i => solved[i]), bright: moved.map(i => layer[i]) };
  }
  function picture(move, size) {
    const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), { colors, bright } = after(move);
    for (const [k, v] of Object.entries({ viewBox: '-3.1 -3.1 6.2 6.2', width: size, height: size, role: 'img', 'aria-label': move ? `A solved cube after ${move}; the turned stickers are bright` : 'A solved cube before the move' })) svg.setAttribute(k, v);
    for (const q of Cube.isoView(colors)) {
      const e = document.createElementNS(ns, 'polygon');
      for (const [k, v] of Object.entries({ points: q.pts.map(p => p.map(n => n.toFixed(3)).join()).join(' '), fill: COLORS[q.f], stroke: '#0006', 'stroke-width': 0.03, opacity: bright[q.i] ? 1 : 0.25 })) e.setAttribute(k, v);
      svg.append(e);
    }
    return svg;
  }
  // A short plain-English description, used as hover text on algs.
  function describe(token) {
    const m = /^([UDRLFBudrlfbMESxyz])(w?)([23]?)('?)$/.exec(token.replace(/[’‘]/g, "'"));
    if (!m) return '';
    const names = { U: 'up face', D: 'down face', R: 'right face', L: 'left face', F: 'front face', B: 'back face', M: 'middle slice (like L)', E: 'equator slice (like D)', S: 'standing slice (like F)', x: 'whole cube (like R)', y: 'whole cube (like U)', z: 'whole cube (like F)' };
    const wide = m[2] || /[udrlfb]/.test(m[1]), base = names[m[1].toUpperCase()] || names[m[1]];
    const how = m[3] === '2' ? 'half turn' : m[4] ? 'anticlockwise' : 'clockwise';
    const text = `${wide ? 'two layers: ' : ''}${base}, ${how}`;
    return text[0].toUpperCase() + text.slice(1);
  }
  function open() {
    const body = $('notbody');
    body.replaceChildren(...GROUPS.map(([title, text, moves]) => {
      const sec = el('section', null, 'notgroup'), grid = el('div', null, 'notgrid');
      sec.append(el('h3', title), el('p', text, 'note'));
      for (const [move, label] of moves) {
        const card = el('div', null, 'notcard'), rotation = /^[xyz]/.test(move);
        if (rotation) { // show where the cube started too, so the colours can be followed
          const pair = el('div', null, 'notpair');
          pair.append(picture('', 66), el('span', '→', 'notarrow'), picture(move, 66));
          card.classList.add('wide');
          card.append(pair);
        } else card.append(picture(move, 78));
        card.append( el('b', move), el('span', VIEW[move[0]] ? `${label}, ${VIEW[move[0]][1]}` : label));
        grid.append(card);
      }
      sec.append(grid);
      return sec;
    }), ...BIG.map(([title, text]) => { const sec = el('section', null, 'notgroup'); sec.append(el('h3', title), el('p', text, 'note')); return sec; }));
    $('notdlg').showModal();
    $('notdlg').scrollTop = 0; // focus lands on Close at the bottom; start at the top
  }
  return { open, describe };
})();
