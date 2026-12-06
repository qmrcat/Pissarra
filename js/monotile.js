/*
 * Pissarra — monotesel·les aperiòdiques («rajoles einstein»)
 *
 * Peces de la família Tile(a,b) de Smith, Myers, Kaplan i Goodman-Strauss (2023):
 *   - barret (hat)     = Tile(1, √3): un polikite de 8 estels; enrajola el pla només de manera
 *                        aperiòdica si es fan servir també còpies reflectides (≈ 1 de cada 7,85).
 *   - tortuga (turtle) = Tile(√3, 1): un polikite de 10 estels, amb la mateixa propietat.
 *   - espectre         = Tile(1, 1): enrajola el pla de manera aperiòdica sense reflexions.
 * Totes tenen els mateixos angles; només canvien les longituds de les arestes (a i b).
 *
 * Mosaics:
 *   - barrets: construcció per metapeces H, T, P i F (Kaplan, «hatviz»).
 *   - espectres: substitució dels nou grups Γ, Δ, Θ, Λ, Ξ, Π, Σ, Φ, Ψ (Kaplan).
 * Els fragments generats s'han comprovat: cap encavalcament i cap forat.
 */
(function () {
  'use strict';

  const hr3 = Math.sqrt(3) / 2;
  const r3 = Math.sqrt(3);
  const hexPt = (x, y) => [x + 0.5 * y, hr3 * y];

  /* ---------- Contorns ---------- */
  // Barret (13 vèrtexs; el costat de longitud 2 són dues arestes col·lineals)
  const HAT = [[0, 0], [-1, -1], [0, -2], [2, -2], [2, -1], [4, -2], [5, -1], [4, 0], [3, 0], [2, 2], [0, 3], [0, 2], [-1, 2]].map((p) => hexPt(p[0], p[1]));

  // Les 14 arestes del barret (direcció en graus i classe: 'a' = curta, 'b' = llarga)
  function hatEdges() {
    const P = HAT.slice(0, 3).concat([[(HAT[2][0] + HAT[3][0]) / 2, (HAT[2][1] + HAT[3][1]) / 2]], HAT.slice(3));
    return P.map((p, i) => {
      const q = P[(i + 1) % P.length];
      const dx = q[0] - p[0], dy = q[1] - p[1];
      return { dir: Math.atan2(dy, dx), cls: Math.hypot(dx, dy) < 1.5 ? 'a' : 'b' };
    });
  }
  /** Tile(a,b): mateixes direccions que el barret, arestes 'a' i 'b' de la longitud donada. */
  function tileAB(a, b) {
    const E = hatEdges();
    const out = [];
    let x = 0, y = 0;
    for (const e of E) {
      out.push([x, y]);
      const L = e.cls === 'a' ? a : b;
      x += L * Math.cos(e.dir);
      y += L * Math.sin(e.dir);
    }
    return dropCollinear(out);
  }
  function dropCollinear(P) {
    return P.filter((p, i) => {
      const a = P[(i + P.length - 1) % P.length], c = P[(i + 1) % P.length];
      return Math.abs((p[0] - a[0]) * (c[1] - p[1]) - (p[1] - a[1]) * (c[0] - p[0])) > 1e-9;
    });
  }

  // Espectre (Tile(1,1)) amb l'orientació i la numeració de vèrtexs del sistema de substitució:
  // 14 arestes de longitud 1 (les dues de 180° són col·lineals)
  const SPECTRE14 = (function () {
    const dirs = [0, -60, 30, 90, 0, 60, 150, 210, 120, 180, 180, 240, 330, 270];
    const out = [];
    let x = 0, y = 0;
    for (const d of dirs) {
      out.push([x, y]);
      x += Math.cos((d * Math.PI) / 180);
      y += Math.sin((d * Math.PI) / 180);
    }
    return out;
  })();

  const OUTLINES = {
    hat: HAT,
    turtle: tileAB(r3, 1),
    spectre: dropCollinear(SPECTRE14),
  };
  const KINDS = ['hat', 'turtle', 'spectre'];

  function bboxOf(P) {
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    for (const [x, y] of P) { x1 = Math.min(x1, x); y1 = Math.min(y1, y); x2 = Math.max(x2, x); y2 = Math.max(y2, y); }
    return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
  }
  const NORM = {};
  for (const k of KINDS) {
    const b = bboxOf(OUTLINES[k]);
    NORM[k] = { pts: OUTLINES[k].map(([x, y]) => [(x - b.x) / b.w, (y - b.y) / b.h]), box: b };
  }

  /* ---------- Àlgebra afí: [a, b, c, d, e, f] = [[a b c], [d e f]] ---------- */
  const ident = [1, 0, 0, 0, 1, 0];
  const mul = (A, B) => [
    A[0] * B[0] + A[1] * B[3], A[0] * B[1] + A[1] * B[4], A[0] * B[2] + A[1] * B[5] + A[2],
    A[3] * B[0] + A[4] * B[3], A[3] * B[1] + A[4] * B[4], A[3] * B[2] + A[4] * B[5] + A[5],
  ];
  const inv = (T) => {
    const det = T[0] * T[4] - T[1] * T[3];
    return [T[4] / det, -T[1] / det, (T[1] * T[5] - T[2] * T[4]) / det, -T[3] / det, T[0] / det, (T[2] * T[3] - T[0] * T[5]) / det];
  };
  const rot = (a) => [Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a), 0];
  const ttrans = (x, y) => [1, 0, x, 0, 1, y];
  const tp = (M, p) => [M[0] * p[0] + M[1] * p[1] + M[2], M[3] * p[0] + M[4] * p[1] + M[5]];
  const rotAbout = (p, a) => mul(ttrans(p[0], p[1]), mul(rot(a), ttrans(-p[0], -p[1])));
  const matchSeg = (p, q) => [q[0] - p[0], p[1] - q[1], p[0], q[1] - p[1], q[0] - p[0], p[1]];
  const matchTwo = (p1, q1, p2, q2) => mul(matchSeg(p2, q2), inv(matchSeg(p1, q1)));
  const padd = (p, q) => [p[0] + q[0], p[1] + q[1]];
  const psub = (p, q) => [p[0] - q[0], p[1] - q[1]];
  function intersect(p1, q1, p2, q2) {
    const d = (q2[1] - p2[1]) * (q1[0] - p1[0]) - (q2[0] - p2[0]) * (q1[1] - p1[1]);
    const u = ((q2[0] - p2[0]) * (p1[1] - p2[1]) - (q2[1] - p2[1]) * (p1[0] - p2[0])) / d;
    return [p1[0] + u * (q1[0] - p1[0]), p1[1] + u * (q1[1] - p1[1])];
  }

  /* ---------- Mosaic de barrets: metapeces H, T, P, F ---------- */
  function hatMetatiles(levels) {
    const leaf = (label) => ({ leaf: true, label, shape: HAT });
    const meta = (shape) => ({ shape, children: [] });
    const add = (m, T, g) => m.children.push({ T, g });
    const ev = (m, n, i) => tp(m.children[n].T, m.children[n].g.shape[i]);
    const recentre = (m) => {
      let cx = 0, cy = 0;
      for (const p of m.shape) { cx += p[0]; cy += p[1]; }
      cx /= m.shape.length; cy /= m.shape.length;
      m.shape = m.shape.map((p) => [p[0] - cx, p[1] - cy]);
      const M = ttrans(-cx, -cy);
      for (const ch of m.children) ch.T = mul(M, ch.T);
    };
    // Metapeces inicials
    const Ho = [[0, 0], [4, 0], [4.5, hr3], [2.5, 5 * hr3], [1.5, 5 * hr3], [-0.5, hr3]];
    const H = meta(Ho);
    add(H, matchTwo(HAT[5], HAT[7], Ho[5], Ho[0]), leaf('H'));
    add(H, matchTwo(HAT[9], HAT[11], Ho[1], Ho[2]), leaf('H'));
    add(H, matchTwo(HAT[5], HAT[7], Ho[3], Ho[4]), leaf('H'));
    add(H, mul(ttrans(2.5, hr3), mul([-0.5, -hr3, 0, hr3, -0.5, 0], [0.5, 0, 0, 0, -0.5, 0])), leaf('H1'));
    const T = meta([[0, 0], [3, 0], [1.5, 3 * hr3]]);
    add(T, [0.5, 0, 0.5, 0, 0.5, hr3], leaf('T'));
    const P = meta([[0, 0], [4, 0], [3, 2 * hr3], [-1, 2 * hr3]]);
    add(P, [0.5, 0, 1.5, 0, 0.5, hr3], leaf('P'));
    add(P, mul(ttrans(0, 2 * hr3), mul([0.5, hr3, 0, -hr3, 0.5, 0], [0.5, 0, 0, 0, 0.5, 0])), leaf('P'));
    const F = meta([[0, 0], [3, 0], [3.5, hr3], [3, 2 * hr3], [-1, 2 * hr3]]);
    add(F, [0.5, 0, 1.5, 0, 0.5, hr3], leaf('F'));
    add(F, mul(ttrans(0, 2 * hr3), mul([0.5, hr3, 0, -hr3, 0.5, 0], [0.5, 0, 0, 0, 0.5, 0])), leaf('F'));

    const RULES = [['H'], [0, 0, 'P', 2], [1, 0, 'H', 2], [2, 0, 'P', 2], [3, 0, 'H', 2], [4, 4, 'P', 2], [0, 4, 'F', 3], [2, 4, 'F', 3],
      [4, 1, 3, 2, 'F', 0], [8, 3, 'H', 0], [9, 2, 'P', 0], [10, 2, 'H', 0], [11, 4, 'P', 2], [12, 0, 'H', 2], [13, 0, 'F', 3],
      [14, 2, 'F', 1], [15, 3, 'H', 4], [8, 2, 'F', 1], [17, 3, 'H', 0], [18, 2, 'P', 0], [19, 2, 'H', 2], [20, 4, 'F', 3],
      [20, 0, 'P', 2], [22, 0, 'H', 2], [23, 4, 'F', 3], [23, 0, 'F', 3], [16, 0, 'P', 2], [9, 4, 0, 2, 'T', 2], [4, 0, 'F', 3]];
    function patch(sh) {
      const ret = meta([]);
      for (const r of RULES) {
        if (r.length === 1) { add(ret, ident, sh[r[0]]); continue; }
        let p, q, ns, ei;
        if (r.length === 4) {
          const ch = ret.children[r[0]], poly = ch.g.shape;
          p = tp(ch.T, poly[(r[1] + 1) % poly.length]);
          q = tp(ch.T, poly[r[1]]);
          ns = sh[r[2]]; ei = r[3];
        } else {
          const cP = ret.children[r[0]], cQ = ret.children[r[2]];
          p = tp(cQ.T, cQ.g.shape[r[3]]);
          q = tp(cP.T, cP.g.shape[r[1]]);
          ns = sh[r[4]]; ei = r[5];
        }
        const np = ns.shape;
        add(ret, matchTwo(np[ei], np[(ei + 1) % np.length], p, q), ns);
      }
      return ret;
    }
    function next(pt) {
      const bps1 = ev(pt, 8, 2), bps2 = ev(pt, 21, 2);
      const rbps = tp(rotAbout(bps1, (-2 * Math.PI) / 3), bps2);
      const p72 = ev(pt, 7, 2), p252 = ev(pt, 25, 2);
      const llc = intersect(bps1, rbps, ev(pt, 6, 2), p72);
      let w = psub(ev(pt, 6, 2), llc);
      const Hn = [llc, bps1];
      w = tp(rot(-Math.PI / 3), w); Hn.push(padd(Hn[1], w));
      Hn.push(ev(pt, 14, 2));
      w = tp(rot(-Math.PI / 3), w); Hn.push(psub(Hn[3], w));
      Hn.push(ev(pt, 6, 2));
      const nH = meta(Hn);
      for (const c of [0, 9, 16, 27, 26, 6, 1, 8, 10, 15]) add(nH, pt.children[c].T, pt.children[c].g);
      const nP = meta([p72, padd(p72, psub(bps1, llc)), bps1, llc]);
      for (const c of [7, 2, 3, 4, 28]) add(nP, pt.children[c].T, pt.children[c].g);
      const nF = meta([bps2, ev(pt, 24, 2), ev(pt, 25, 0), p252, padd(p252, psub(llc, bps1))]);
      for (const c of [21, 20, 22, 23, 24, 25]) add(nF, pt.children[c].T, pt.children[c].g);
      const AAA = Hn[2], BBB = padd(Hn[1], psub(Hn[4], Hn[5])), CCC = tp(rotAbout(BBB, -Math.PI / 3), AAA);
      const nT = meta([BBB, CCC, AAA]);
      add(nT, pt.children[11].T, pt.children[11].g);
      [nH, nP, nF, nT].forEach(recentre);
      return { H: nH, T: nT, P: nP, F: nF };
    }
    let sh = { H, T, P, F };
    for (let i = 0; i < levels; i++) sh = next(patch(sh));
    return sh;
  }

  /* ---------- Mosaic d'espectres: substitució ---------- */
  function spectreSupertiles(levels) {
    const SP = SPECTRE14;
    const quad = [SP[3], SP[5], SP[7], SP[11]];
    const leaf = (label) => ({ leaf: true, label });
    let tiles = {};
    for (const n of ['Delta', 'Theta', 'Lambda', 'Xi', 'Pi', 'Sigma', 'Phi', 'Psi']) tiles[n] = Object.assign(leaf(n), { quad });
    tiles.Gamma = { quad, children: [{ T: ident, g: leaf('Gamma1') }, { T: mul(ttrans(SP[8][0], SP[8][1]), rot(Math.PI / 6)), g: leaf('Gamma2') }] };
    const TR = [[60, 3, 1], [0, 2, 0], [60, 3, 1], [60, 3, 1], [0, 2, 0], [60, 3, 1], [-120, 3, 3]];
    const SUPER = {
      Gamma: ['Pi', 'Delta', null, 'Theta', 'Sigma', 'Xi', 'Phi', 'Gamma'],
      Delta: ['Xi', 'Delta', 'Xi', 'Phi', 'Sigma', 'Pi', 'Phi', 'Gamma'],
      Theta: ['Psi', 'Delta', 'Pi', 'Phi', 'Sigma', 'Pi', 'Phi', 'Gamma'],
      Lambda: ['Psi', 'Delta', 'Xi', 'Phi', 'Sigma', 'Pi', 'Phi', 'Gamma'],
      Xi: ['Psi', 'Delta', 'Pi', 'Phi', 'Sigma', 'Psi', 'Phi', 'Gamma'],
      Pi: ['Psi', 'Delta', 'Xi', 'Phi', 'Sigma', 'Psi', 'Phi', 'Gamma'],
      Sigma: ['Xi', 'Delta', 'Xi', 'Phi', 'Sigma', 'Pi', 'Lambda', 'Gamma'],
      Phi: ['Psi', 'Delta', 'Psi', 'Phi', 'Sigma', 'Pi', 'Phi', 'Gamma'],
      Psi: ['Psi', 'Delta', 'Psi', 'Phi', 'Sigma', 'Psi', 'Phi', 'Gamma'],
    };
    for (let l = 0; l < levels; l++) {
      const q = tiles.Delta.quad;
      const Rf = [-1, 0, 0, 0, 1, 0];
      const Ts = [ident];
      let total = 0, rm = ident, tq = q.slice();
      for (const [ang, from, to] of TR) {
        if (ang) { total += ang; rm = rot((total * Math.PI) / 180); tq = q.map((p) => tp(rm, p)); }
        const a = tq[to], b = tp(Ts[Ts.length - 1], q[from]);
        Ts.push(mul(ttrans(b[0] - a[0], b[1] - a[1]), rm));
      }
      const T2 = Ts.map((t) => mul(Rf, t));
      const sq = [tp(T2[6], q[2]), tp(T2[5], q[1]), tp(T2[3], q[2]), tp(T2[0], q[1])];
      const nt = {};
      for (const [lab, subs] of Object.entries(SUPER)) {
        nt[lab] = { quad: sq, children: subs.map((s, i) => (s ? { T: T2[i], g: tiles[s] } : null)).filter(Boolean) };
      }
      tiles = nt;
    }
    return tiles;
  }

  function collect(node, M, out) {
    if (node.leaf) { out.push({ M, label: node.label }); return; }
    for (const c of node.children) collect(c.g, mul(M, c.T), out);
  }

  /**
   * Fragment de mosaic aperiòdic amb unes `count` peces, les més properes al centre.
   * Retorna [{ M, label, mirrored }] en coordenades del contorn de la peça (OUTLINES[kind]).
   */
  function mosaic(kind, count) {
    let tilesOut = [];
    if (kind === 'spectre') {
      for (let L = 1; L <= 5; L++) {
        tilesOut = [];
        collect(spectreSupertiles(L).Delta, ident, tilesOut);
        if (tilesOut.length >= count * 1.6 || L === 5) break;
      }
    } else {
      for (let L = 1; L <= 4; L++) {
        tilesOut = [];
        collect(hatMetatiles(L).H, ident, tilesOut);
        if (tilesOut.length >= count * 1.6 || L === 4) break;
      }
    }
    const P = kind === 'spectre' ? SPECTRE14 : HAT;
    const c0 = P.reduce((s, p) => [s[0] + p[0] / P.length, s[1] + p[1] / P.length], [0, 0]);
    const pts = tilesOut.map((t) => tp(t.M, c0));
    let cx = 0, cy = 0;
    for (const p of pts) { cx += p[0]; cy += p[1]; }
    cx /= pts.length; cy /= pts.length;
    const order = pts.map((p, i) => [Math.hypot(p[0] - cx, p[1] - cy), i]).sort((a, b) => a[0] - b[0]);
    // Els espectres surten tots de la mateixa mà: es fa que coincideixin amb la peça sola
    const flip = kind === 'spectre' && tilesOut.length && (tilesOut[0].M[0] * tilesOut[0].M[4] - tilesOut[0].M[1] * tilesOut[0].M[3]) < 0;
    return order.slice(0, Math.min(count, order.length)).map(([, i]) => {
      const t = tilesOut[i];
      const M = flip ? mul([-1, 0, 2 * cx, 0, 1, 0], t.M) : t.M;
      return { M: [M[0], M[1], M[2] - cx, M[3], M[4], M[5] - cy], label: t.label, mirrored: M[0] * M[4] - M[1] * M[3] < 0 };
    });
  }

  /**
   * Converteix una peça col·locada (matriu M sobre el contorn de la peça) a la caixa d'un element:
   * { cx, cy, w, h, angle, mirror } en unitats del contorn.
   */
  function placement(kind, M) {
    const b = NORM[kind].box;
    const c = tp(M, [b.x + b.w / 2, b.y + b.h / 2]);
    const det = M[0] * M[4] - M[1] * M[3];
    const s = Math.sqrt(Math.abs(det));
    const mirror = det < 0;
    // L = s·R(θ)·Fx  (Fx = reflexió horitzontal)  →  L·Fx = s·R(θ)
    const a = mirror ? -M[0] : M[0], cc = mirror ? -M[3] : M[3];
    return { cx: c[0], cy: c[1], w: b.w * s, h: b.h * s, angle: Math.atan2(cc, a), mirror };
  }

  /** Camí SVG del contorn dins d'una caixa de 24×24 (per a icones). */
  function iconPath(kind, pad) {
    const p = pad == null ? 3 : pad;
    const n = NORM[kind];
    const s = (24 - 2 * p) / Math.max(n.box.w, n.box.h);
    const ox = (24 - n.box.w * s) / 2, oy = (24 - n.box.h * s) / 2;
    return 'M' + n.pts.map(([u, v]) => (ox + u * n.box.w * s).toFixed(1) + ' ' + (oy + v * n.box.h * s).toFixed(1)).join('L') + 'Z';
  }

  window.PissarraMonotile = {
    KINDS,
    NAMES: { hat: 'Barret', turtle: 'Tortuga', spectre: 'Espectre' },
    /** Contorn normalitzat (0–1) dins de la caixa de la peça. */
    norm: (kind) => NORM[kind].pts,
    /** Relació alçada / amplada natural. */
    aspect: (kind) => NORM[kind].box.h / NORM[kind].box.w,
    outline: (kind) => OUTLINES[kind],
    box: (kind) => NORM[kind].box,
    mosaic,
    placement,
    iconPath,
    isKind: (k) => KINDS.includes(k),
  };
})();
