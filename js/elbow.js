/*
 * Pissarra — fletxes en angle recte («de colze»)
 *
 * Calcula un camí només amb trams horitzontals i verticals entre dos punts que esquiva
 * uns rectangles (els elements de la pissarra, amb un marge). Fa servir una cerca A* sobre
 * una graella «escassa»: només les coordenades que importen (les dels extrems, les vores dels
 * obstacles i el punt mig), i penalitza els girs perquè el camí en tingui els mínims.
 */
(function () {
  'use strict';

  const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // dreta, avall, esquerra, amunt
  const EPS = 1e-6;

  /** Índex de la direcció d'un vector d'eix (o -1). */
  function dirIndex(v) {
    if (!v) return -1;
    if (Math.abs(v[0]) > Math.abs(v[1])) return v[0] > 0 ? 0 : 2;
    if (Math.abs(v[1]) > 0) return v[1] > 0 ? 1 : 3;
    return -1;
  }

  /* Cua de prioritat (monticle binari) */
  function Heap() { this.a = []; }
  Heap.prototype.push = function (pri, val) {
    const a = this.a;
    a.push([pri, val]);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p][0] <= a[i][0]) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  };
  Heap.prototype.pop = function () {
    const a = this.a;
    const top = a[0];
    const last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1, r = l + 1;
        let m = i;
        if (l < a.length && a[l][0] < a[m][0]) m = l;
        if (r < a.length && a[r][0] < a[m][0]) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top;
  };
  Heap.prototype.size = function () { return this.a.length; };

  const uniqSorted = (arr) => {
    const s = arr.slice().sort((x, y) => x - y);
    const out = [];
    for (const v of s) if (!out.length || Math.abs(v - out[out.length - 1]) > 0.01) out.push(v);
    return out;
  };
  const insideRect = (x, y, r) => x > r.x1 + EPS && x < r.x2 - EPS && y > r.y1 + EPS && y < r.y2 - EPS;
  /** El tram (horitzontal o vertical) passa per dins d'algun rectangle? */
  function segBlocked(x1, y1, x2, y2, rects) {
    const lx = Math.min(x1, x2), hx = Math.max(x1, x2), ly = Math.min(y1, y2), hy = Math.max(y1, y2);
    for (const r of rects) {
      if (ly === hy) {
        if (ly > r.y1 + EPS && ly < r.y2 - EPS && Math.max(lx, r.x1) < Math.min(hx, r.x2) - EPS) return true;
      } else if (lx > r.x1 + EPS && lx < r.x2 - EPS && Math.max(ly, r.y1) < Math.min(hy, r.y2) - EPS) return true;
    }
    return false;
  }

  /** Treu els punts repetits i els que són enmig d'un tram recte. */
  function simplify(pts) {
    const out = [];
    for (const p of pts) {
      const q = out[out.length - 1];
      if (q && Math.abs(q[0] - p[0]) < 0.01 && Math.abs(q[1] - p[1]) < 0.01) continue;
      out.push([p[0], p[1]]);
    }
    for (let i = out.length - 2; i >= 1; i--) {
      const a = out[i - 1], b = out[i], c = out[i + 1];
      const col = (Math.abs(a[0] - b[0]) < 0.01 && Math.abs(b[0] - c[0]) < 0.01) || (Math.abs(a[1] - b[1]) < 0.01 && Math.abs(b[1] - c[1]) < 0.01);
      if (col) out.splice(i, 1);
    }
    return out;
  }

  /** Camí senzill sense obstacles (en L o en Z), per si la cerca no en troba cap. */
  function fallback(a, b, da) {
    if (Math.abs(a[0] - b[0]) < 0.01 || Math.abs(a[1] - b[1]) < 0.01) return [a, b];
    if (da === 1 || da === 3) {
      const my = (a[1] + b[1]) / 2;
      return [a, [a[0], my], [b[0], my], b];
    }
    const mx = (a[0] + b[0]) / 2;
    return [a, [mx, a[1]], [mx, b[1]], b];
  }

  /**
   * Camí ortogonal de a fins a b.
   * o = { a, b, da: direcció preferida de sortida (índex o -1), db: direcció d'arribada (índex o -1),
   *       rects: [{x1, y1, x2, y2}] obstacles, bend: penalització per gir }
   */
  function route(o) {
    const a = o.a, b = o.b;
    const da = o.da == null ? -1 : o.da, db = o.db == null ? -1 : o.db;
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.5) return [a, b];
    const rects = (o.rects || []).filter((r) => !insideRect(a[0], a[1], r) && !insideRect(b[0], b[1], r));
    const bend = o.bend == null ? 40 : o.bend;
    // Coordinates útils: extrems, punt mig, vores dels obstacles i una mica més enllà de tot
    const pad = o.pad == null ? 30 : o.pad;
    const xsRaw = [a[0], b[0], (a[0] + b[0]) / 2, a[0] - pad, a[0] + pad, b[0] - pad, b[0] + pad];
    const ysRaw = [a[1], b[1], (a[1] + b[1]) / 2, a[1] - pad, a[1] + pad, b[1] - pad, b[1] + pad];
    let mx1 = Math.min(a[0], b[0]), my1 = Math.min(a[1], b[1]), mx2 = Math.max(a[0], b[0]), my2 = Math.max(a[1], b[1]);
    for (const r of rects) {
      xsRaw.push(r.x1, r.x2); ysRaw.push(r.y1, r.y2);
      mx1 = Math.min(mx1, r.x1); my1 = Math.min(my1, r.y1); mx2 = Math.max(mx2, r.x2); my2 = Math.max(my2, r.y2);
    }
    xsRaw.push(mx1 - pad, mx2 + pad);
    ysRaw.push(my1 - pad, my2 + pad);
    const xs = uniqSorted(xsRaw), ys = uniqSorted(ysRaw);
    const nx = xs.length, ny = ys.length;
    const find = (arr, v) => { let best = 0; for (let i = 1; i < arr.length; i++) if (Math.abs(arr[i] - v) < Math.abs(arr[best] - v)) best = i; return best; };
    const ai = find(xs, a[0]), aj = find(ys, a[1]), bi = find(xs, b[0]), bj = find(ys, b[1]);
    const blockedNode = new Uint8Array(nx * ny);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      for (const r of rects) if (insideRect(xs[i], ys[j], r)) { blockedNode[j * nx + i] = 1; break; }
    }
    const opp = (d) => (d + 2) % 4;
    const turnCost = (from, to) => (from < 0 || from === to ? 0 : from === opp(to) ? bend * 4 : bend);
    const N = nx * ny * 5; // 4 direccions + «cap» (l'inici)
    const g = new Float64Array(N).fill(Infinity);
    const prev = new Int32Array(N).fill(-1);
    const sKey = (i, j, d) => ((j * nx + i) * 5) + (d < 0 ? 4 : d);
    const h = (i, j) => Math.abs(xs[i] - xs[bi]) + Math.abs(ys[j] - ys[bj]);
    const heap = new Heap();
    const s0 = sKey(ai, aj, -1);
    g[s0] = 0;
    heap.push(h(ai, aj), s0);
    let goal = -1, goalCost = Infinity;
    const edgeCache = new Map();
    while (heap.size()) {
      const [f, k] = heap.pop();
      if (f >= goalCost) break;
      const cell = Math.floor(k / 5), dk = k % 5, d = dk === 4 ? -1 : dk;
      const i = cell % nx, j = Math.floor(cell / nx);
      const gc = g[k];
      if (f - h(i, j) > gc + 1e-9) continue;
      if (i === bi && j === bj) {
        const total = gc + (db >= 0 ? turnCost(d, db) : 0);
        if (total < goalCost) { goalCost = total; goal = k; }
        continue;
      }
      for (let nd = 0; nd < 4; nd++) {
        const ni = i + DIRS[nd][0], nj = j + DIRS[nd][1];
        if (ni < 0 || nj < 0 || ni >= nx || nj >= ny) continue;
        if (blockedNode[nj * nx + ni]) continue;
        const ek = Math.min(cell, nj * nx + ni) + ':' + Math.max(cell, nj * nx + ni);
        let blocked = edgeCache.get(ek);
        if (blocked === undefined) {
          blocked = segBlocked(xs[i], ys[j], xs[ni], ys[nj], rects);
          edgeCache.set(ek, blocked);
        }
        if (blocked) continue;
        const len = Math.abs(xs[ni] - xs[i]) + Math.abs(ys[nj] - ys[j]);
        const tc = d < 0 ? (da >= 0 ? turnCost(da, nd) : 0) : turnCost(d, nd);
        const ng = gc + len + tc;
        const nk = sKey(ni, nj, nd);
        if (ng < g[nk] - 1e-9) {
          g[nk] = ng;
          prev[nk] = k;
          heap.push(ng + h(ni, nj), nk);
        }
      }
    }
    if (goal < 0) return simplify(fallback(a, b, da));
    const path = [];
    for (let k = goal; k >= 0; k = prev[k]) {
      const cell = Math.floor(k / 5);
      path.push([xs[cell % nx], ys[Math.floor(cell / nx)]]);
    }
    path.reverse();
    path[0] = [a[0], a[1]];
    path[path.length - 1] = [b[0], b[1]];
    return simplify(path);
  }

  window.PissarraElbow = { route, simplify, dirIndex, DIRS };
})();
