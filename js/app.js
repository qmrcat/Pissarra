/*!
 * Pissarra — app.js
 * Lògica de l'aplicació: eines, selecció, transformacions, text, historial,
 * desament automàtic, porta-retalls, importació i exportació.
 */
(function () {
  'use strict';

  const R = window.PissarraRender;
  const SK = window.PissarraSketch;

  /* =========================================================
   * Utilitats i constants
   * ========================================================= */
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

  /* --- Versió de l'aplicació (js/version.js) --- */
  const VERSION = (window.PissarraVersion && window.PissarraVersion.version) || '0.0.0';
  /** Compara dues versions «a.b.c»: negatiu si a < b, 0 si són iguals, positiu si a > b. */
  function cmpVersion(a, b) {
    const pa = String(a || '0').split('.').map((n) => parseInt(n, 10) || 0);
    const pb = String(b || '0').split('.').map((n) => parseInt(n, 10) || 0);
    for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
    return 0;
  }
  /**
   * Avís si el que s'obre o s'enganxa ve d'una versió més nova: pot tenir coses que aquesta
   * versió encara no coneix. Retorna el text de l'avís (o '' si no cal).
   */
  function newerVersionNote(v, dropped) {
    if (!v || cmpVersion(v, VERSION) <= 0) return '';
    return 'Es va fer amb la versió ' + v + ' de Pissarra i aquí tens la ' + VERSION + ': actualitza-la' +
      (dropped ? ' (' + dropped + (dropped === 1 ? ' element no s\'ha pogut carregar)' : ' elements no s\'han pogut carregar)') : ', potser hi ha coses que no es veuen bé') + '.';
  }
  const randSeed = () => Math.floor(Math.random() * 2147483647);
  const round2 = (v) => Math.round(v * 100) / 100;
  const TAU = Math.PI * 2;
  let lockHoverId = null; // element bloquejat sota el punter (es mostra el cadenat)
  let ctxLockedIds = []; // element bloquejat on s'ha obert el menú contextual
  let lockTipShown = false;
  let rotSess = null; // gir en curs amb el control lliscant del panell «Gir»
  let cropSess = null; // retall d'una imatge en curs
  /** Gira el punt (x, y) un angle a (radians) al voltant de (cx, cy). */
  const rotPt = (x, y, cx, cy, a) => {
    const c = Math.cos(a), s = Math.sin(a), dx = x - cx, dy = y - cy;
    return [cx + dx * c - dy * s, cy + dx * s + dy * c];
  };
  /** Angle normalitzat a [0, 2π), amb els valors gairebé nuls arrodonits a 0. */
  function normAngle(a) {
    a = ((a % TAU) + TAU) % TAU;
    return a < 1e-6 || TAU - a < 1e-6 ? 0 : a;
  }

  const STORAGE_KEY = 'pissarra:v1';
  const GRID = 20;
  const MIN_ZOOM = 0.1;
  const MAX_ZOOM = 30;
  const LH = R.LH;
  const TYPES = ['rectangle', 'ellipse', 'diamond', 'polygon', 'line', 'arrow', 'freedraw', 'text', 'note', 'image', 'frame', 'path'];
  /** Formes tancades (amb contorn i fons); «path» és el resultat de fusionar-ne. */
  const SHAPES = new Set(['rectangle', 'ellipse', 'diamond', 'polygon', 'path']);
  /** Elements amb fons (el pot de pintura i el comptagotes hi poden actuar). */
  const FILLED = new Set(['rectangle', 'ellipse', 'diamond', 'polygon', 'note', 'freedraw', 'path']);
  const LINEAR = new Set(['line', 'arrow']);
  const CREATE_TOOLS = new Set(['rectangle', 'ellipse', 'diamond', 'polygon', 'monotile', 'line', 'arrow', 'freedraw', 'text', 'note', 'frame']);
  const MT = window.PissarraMonotile;
  // Elements que poden tenir una imatge de fons (retallada amb la seva forma)
  const FILL_IMG = new Set(['rectangle', 'ellipse', 'diamond', 'polygon', 'path', 'freedraw']);
  const FILL_FITS = ['cover', 'contain', 'stretch', 'tile'];
  const isTile = (el) => !!(el && el.type === 'polygon' && el.tile);
  const NOTE_SIZE = 200; // mida d'un pòsit nou creat amb un clic
  const NOTE_MIN = 40;
  const TILE_W = 160; // amplada d'una monotesel·la creada amb un clic

  /** A quins tipus d'element s'aplica cada propietat. */
  const PROP_TYPES = {
    sides: ['polygon'],
    tile: ['polygon'],
    stroke: ['rectangle', 'ellipse', 'diamond', 'polygon', 'path', 'line', 'arrow', 'freedraw', 'text', 'note'],
    fill: ['rectangle', 'ellipse', 'diamond', 'polygon', 'path', 'note', 'freedraw'],
    fillStyle: ['rectangle', 'ellipse', 'diamond', 'polygon', 'path', 'freedraw'],
    strokeWidth: ['rectangle', 'ellipse', 'diamond', 'polygon', 'path', 'line', 'arrow', 'freedraw'],
    strokeStyle: ['rectangle', 'ellipse', 'diamond', 'polygon', 'path', 'line', 'arrow'],
    roughness: ['rectangle', 'ellipse', 'diamond', 'polygon', 'path', 'line', 'arrow'],
    arrowType: ['line', 'arrow'],
    sideStrokes: ['rectangle', 'diamond', 'polygon'],
    roundness: ['rectangle'],
    arrowheads: ['line', 'arrow'],
    fontSize: ['text', 'note'],
    fontFamily: ['text', 'note'],
    textAlign: ['text', 'note'],
    shadow: TYPES.filter((t) => t !== 'frame'), // els marcs no tenen estil
    opacity: TYPES.filter((t) => t !== 'frame'),
  };
  const appliesTo = (key, type) => (PROP_TYPES[key] || []).includes(type);

  const BUCKET_CURSOR = 'url("data:image/svg+xml,' + encodeURIComponent("<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\"><g fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M11 3l9 9-6.3 6.3a2 2 0 0 1-2.8 0L6 13.4a2 2 0 0 1 0-2.8z M6 11.5h13.5 M3.3 14.5s-1.8 2.4-1.8 3.6a1.8 1.8 0 0 0 3.6 0c0-1.2-1.8-3.6-1.8-3.6z\" stroke=\"white\" stroke-width=\"3.6\"/><path d=\"M11 3l9 9-6.3 6.3a2 2 0 0 1-2.8 0L6 13.4a2 2 0 0 1 0-2.8z M6 11.5h13.5 M3.3 14.5s-1.8 2.4-1.8 3.6a1.8 1.8 0 0 0 3.6 0c0-1.2-1.8-3.6-1.8-3.6z\" stroke=\"black\" stroke-width=\"1.5\"/></g></svg>") + '") 3 21, crosshair';
  const EYEDROP_CURSOR = 'url("data:image/svg+xml,' + encodeURIComponent("<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\"><g fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M14.5 6.5l3 3M12.5 8.5l-8 8V19.5h3l8-8M15.5 5.5l1.6-1.6a2.1 2.1 0 0 1 3 3l-1.6 1.6z\" stroke=\"white\" stroke-width=\"3.6\"/><path d=\"M14.5 6.5l3 3M12.5 8.5l-8 8V19.5h3l8-8\" stroke=\"black\" stroke-width=\"1.5\"/><path d=\"M15.5 5.5l1.6-1.6a2.1 2.1 0 0 1 3 3l-1.6 1.6z\" fill=\"black\" stroke=\"black\" stroke-width=\"1.2\"/></g></svg>") + '") 4 20, crosshair';
  const RESIZE_CURSORS = ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'];
  const HANDLE_DIR = { e: 0, se: 45, s: 90, sw: 135, w: 180, nw: 225, n: 270, ne: 315 };
  const ROTATE_CURSOR =
    'url("data:image/svg+xml,' +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><g fill="none" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M18.5 12a6.5 6.5 0 1 1-1.9-4.6M17 3.8v4h-4" stroke="white" stroke-width="4"/>' +
      '<path d="M18.5 12a6.5 6.5 0 1 1-1.9-4.6M17 3.8v4h-4" stroke="black" stroke-width="1.6"/></g></svg>'
    ) +
    '") 12 12, grab';
  const ERASER_CURSOR =
    'url("data:image/svg+xml,' +
    encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><circle cx="10" cy="10" r="7" fill="white" fill-opacity="0.6" stroke="black" stroke-width="1.5"/></svg>') +
    '") 10 10, crosshair';

  /* =========================================================
   * Estat
   * ========================================================= */
  const S = {
    elements: [],
    selected: new Set(),
    tool: 'selection',
    editingGroup: null, // grup dins del qual s'està editant (doble clic sobre un grup)
    locked: false,
    theme: 'dark',
    grid: false,
    nudge: 1, // píxels que es mou la selecció amb les fletxes
    background: null, // color de fons de la pissarra (null: el del tema)
    fileName: null, // nom (sense extensió) amb què s'ha desat o obert el dibuix
    toolbarPos: null, // posició de la barra d'eines: 'top', 'bottom' o null (segons la pantalla)
    minimap: null, // minimapa visible: true, false o null (segons la pantalla)
    zen: false, // mode zen: només la barra d'eines i el menú
    recentColors: [], // últims colors triats amb el selector
    bgImage: null, // imatge de fons de la pissarra: { fileId, mode, opacity, w, h }
    view: { x: 0, y: 0, zoom: 1 },
    style: {
      stroke: '#1e1e1e', fill: 'transparent', fillStyle: 'hachure', strokeWidth: 2,
      strokeStyle: 'solid', roughness: 1, opacity: 100, roundness: 'round',
      arrowheads: 'end', arrowType: 'straight', fontSize: 20, fontFamily: 'hand', textAlign: 'left',
      lastStroke: '#1e1e1e',
      lockRatio: false, // «Mida»: mantenir les proporcions en escriure l'amplada o l'alçada
      shadow: 0, // ombra dels elements nous: 0 cap, 1 suau, 2 marcada
      sides: 5, // cares dels polígons nous (per defecte, un pentàgon)
      tile: 'hat', // monotesel·la aperiòdica de l'eina «Einstein»: hat, turtle o spectre
      noteFill: '#ffec99', // color dels pòsits nous
      noteShadow: 1, // els pòsits tenen ombra per defecte
      bucketTarget: 'fill', // el pot de pintura pinta el fons ('fill') o el traç ('stroke')
    },
  };
  /** Imatges inserides: id → dataURL (separades dels elements per alleugerir l'historial). */
  const files = Object.create(null);

  const app = $('#app');
  const canvas = $('#canvas');
  const ctx = canvas.getContext('2d');
  const ta = $('#text-editor');
  const toolbar = $('#toolbar');
  const propsEl = $('#props');
  const menu = $('#menu');
  const menuBtn = $('#menu-btn');
  let W = 0, H = 0, DPR = 1;

  const bump = (el) => { el.version = (el.version || 0) + 1; };
  /** Gruix del traç: de 0,5 a 100 px, en passos de 0,1. */
  // Propietats amb un camp numèric al panell, a més dels botons: [clau, camp, límits]
  const NUM_PROPS = [['strokeWidth', '#sw-input', (v) => clampSW(v)], ['roughness', '#rough-input', (v) => clampRough(v)]];
  /** Traç a mà: de 0 (net) a 10, en passos de 0,1. */
  const clampRough = (v) => { const n = +v; return Number.isFinite(n) ? Math.round(clamp(n, 0, 10) * 10) / 10 : 1; };
  const clampSW = (v) => { const n = +v; return Number.isFinite(n) && n > 0 ? Math.round(clamp(n, 0.5, 100) * 10) / 10 : 2; };
  const byId = (id) => S.elements.find((e) => e.id === id);
  const selectedEls = () => S.elements.filter((e) => S.selected.has(e.id));
  const stripPrivate = (k, v) => (k.charAt(0) === '_' ? undefined : v);
  const cloneEl = (el) => JSON.parse(JSON.stringify(el, stripPrivate));
  const serialize = (els) => JSON.parse(JSON.stringify(els, stripPrivate));
  const alignFactor = (a) => (a === 'center' ? 0.5 : a === 'right' ? 1 : 0);

  function newElement(type, x, y, extra) {
    const st = S.style;
    const el = {
      id: uid(), type, x, y, w: 0, h: 0, seed: randSeed(), version: 1,
      // El traç transparent només s'aplica a les formes; la resta faria servir l'últim color visible
      stroke: st.stroke === 'transparent' && !SHAPES.has(type) ? st.lastStroke || '#1e1e1e' : st.stroke, fill: st.fill, fillStyle: st.fillStyle, strokeWidth: st.strokeWidth,
      strokeStyle: st.strokeStyle, roughness: st.roughness, opacity: st.opacity, roundness: st.roundness,
      groupIds: currentGroupPath(),
    };
    if (type === 'text') Object.assign(el, { text: '', fontSize: st.fontSize, fontFamily: st.fontFamily, textAlign: st.textAlign });
    if (type === 'polygon') el.sides = R.clampSides(st.sides);
    if (type === 'frame') {
      Object.assign(el, { name: 'Diapositiva ' + (S.elements.filter((e) => e.type === 'frame').length + 1), fill: 'transparent', stroke: '#868e96' });
      delete el.shadow;
      return Object.assign(el, extra || {});
    }
    if (type === 'note') {
      Object.assign(el, {
        text: '', fontSize: st.fontSize, fontFamily: st.fontFamily, textAlign: st.textAlign,
        fill: st.noteFill && st.noteFill !== 'transparent' ? st.noteFill : R.NOTE_FILL, fillStyle: 'solid',
      });
      if (st.noteShadow) el.shadow = st.noteShadow;
    } else if (st.shadow) el.shadow = st.shadow;
    return Object.assign(el, extra || {});
  }

  /** Fa créixer el pòsit (cap avall) si el text no hi cap. Retorna si ha canviat. */
  function fitNote(el) {
    if (el.type !== 'note') return false;
    const need = Math.max(NOTE_MIN, R.noteMinHeight(el));
    if (el.h >= need - 0.5) return false;
    el.h = need;
    bump(el);
    return true;
  }

  function measureTextEl(el) {
    const m = R.measureText(el.text || '', el.fontSize, el.fontFamily);
    el.w = m.w;
    el.h = m.h;
  }

  function isValidElement(el) {
    if (!el || typeof el !== 'object' || !TYPES.includes(el.type)) return false;
    if (!isFinite(el.x) || !isFinite(el.y)) return false;
    if ((LINEAR.has(el.type) || el.type === 'freedraw') && !(Array.isArray(el.points) && el.points.length)) return false;
    if (el.type === 'path' && !(Array.isArray(el.polys) && el.polys.length)) return false;
    return true;
  }

  /** Les línies i el llapis no guarden angle: el gir s'aplica directament als punts. */
  function bakeAngle(el) {
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    for (const p of el.points) {
      x1 = Math.min(x1, p[0]); y1 = Math.min(y1, p[1]);
      x2 = Math.max(x2, p[0]); y2 = Math.max(y2, p[1]);
    }
    const cx = el.x + (x1 + x2) / 2, cy = el.y + (y1 + y2) / 2;
    const wp = el.points.map((p) => rotPt(el.x + p[0], el.y + p[1], cx, cy, el.angle));
    el.angle = 0;
    el.x = wp[0][0];
    el.y = wp[0][1];
    el.points = wp.map((q) => [round2(q[0] - el.x), round2(q[1] - el.y)]);
  }

  /** Completa els camps que faltin (fitxers antics o importats). */
  function normalizeElement(el) {
    const out = Object.assign({
      id: uid(), seed: randSeed(), version: 1, w: 0, h: 0,
      stroke: '#1e1e1e', fill: 'transparent', fillStyle: 'hachure', strokeWidth: 2,
      strokeStyle: 'solid', roughness: 1, opacity: 100, roundness: 'sharp',
    }, el);
    delete out._c;
    delete out._editing;
    out.x = +out.x; out.y = +out.y; out.w = +out.w || 0; out.h = +out.h || 0;
    if (out.type === 'text' || out.type === 'note') {
      out.text = String(out.text == null ? '' : out.text);
      out.fontSize = clamp(+out.fontSize || 20, 4, 1000);
      if (!R.FONTS[out.fontFamily]) out.fontFamily = 'hand';
      if (!['left', 'center', 'right'].includes(out.textAlign)) out.textAlign = 'left';
      if (out.type === 'text') measureTextEl(out);
    }
    if (out.type === 'note') {
      out.w = Math.max(NOTE_MIN, out.w || NOTE_SIZE);
      out.h = Math.max(NOTE_MIN, out.h || NOTE_SIZE);
      if (!el.fill || out.fill === 'transparent') out.fill = R.NOTE_FILL;
      out.fillStyle = 'solid';
    }
    if (out.type === 'polygon') out.sides = R.clampSides(out.sides);
    else delete out.sides;
    if (out.type === 'polygon' && MT.isKind(out.tile)) {
      if (out.tfx) out.tfx = true; else delete out.tfx;
      if (out.tfy) out.tfy = true; else delete out.tfy;
    } else { delete out.tile; delete out.tfx; delete out.tfy; }
    if (out.sideStrokes != null) {
      const sl = ['rectangle', 'diamond', 'polygon'].includes(out.type) && Array.isArray(out.sideStrokes)
        ? fitSideList(out.sideStrokes, out.type === 'polygon' ? (out.tile ? MT.norm(out.tile).length : out.sides) : 4) : null;
      if (sl) out.sideStrokes = sl; else delete out.sideStrokes;
    }
    if (out.type === 'frame') {
      out.name = String(out.name == null ? 'Marc' : out.name).slice(0, 80) || 'Marc';
      out.angle = 0;
      out.w = Math.max(20, Math.abs(out.w || FRAME_W));
      out.h = Math.max(20, Math.abs(out.h || FRAME_H));
      out.shadow = 0;
    }
    out.shadow = [1, 2].includes(+out.shadow) ? +out.shadow : 0;
    if (!out.shadow) delete out.shadow;
    if (LINEAR.has(out.type) || out.type === 'freedraw') {
      out.points = out.points.filter((p) => Array.isArray(p) && isFinite(p[0]) && isFinite(p[1])).map((p) => [+p[0], +p[1]]);
      if (LINEAR.has(out.type) && out.points.length < 2) out.points.push([out.points[0][0] + 1, out.points[0][1]]);
    }
    out.angle = normAngle(+out.angle || 0);
    out.groupIds = Array.isArray(out.groupIds) ? out.groupIds.filter((g) => typeof g === 'string' && g) : [];
    if ((LINEAR.has(out.type) || out.type === 'freedraw') && out.angle) bakeAngle(out);
    if (out.type === 'image') {
      out.flipX = !!out.flipX; out.flipY = !!out.flipY; out.themed = !!out.themed; if (!out.themed) delete out.themed;
      // Retall: fraccions de la imatge original
      const c = out.crop;
      if (c && [c.x, c.y, c.w, c.h].every(Number.isFinite) && c.w > 0 && c.h > 0) {
        const x = clamp(c.x, 0, 1), y = clamp(c.y, 0, 1);
        out.crop = { x, y, w: clamp(c.w, 0.0005, 1 - x), h: clamp(c.h, 0.0005, 1 - y) };
        if (out.crop.x < 1e-6 && out.crop.y < 1e-6 && out.crop.w > 1 - 1e-6 && out.crop.h > 1 - 1e-6) delete out.crop;
      } else delete out.crop;
    } else { delete out.flipX; delete out.flipY; delete out.themed; delete out.crop; }
    if (out.type === 'path') {
      // Polígons amb forats, en coordenades 0–1 de la caixa de l'element
      const okPt = (p) => Array.isArray(p) && isFinite(p[0]) && isFinite(p[1]);
      out.polys = out.polys
        .filter(Array.isArray)
        .map((poly) => poly.filter((r) => Array.isArray(r)).map((r) => r.filter(okPt).map((p) => [+p[0], +p[1]])).filter((r) => r.length >= 3))
        .filter((poly) => poly.length);
      if (!out.polys.length) out.polys = [[[[0, 0], [1, 0], [1, 1], [0, 1]]]];
      out.w = Math.max(1, Math.abs(out.w || 1));
      out.h = Math.max(1, Math.abs(out.h || 1));
    } else delete out.polys;
    if (out.stroke === 'transparent' && !SHAPES.has(out.type)) out.stroke = '#1e1e1e';
    for (const k of ['startBinding', 'endBinding']) {
      const b = out[k];
      if (LINEAR.has(out.type) && b && typeof b.id === 'string' && isFinite(b.fx) && isFinite(b.fy)) {
        out[k] = { id: b.id, fx: clamp(+b.fx, 0, 1), fy: clamp(+b.fy, 0, 1) };
      } else delete out[k];
    }
    if (LINEAR.has(out.type) && !out.arrowheads) out.arrowheads = out.type === 'arrow' ? 'end' : 'none';
    if (LINEAR.has(out.type)) out.arrowType = out.arrowType === 'elbow' ? 'elbow' : 'straight';
    else delete out.arrowType;
    if (out.link != null) {
      const u = sanitizeUrl(out.link);
      if (u) out.link = u; else delete out.link;
    }
    if (out.locked) out.locked = true; else delete out.locked;
    if (out.strokeWidth != null) out.strokeWidth = clampSW(out.strokeWidth);
    if (out.roughness != null) out.roughness = clampRough(out.roughness);
    const fi = out.fillImage;
    if (FILL_IMG.has(out.type) && fi && typeof fi === 'object' && typeof fi.fileId === 'string' && fi.fileId) {
      out.fillImage = {
        fileId: fi.fileId,
        fit: FILL_FITS.includes(fi.fit) ? fi.fit : 'cover',
        scale: clamp(Math.round(+fi.scale) || 100, 10, 400),
      };
    } else delete out.fillImage;
    return out;
  }

  /* =========================================================
   * Emmagatzematge local (desament automàtic)
   * ========================================================= */
  const storage = {
    get() { try { return localStorage.getItem(STORAGE_KEY); } catch (e) { return null; } },
    set(v) { try { localStorage.setItem(STORAGE_KEY, v); return true; } catch (e) { return false; } },
  };

  function usedFiles(els) {
    const out = {};
    for (const el of els) {
      if (el.type === 'image' && files[el.fileId]) out[el.fileId] = files[el.fileId];
      if (el.fillImage && files[el.fillImage.fileId]) out[el.fillImage.fileId] = files[el.fillImage.fileId];
    }
    return out;
  }

  /* --- Imatges a IndexedDB ---
   * El localStorage només té uns 5 MB per pàgina i les imatges (també les de fons dels elements)
   * l'omplen de seguida. Per això les imatges es desen a IndexedDB, que té molt més espai, i al
   * localStorage només hi va el dibuix. Si IndexedDB no està disponible, es fa com abans. */
  const fileDB = (() => {
    let dbp = null;
    const open = () => {
      if (!dbp) {
        dbp = new Promise((resolve, reject) => {
          try {
            const req = indexedDB.open('pissarra', 1);
            req.onupgradeneeded = () => req.result.createObjectStore('files');
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
            req.onblocked = () => reject(new Error('blocked'));
          } catch (e) { reject(e); }
        });
      }
      return dbp;
    };
    const tx = (mode, fn) => open().then((db) => new Promise((resolve, reject) => {
      const t = db.transaction('files', mode);
      const st = t.objectStore('files');
      let out;
      Promise.resolve(fn(st, (v) => { out = v; })).catch(reject);
      t.oncomplete = () => resolve(out);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error || new Error('abort'));
    }));
    return {
      getAll: () => tx('readonly', (st, done) => {
        const out = {};
        const req = st.openCursor();
        req.onsuccess = () => {
          const c = req.result;
          if (c) { out[c.key] = c.value; c.continue(); } else done(out);
        };
      }),
      keys: () => tx('readonly', (st, done) => { const r = st.getAllKeys(); r.onsuccess = () => done(r.result.map(String)); }),
      putMany: (entries) => tx('readwrite', (st) => { for (const [k, v] of entries) st.put(v, k); }),
      delMany: (keys) => tx('readwrite', (st) => { for (const k of keys) st.delete(k); }),
    };
  })();
  let idbOk = typeof indexedDB !== 'undefined';
  let idbReady = false; // ja s'han llegit les imatges desades (abans no se'n pot esborrar cap)
  const idbSaved = new Set(); // imatges que ja són a IndexedDB
  let idbBusy = false, idbAgain = false;
  /** Identificadors de totes les imatges que fa servir la pissarra (encara que no s'hagin carregat). */
  function referencedFileIds() {
    const ids = new Set();
    for (const el of S.elements) {
      if (el.type === 'image' && el.fileId) ids.add(el.fileId);
      if (el.fillImage) ids.add(el.fillImage.fileId);
    }
    if (S.bgImage) ids.add(S.bgImage.fileId);
    return ids;
  }
  async function persistFiles() {
    if (!idbOk) return;
    if (idbBusy) { idbAgain = true; return; }
    idbBusy = true;
    try {
      do {
        idbAgain = false;
        const refs = referencedFileIds();
        const add = [];
        for (const id of refs) if (files[id] && !idbSaved.has(id)) add.push([id, files[id]]);
        if (add.length) {
          await fileDB.putMany(add);
          for (const [id] of add) idbSaved.add(id);
        }
        if (idbReady) {
          const del = [...idbSaved].filter((id) => !refs.has(id));
          if (del.length) {
            await fileDB.delMany(del);
            for (const id of del) idbSaved.delete(id);
          }
        }
      } while (idbAgain);
    } catch (err) {
      // Sense IndexedDB (o ple): es torna a desar com abans, dins del localStorage
      idbOk = false;
      console.warn('Pissarra: no es poden desar les imatges a IndexedDB', err);
      saveNow();
    } finally {
      idbBusy = false;
    }
  }
  /** Llegeix les imatges desades a IndexedDB i torna a dibuixar quan hi són. */
  function loadFilesFromDB(legacy) {
    if (!idbOk) { idbReady = true; return; }
    fileDB.getAll().then((stored) => {
      for (const k in stored) {
        idbSaved.add(k);
        if (!files[k] && typeof stored[k] === 'string') files[k] = stored[k];
      }
      idbReady = true;
      // Les imatges que encara eren al localStorage (versions anteriors) passen a IndexedDB
      if (legacy) saveSoon();
      else persistFiles();
      updateBgImageUI();
      fimgThumbId = null;
      updateProps();
      requestRender();
    }).catch((err) => {
      idbOk = false;
      idbReady = true;
      console.warn('Pissarra: IndexedDB no disponible', err);
    });
  }

  let saveTimer = 0;
  let warnedQuota = false;
  function saveSoon() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 350);
  }
  function saveNow() {
    const data = {
      v: 1,
      elements: serialize(S.elements),
      files: idbOk ? {} : sceneFiles(),
      filesInDB: idbOk || undefined,
      app: { theme: S.theme, grid: S.grid, view: S.view, style: S.style, locked: S.locked, nudge: S.nudge, background: S.background, recentColors: S.recentColors, bgImage: S.bgImage, fileName: S.fileName, toolbarPos: S.toolbarPos, minimap: S.minimap, zen: S.zen },
    };
    if (idbOk) persistFiles();
    if (storage.set(JSON.stringify(data))) return;
    // Si no hi cap (imatges grans), es desa almenys el dibuix sense imatges
    data.files = {};
    storage.set(JSON.stringify(data));
    if (!warnedQuota) {
      warnedQuota = true;
      toast('No hi ha prou espai al navegador per desar les imatges. Desa el dibuix a un fitxer per no perdre-les.', 5000);
    }
  }

  let loadedLegacyFiles = false;
  function loadSaved() {
    const raw = storage.get();
    if (!raw) return;
    try {
      const d = JSON.parse(raw);
      if (Array.isArray(d.elements)) S.elements = d.elements.filter(isValidElement);
      const legacy = sanitizeFiles(d.files);
      Object.assign(files, legacy);
      loadedLegacyFiles = Object.keys(legacy).length > 0;
      const a = d.app || {};
      if (a.theme === 'light' || a.theme === 'dark') S.theme = a.theme;
      S.grid = !!a.grid;
      S.locked = !!a.locked;
      S.background = validBg(a.background);
      S.bgImage = validBgImage(a.bgImage);
      if (Array.isArray(a.recentColors)) S.recentColors = a.recentColors.map(validBg).filter(Boolean).slice(0, 11);
      if (isFinite(a.nudge) && +a.nudge > 0) S.nudge = clamp(Math.round(+a.nudge), 1, 500);
      if (a.view && isFinite(a.view.x) && isFinite(a.view.y) && isFinite(a.view.zoom)) {
        S.view = { x: +a.view.x, y: +a.view.y, zoom: clamp(+a.view.zoom, MIN_ZOOM, MAX_ZOOM) };
      }
      if (a.style) for (const k in S.style) if (a.style[k] !== undefined) S.style[k] = a.style[k];
      if (!MT.isKind(S.style.tile)) S.style.tile = 'hat';
      if (S.style.arrowType !== 'elbow') S.style.arrowType = 'straight';
      if (typeof a.fileName === 'string') S.fileName = cleanFileName(a.fileName) || null;
      if (a.toolbarPos === 'top' || a.toolbarPos === 'bottom') S.toolbarPos = a.toolbarPos;
      if (typeof a.minimap === 'boolean') S.minimap = a.minimap;
      S.zen = a.zen === true;
    } catch (e) {
      console.warn('Pissarra: no s\'ha pogut llegir el dibuix desat', e);
    }
  }

  /* =========================================================
   * Fletxes i línies enganxades als elements
   * Cada extrem pot tenir una unió { id, fx, fy }: l'element i un punt de
   * focus relatiu a la seva caixa (de 0 a 1). L'extrem es col·loca on la
   * recta que va del punt veí cap al focus talla la vora de l'element,
   * de manera que en moure, girar o redimensionar l'element, el segueix.
   * ========================================================= */
  const BINDABLE = new Set(['rectangle', 'ellipse', 'diamond', 'polygon', 'path', 'text', 'note', 'image']);
  const BIND_GAP = 5; // separació entre la punta i la vora
  let bindHintId = null;
  const noBind = (e) => !!(e && (e.ctrlKey || e.metaKey)); // Ctrl/Cmd: no enganxa

  function elementMap() {
    const m = new Map();
    for (const e of S.elements) m.set(e.id, e);
    return m;
  }
  /** Món → coordenades locals de l'element (sense gir, origen a la cantonada). */
  function toLocal(el, wx, wy) {
    if (el.angle) {
      const c = R.elCenter(el);
      [wx, wy] = rotPt(wx, wy, c[0], c[1], -el.angle);
    }
    return [wx - el.x, wy - el.y];
  }
  function fromLocal(el, lx, ly) {
    let x = el.x + lx, y = el.y + ly;
    if (el.angle) {
      const c = R.elCenter(el);
      [x, y] = rotPt(x, y, c[0], c[1], el.angle);
    }
    return [x, y];
  }
  function insideLocal(el, lx, ly) {
    const w = el.w, h = el.h;
    if (lx < 0 || ly < 0 || lx > w || ly > h) return false;
    if (el.type === 'ellipse') return w > 0 && h > 0 && ((lx - w / 2) / (w / 2)) ** 2 + ((ly - h / 2) / (h / 2)) ** 2 <= 1;
    if (el.type === 'diamond') return w > 0 && h > 0 && Math.abs(lx - w / 2) / (w / 2) + Math.abs(ly - h / 2) / (h / 2) <= 1;
    if (el.type === 'polygon') return R.insidePolygonEl(el, lx, ly);
    return true;
  }
  /** Primer punt on la semirecta A + t·D (t ≥ 0) talla la vora de l'element, en coordenades locals. */
  function rayOutline(el, ax, ay, dx, dy) {
    const w = el.w, h = el.h;
    let best = Infinity;
    if (el.type === 'ellipse') {
      const rx = w / 2, ry = h / 2;
      if (rx < 0.01 || ry < 0.01) return null;
      const ox = (ax - rx) / rx, oy = (ay - ry) / ry, vx = dx / rx, vy = dy / ry;
      const qa = vx * vx + vy * vy, qb = 2 * (ox * vx + oy * vy), qc = ox * ox + oy * oy - 1;
      const disc = qb * qb - 4 * qa * qc;
      if (qa < 1e-12 || disc < 0) return null;
      const sq = Math.sqrt(disc);
      for (const t of [(-qb - sq) / (2 * qa), (-qb + sq) / (2 * qa)]) if (t >= 0 && t < best) best = t;
    } else {
      const poly = el.type === 'diamond'
        ? [[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]]
        : el.type === 'polygon' ? R.polygonPoints(el)
        : [[0, 0], [w, 0], [w, h], [0, h]];
      for (let i = 0; i < poly.length; i++) {
        const [px, py] = poly[i], [qx, qy] = poly[(i + 1) % poly.length];
        const ex = qx - px, ey = qy - py;
        const den = dx * ey - dy * ex;
        if (Math.abs(den) < 1e-12) continue;
        const t = ((px - ax) * ey - (py - ay) * ex) / den;
        const u = ((px - ax) * dy - (py - ay) * dx) / den;
        if (t >= 0 && u >= 0 && u <= 1 && t < best) best = t;
      }
    }
    return best === Infinity ? null : [ax + dx * best, ay + dy * best];
  }
  /** Element on s'enganxaria un extrem deixat en aquest punt (a dins o molt a prop de la vora). */
  function bindCandidate(wx, wy, exclude) {
    const tol = (touchy() ? 14 : 10) / S.view.zoom;
    for (let i = S.elements.length - 1; i >= 0; i--) {
      const el = S.elements[i];
      if (!BINDABLE.has(el.type) || el._editing || (exclude && exclude.has(el.id))) continue;
      const [lx, ly] = toLocal(el, wx, wy);
      if (insideLocal(el, lx, ly) || hitElement(el, wx, wy, tol)) return el;
    }
    return null;
  }
  function makeBinding(el, wx, wy) {
    const [lx, ly] = toLocal(el, wx, wy);
    let fx = el.w > 0 ? clamp(lx / el.w, 0, 1) : 0.5;
    let fy = el.h > 0 ? clamp(ly / el.h, 0, 1) : 0.5;
    // A prop del centre, la fletxa apunta al centre
    if (Math.abs(fx - 0.5) < 0.18 && Math.abs(fy - 0.5) < 0.18) { fx = 0.5; fy = 0.5; }
    return { id: el.id, fx: Math.round(fx * 1000) / 1000, fy: Math.round(fy * 1000) / 1000 };
  }
  function bindFocusWorld(b, map) {
    const el = map.get(b.id);
    return el ? fromLocal(el, b.fx * el.w, b.fy * el.h) : null;
  }
  /** Posició de l'extrem enganxat, venint des del punt veí adj. */
  function boundEndpoint(b, adj, map) {
    const el = map.get(b.id);
    if (!el || !adj) return null;
    const [ax, ay] = toLocal(el, adj[0], adj[1]);
    const fx = b.fx * el.w, fy = b.fy * el.h;
    if (insideLocal(el, ax, ay)) return fromLocal(el, fx, fy);
    const dx = fx - ax, dy = fy - ay, L = Math.hypot(dx, dy);
    if (L < 1e-6) return fromLocal(el, fx, fy);
    const hit = rayOutline(el, ax, ay, dx, dy);
    if (!hit) return fromLocal(el, fx, fy);
    const gap = Math.min(BIND_GAP, Math.hypot(hit[0] - ax, hit[1] - ay) / 2);
    return fromLocal(el, hit[0] - (dx / L) * gap, hit[1] - (dy / L) * gap);
  }
  /* --- Fletxes en angle recte: trams horitzontals i verticals que esquiven els elements --- */
  const ELB = window.PissarraElbow;
  const ELBOW_GAP = 24; // marge al voltant dels elements i llargada del primer i l'últim tram
  const isElbow = (el) => !!el && LINEAR.has(el.type) && el.arrowType === 'elbow';
  function isOrthogonal(a) {
    for (let i = 1; i < a.points.length; i++) {
      const p = a.points[i - 1], q = a.points[i];
      if (Math.abs(p[0] - q[0]) > 0.5 && Math.abs(p[1] - q[1]) > 0.5) return false;
    }
    return true;
  }
  /** Extrem enganxat: per quin costat surt la fletxa, on toca la vora i el primer tram cap enfora. */
  function elbowEnd(el, b, toward, map) {
    const bb = R.getBounds(el);
    const c = [bb.x + bb.w / 2, bb.y + bb.h / 2];
    // Si l'extrem s'ha deixat prop d'un costat, surt per aquest costat; si és al centre, pel que mira l'altre extrem
    const f = b && (Math.abs(b.fx - 0.5) > 0.01 || Math.abs(b.fy - 0.5) > 0.01) ? bindFocusWorld(b, map) : toward;
    const nx = (f[0] - c[0]) / Math.max(bb.w / 2, 1), ny = (f[1] - c[1]) / Math.max(bb.h / 2, 1);
    const dir = Math.abs(nx) >= Math.abs(ny) ? [nx >= 0 ? 1 : -1, 0] : [0, ny >= 0 ? 1 : -1];
    // Punt de la vora en aquesta direcció (des del centre de l'element)
    const a = -(el.angle || 0), ca = Math.cos(a), sa = Math.sin(a);
    const ld = [dir[0] * ca - dir[1] * sa, dir[0] * sa + dir[1] * ca];
    const hit = rayOutline(el, el.w / 2, el.h / 2, ld[0], ld[1]);
    const edge = hit ? fromLocal(el, hit[0], hit[1]) : [c[0] + dir[0] * bb.w / 2, c[1] + dir[1] * bb.h / 2];
    const anchor = [edge[0] + dir[0] * BIND_GAP, edge[1] + dir[1] * BIND_GAP];
    const stub = dir[0]
      ? [(dir[0] > 0 ? bb.x + bb.w : bb.x) + dir[0] * ELBOW_GAP, anchor[1]]
      : [anchor[0], (dir[1] > 0 ? bb.y + bb.h : bb.y) + dir[1] * ELBOW_GAP];
    return { anchor, stub, dir };
  }
  /** Torna a traçar una fletxa en angle recte entre els seus extrems (enganxats o no). */
  function routeElbow(a, map) {
    const n = a.points.length;
    if (n < 2) return;
    const P0 = [a.x + a.points[0][0], a.y + a.points[0][1]];
    const P1 = [a.x + a.points[n - 1][0], a.y + a.points[n - 1][1]];
    const sEl = a.startBinding && map.get(a.startBinding.id);
    const eEl = a.endBinding && map.get(a.endBinding.id);
    const S0 = sEl ? elbowEnd(sEl, a.startBinding, eEl ? R.elCenter(eEl) : P1, map) : { anchor: P0, stub: P0, dir: null };
    const E0 = eEl ? elbowEnd(eEl, a.endBinding, sEl ? R.elCenter(sEl) : P0, map) : { anchor: P1, stub: P1, dir: null };
    // Obstacles: els elements de la zona (amb marge), sense la mateixa fletxa ni els marcs
    const zx1 = Math.min(S0.stub[0], E0.stub[0]) - 400, zy1 = Math.min(S0.stub[1], E0.stub[1]) - 400;
    const zx2 = Math.max(S0.stub[0], E0.stub[0]) + 400, zy2 = Math.max(S0.stub[1], E0.stub[1]) + 400;
    const m = ELBOW_GAP - 2;
    const rects = [];
    for (const el of S.elements) {
      if (el.id === a.id || !BINDABLE.has(el.type) || el._editing) continue;
      const b = R.getBounds(el);
      if (b.x > zx2 || b.y > zy2 || b.x + b.w < zx1 || b.y + b.h < zy1) continue;
      rects.push({ x1: b.x - m, y1: b.y - m, x2: b.x + b.w + m, y2: b.y + b.h + m });
      if (rects.length > 80) break;
    }
    const mid = ELB.route({
      a: S0.stub, b: E0.stub,
      da: S0.dir ? ELB.dirIndex(S0.dir) : -1,
      db: E0.dir ? ELB.dirIndex([-E0.dir[0], -E0.dir[1]]) : -1,
      rects, pad: ELBOW_GAP + 6,
    });
    const pts = ELB.simplify([S0.anchor].concat(mid, [E0.anchor]));
    if (pts.length < 2) pts.push(pts[0].slice());
    const nx0 = round2(pts[0][0]), ny0 = round2(pts[0][1]);
    const np = pts.map((q) => [round2(q[0] - nx0), round2(q[1] - ny0)]);
    const same = nx0 === round2(a.x) && ny0 === round2(a.y) && np.length === a.points.length &&
      np.every((p, i) => p[0] === round2(a.points[i][0]) && p[1] === round2(a.points[i][1]));
    if (same) return;
    a.x = nx0;
    a.y = ny0;
    a.points = np;
    bump(a);
  }

  /** Recol·loca els extrems enganxats d'una fletxa o línia. */
  function refreshArrow(a, map) {
    if (isElbow(a)) { routeElbow(a, map); return; }
    const n = a.points.length;
    if (n < 2) return;
    const sb = a.startBinding && map.has(a.startBinding.id) ? a.startBinding : null;
    const eb = a.endBinding && map.has(a.endBinding.id) ? a.endBinding : null;
    if (!sb && !eb) return;
    const pts = a.points.map((p) => [a.x + p[0], a.y + p[1]]);
    // Amb dos punts i tots dos extrems enganxats, cada extrem apunta al focus de l'altre
    const adjS = n > 2 ? pts[1] : eb ? bindFocusWorld(eb, map) : pts[n - 1];
    const adjE = n > 2 ? pts[n - 2] : sb ? bindFocusWorld(sb, map) : pts[0];
    if (sb) pts[0] = boundEndpoint(sb, adjS, map) || pts[0];
    if (eb) pts[n - 1] = boundEndpoint(eb, adjE, map) || pts[n - 1];
    const nx = round2(pts[0][0]), ny = round2(pts[0][1]);
    const np = pts.map((q) => [round2(q[0] - nx), round2(q[1] - ny)]);
    const same = nx === round2(a.x) && ny === round2(a.y) &&
      np.every((p, i) => p[0] === round2(a.points[i][0]) && p[1] === round2(a.points[i][1]));
    if (same) return;
    a.x = nx;
    a.y = ny;
    a.points = np;
    bump(a);
  }
  /** Actualitza les fletxes enganxades (a tots els elements, o només als de ids). */
  function refreshBindings(ids) {
    if (!S.elements.some((a) => a.startBinding || a.endBinding)) return;
    const map = elementMap();
    for (const a of S.elements) {
      if (!LINEAR.has(a.type) || (!a.startBinding && !a.endBinding)) continue;
      if (ids && !ids.has(a.id) &&
        !(a.startBinding && ids.has(a.startBinding.id)) &&
        !(a.endBinding && ids.has(a.endBinding.id))) continue;
      refreshArrow(a, map);
    }
  }
  /** Treu les unions a elements que ja no existeixen. */
  function cleanBindings() {
    const ok = new Set();
    for (const e of S.elements) if (BINDABLE.has(e.type)) ok.add(e.id);
    for (const a of S.elements) {
      for (const k of ['startBinding', 'endBinding']) {
        if (a[k] && (!LINEAR.has(a.type) || !ok.has(a[k].id))) delete a[k];
      }
    }
  }
  /** Desenganxa les fletxes d'aquest conjunt que estan unides a elements de fora del conjunt. */
  function detachOutside(els) {
    const inSet = new Set(els.map((e) => e.id));
    const removed = [];
    for (const a of els) {
      if (!LINEAR.has(a.type)) continue;
      for (const k of ['startBinding', 'endBinding']) {
        if (a[k] && !inSet.has(a[k].id)) {
          removed.push([a.id, k, a[k]]);
          delete a[k];
        }
      }
    }
    return removed;
  }
  function reattach(list) {
    for (const [id, k, b] of list) {
      const a = byId(id);
      if (a) a[k] = b;
    }
  }
  /** En copiar: les unions apunten a les còpies; si l'element no s'ha copiat, es treuen. */
  function remapBindings(clones, idMap) {
    for (const c of clones) {
      for (const k of ['startBinding', 'endBinding']) {
        if (!c[k]) continue;
        if (idMap.has(c[k].id)) c[k] = { id: idMap.get(c[k].id), fx: c[k].fx, fy: c[k].fy };
        else delete c[k];
      }
    }
  }
  /** Contorn ressaltat de l'element on s'enganxa una fletxa. */
  function drawBindHighlight(el, th) {
    if (!el) return;
    const z = S.view.zoom;
    const [cx, cy] = toScreen(...R.elCenter(el));
    const hw = (el.w * z) / 2 + 6, hh = (el.h * z) / 2 + 6;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(el.angle || 0);
    ctx.beginPath();
    if (el.type === 'ellipse') ctx.ellipse(0, 0, hw, hh, 0, 0, Math.PI * 2);
    else if (el.type === 'polygon') {
      const sx = hw / (el.w / 2 || 1), sy = hh / (el.h / 2 || 1);
      R.polygonPoints(el).forEach((p, i) => { const x = (p[0] - el.w / 2) * sx, y = (p[1] - el.h / 2) * sy; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
      ctx.closePath();
    } else if (el.type === 'diamond') {
      ctx.moveTo(0, -hh - 3);
      ctx.lineTo(hw + 3, 0);
      ctx.lineTo(0, hh + 3);
      ctx.lineTo(-hw - 3, 0);
      ctx.closePath();
    } else if (ctx.roundRect) ctx.roundRect(-hw, -hh, hw * 2, hh * 2, 8);
    else ctx.rect(-hw, -hh, hw * 2, hh * 2);
    ctx.strokeStyle = th.accent;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }

  /* =========================================================
   * Grups
   * Cada element té groupIds, del grup més intern al més extern.
   * Un clic selecciona el grup més extern; amb doble clic s'entra dins
   * del grup (S.editingGroup) i llavors es treballa amb el nivell següent.
   * ========================================================= */
  const groupsOf = (el) => el.groupIds || [];
  const groupMembers = (gid) => S.elements.filter((e) => groupsOf(e).includes(gid));

  /** Grup que se selecciona en fer clic a l'element, segons el nivell d'edició actual (o null). */
  function targetGroup(el) {
    const g = groupsOf(el);
    if (!g.length) return null;
    if (S.editingGroup) {
      const k = g.indexOf(S.editingGroup);
      if (k >= 0) return k > 0 ? g[k - 1] : null;
    }
    return g[g.length - 1];
  }
  /** Identificadors que se seleccionen junts en fer clic a l'element. */
  function unitIdsFor(el) {
    const g = targetGroup(el);
    return g ? groupMembers(g).map((e) => e.id) : [el.id];
  }
  const expandToUnits = (ids) => {
    const out = new Set();
    for (const id of ids) {
      const el = byId(id);
      if (el) unitIdsFor(el).forEach((x) => out.add(x));
    }
    return Array.from(out);
  };
  /** Divideix la selecció en unitats: cada grup seleccionat o cada element solt. */
  function selectionUnits() {
    const seen = new Set();
    const units = [];
    for (const el of selectedEls()) {
      if (seen.has(el.id)) continue;
      const g = targetGroup(el);
      const members = g ? groupMembers(g).filter((e) => S.selected.has(e.id)) : [el];
      members.forEach((e) => seen.add(e.id));
      units.push(members);
    }
    return units;
  }
  /** Grups als quals pertanyen els elements nous (quan s'edita dins d'un grup). */
  function currentGroupPath() {
    if (!S.editingGroup) return [];
    const m = S.elements.find((e) => groupsOf(e).includes(S.editingGroup));
    return m ? m.groupIds.slice(m.groupIds.indexOf(S.editingGroup)) : [];
  }
  /** Treu els grups que s'han quedat amb menys de dos elements. */
  function cleanGroups() {
    const count = new Map();
    for (const el of S.elements) for (const g of groupsOf(el)) count.set(g, (count.get(g) || 0) + 1);
    for (const el of S.elements) {
      const g = groupsOf(el);
      if (g.length && g.some((x) => count.get(x) < 2)) el.groupIds = g.filter((x) => count.get(x) >= 2);
    }
    if (S.editingGroup && !(count.get(S.editingGroup) >= 2)) S.editingGroup = null;
  }
  /**
   * Assigna grups nous a unes còpies. Els grups copiats sencers reben un identificador nou;
   * amb keepPartial (duplicar) es conserven els grups que no s'han copiat sencers,
   * i sense (enganxar) es descarten els que tindrien un sol element.
   */
  function remapGroups(clones, keepPartial) {
    const inSet = new Map();
    for (const c of clones) for (const g of groupsOf(c)) inSet.set(g, (inSet.get(g) || 0) + 1);
    const total = new Map();
    for (const e of S.elements) for (const g of groupsOf(e)) total.set(g, (total.get(g) || 0) + 1);
    const fresh = new Map();
    const newId = (g) => { if (!fresh.has(g)) fresh.set(g, 'g_' + uid()); return fresh.get(g); };
    for (const c of clones) {
      c.groupIds = groupsOf(c).map((g) => {
        if (keepPartial) return inSet.get(g) === total.get(g) ? newId(g) : g;
        return inSet.get(g) >= 2 ? newId(g) : null;
      }).filter(Boolean);
    }
  }

  function groupSelected() {
    if (editing) commitText();
    if (selectionUnits().length < 2) return;
    const gid = 'g_' + uid();
    for (const el of selectedEls()) {
      const g = groupsOf(el).slice();
      const pos = S.editingGroup ? g.indexOf(S.editingGroup) : -1;
      g.splice(pos > -1 ? pos : g.length, 0, gid);
      el.groupIds = g;
    }
    // Els elements del grup queden seguits a la pila, a l'altura del més alt
    const isSel = (e) => S.selected.has(e.id);
    let top = -1;
    S.elements.forEach((e, i) => { if (isSel(e)) top = i; });
    const before = S.elements.slice(0, top).filter((e) => !isSel(e)).length;
    const rest = S.elements.filter((e) => !isSel(e));
    S.elements = rest.slice(0, before).concat(S.elements.filter(isSel), rest.slice(before));
    commit();
    toast('Elements agrupats');
  }

  function ungroupSelected() {
    if (editing) commitText();
    const gids = new Set(selectedEls().map(targetGroup).filter(Boolean));
    if (!gids.size) return;
    for (const el of S.elements) {
      if (groupsOf(el).some((g) => gids.has(g))) el.groupIds = el.groupIds.filter((g) => !gids.has(g));
    }
    commit();
    toast('Grup desfet');
  }

  /* =========================================================
   * Historial (desfés / refés)
   * ========================================================= */
  const history = { stack: [], index: -1 };
  const snapshot = () => JSON.stringify(S.elements, stripPrivate);

  function commit() {
    for (const el of S.elements) fitNote(el);
    cleanGroups();
    cleanBindings();
    refreshBindings();
    for (const a of S.elements) if (isElbow(a) && !a.startBinding && !a.endBinding && !isOrthogonal(a)) routeElbow(a, elementMap());
    const snap = snapshot();
    if (history.stack[history.index] !== snap) {
      history.stack.length = history.index + 1;
      history.stack.push(snap);
      if (history.stack.length > 200) history.stack.shift();
      history.index = history.stack.length - 1;
      saveSoon();
    }
    updateUI();
    requestRender();
  }

  function restore(snap) {
    S.elements = JSON.parse(snap);
    const ids = new Set(S.elements.map((e) => e.id));
    const lockedIds = new Set(S.elements.filter((e) => e.locked).map((e) => e.id));
    for (const id of Array.from(S.selected)) if (!ids.has(id) || lockedIds.has(id)) S.selected.delete(id);
    if (S.editingGroup && !S.elements.some((e) => groupsOf(e).includes(S.editingGroup))) S.editingGroup = null;
    saveSoon();
    updateUI();
    requestRender();
  }
  function undo() {
    if (drag) return;
    if (editing) commitText();
    if (history.index > 0) { history.index--; restore(history.stack[history.index]); }
  }
  function redo() {
    if (drag) return;
    if (editing) commitText();
    if (history.index < history.stack.length - 1) { history.index++; restore(history.stack[history.index]); }
  }

  /* =========================================================
   * Vista (desplaçament i zoom)
   * ========================================================= */
  const toWorld = (sx, sy) => [(sx - S.view.x) / S.view.zoom, (sy - S.view.y) / S.view.zoom];
  const toScreen = (wx, wy) => [wx * S.view.zoom + S.view.x, wy * S.view.zoom + S.view.y];
  const snapV = (v) => (S.grid ? Math.round(v / GRID) * GRID : v);
  const snapPt = (x, y) => [snapV(x), snapV(y)];

  function afterViewChange() {
    if (editing) positionEditor();
    $('#zoom-label').textContent = Math.round(S.view.zoom * 100) + '%';
    saveSoon();
    requestRender();
  }
  function zoomTo(z, sx, sy) {
    if (sx == null) { sx = W / 2; sy = H / 2; }
    z = clamp(z, MIN_ZOOM, MAX_ZOOM);
    const [wx, wy] = toWorld(sx, sy);
    S.view.zoom = z;
    S.view.x = sx - wx * z;
    S.view.y = sy - wy * z;
    afterViewChange();
  }
  function zoomStep(dir) {
    const steps = [0.1, 0.25, 0.33, 0.5, 0.67, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5, 6, 8, 10, 15, 20, 30];
    const z = S.view.zoom;
    let next = dir > 0 ? steps.find((s) => s > z + 0.001) : steps.slice().reverse().find((s) => s < z - 0.001);
    if (next == null) next = dir > 0 ? MAX_ZOOM : MIN_ZOOM;
    zoomTo(next);
  }
  function viewCenter() { return toWorld(W / 2, H / 2); }

  function fitToContent(els) {
    els = els || S.elements;
    if (!els.length) {
      S.view = { x: 0, y: 0, zoom: 1 };
      afterViewChange();
      return;
    }
    const b = R.sceneBounds(els);
    const mobile = W <= 640;
    const padX = mobile ? 24 : 80;
    const edges = uiEdges();
    const padTop = edges.top + (mobile ? 16 : 30);
    const padBottom = H - edges.bottom + (mobile ? 16 : 24);
    const z = clamp(Math.min((W - padX * 2) / Math.max(b.w, 1), (H - padTop - padBottom) / Math.max(b.h, 1)), MIN_ZOOM, 2);
    S.view.zoom = z;
    S.view.x = W / 2 - (b.x + b.w / 2) * z;
    S.view.y = padTop + (H - padTop - padBottom) / 2 - (b.y + b.h / 2) * z;
    afterViewChange();
  }

  /* =========================================================
   * Pintat
   * ========================================================= */
  let queued = false;
  const erasing = new Set();

  function requestRender() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; render(); });
  }

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 3);
    W = app.clientWidth;
    H = app.clientHeight;
    canvas.width = Math.max(1, Math.round(W * DPR));
    canvas.height = Math.max(1, Math.round(H * DPR));
    if (editing) positionEditor();
    if (pres && !pres.anim) { S.view = viewFor(slideRect(pres.slides[pres.i])); pres.rect = slideRect(pres.slides[pres.i]); }
    render();
  }

  function render() {
    const th = R.THEMES[S.theme];
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.fillStyle = R.canvasBg(S.theme, S.background);
    ctx.fillRect(0, 0, W, H);
    if (S.bgImage) R.drawBackgroundImage(ctx, S.bgImage, files, { x: 0, y: 0, w: W, h: H }, S.view, requestRender);
    if (S.grid) drawGrid(R.isDarkColor(R.canvasBg(S.theme, S.background)) ? R.THEMES.dark : R.THEMES.light);

    const z = S.view.zoom;
    const [vx1, vy1] = toWorld(0, 0);
    const [vx2, vy2] = toWorld(W, H);
    const m = 60 / z;
    ctx.save();
    ctx.translate(S.view.x, S.view.y);
    ctx.scale(z, z);
    if (!pres) drawFrames(vx1, vy1, vx2, vy2);
    for (const el of S.elements) {
      if (el._editing && el.type === 'text') continue;
      if (el.type === 'frame') continue;
      const b = R.getBounds(el);
      if (b.x > vx2 + m || b.y > vy2 + m || b.x + b.w < vx1 - m || b.y + b.h < vy1 - m) continue;
      R.drawElement(ctx, el, S.theme, { files, faded: erasing.has(el.id), onImageLoad: requestRender, ghost: true, zoom: S.view.zoom });
    }
    ctx.restore();
    if (pres) drawPresMask(); else drawFrameLabels();
    drawLinkBadges(th);
    if (!pres) { drawLockBadge(th); drawOverlay(th); drawSideHighlights(th); }
    syncLinkBar();
    renderMinimap();
    drawLaser();
    $('#hint').classList.toggle('show', S.elements.length === 0 && !editing && !pres);
  }

  function drawGrid(th) {
    let step = GRID * S.view.zoom;
    while (step < 10) step *= 5;
    ctx.lineWidth = 1;
    const minor = new Path2D();
    const major = new Path2D();
    const x0 = ((S.view.x % step) + step) % step;
    const y0 = ((S.view.y % step) + step) % step;
    for (let x = x0; x <= W; x += step) {
      const i = Math.round((x - S.view.x) / step);
      const p = i % 5 === 0 ? major : minor;
      p.moveTo(Math.round(x) + 0.5, 0);
      p.lineTo(Math.round(x) + 0.5, H);
    }
    for (let y = y0; y <= H; y += step) {
      const i = Math.round((y - S.view.y) / step);
      const p = i % 5 === 0 ? major : minor;
      p.moveTo(0, Math.round(y) + 0.5);
      p.lineTo(W, Math.round(y) + 0.5);
    }
    ctx.strokeStyle = th.grid;
    ctx.stroke(minor);
    ctx.strokeStyle = th.gridMajor;
    ctx.stroke(major);
  }

  const selectionBounds = () => R.sceneBounds(selectedEls());
  function singleLinear() {
    if (S.selected.size !== 1) return null;
    const el = byId(S.selected.values().next().value);
    return el && LINEAR.has(el.type) ? el : null;
  }

  let lastPointerType = 'mouse';
  const touchy = () => lastPointerType !== 'mouse';

  /** Marc de selecció en coordenades del món (girat quan hi ha un sol element girat). */
  function selFrame() {
    const sel = selectedEls();
    if (!sel.length) return null;
    if (sel.length === 1) {
      const b = R.rawBounds(sel[0]);
      return { x: b.x, y: b.y, w: b.w, h: b.h, angle: sel[0].angle || 0 };
    }
    const b = selectionBounds();
    return { x: b.x, y: b.y, w: b.w, h: b.h, angle: 0 };
  }
  /** Punt (u, v) relatiu a la cantonada del marc → coordenades de pantalla. */
  function framePt(f, u, v) {
    const [x, y] = rotPt(f.x + u, f.y + v, f.x + f.w / 2, f.y + f.h / 2, f.angle);
    return toScreen(x, y);
  }
  function frameCorners(f, padPx) {
    const p = padPx / S.view.zoom;
    return [framePt(f, -p, -p), framePt(f, f.w + p, -p), framePt(f, f.w + p, f.h + p), framePt(f, -p, f.h + p)];
  }
  const ROT_GAP = 26; // distància (px) de la nansa de girar a la vora del marc

  function getHandles() {
    const sel = selectedEls();
    if (!sel.length) return [];
    const z = S.view.zoom;
    const lin = singleLinear();
    if (lin) {
      const b = R.getBounds(lin);
      const [x, y] = toScreen(b.x + b.w / 2, b.y);
      return [{ id: 'rot', x, y: y - ROT_GAP - 6, angle: 0 }];
    }
    const f = selFrame();
    const p = 6 / z;
    const hs = [
      { id: 'nw', u: -p, v: -p }, { id: 'ne', u: f.w + p, v: -p },
      { id: 'se', u: f.w + p, v: f.h + p }, { id: 'sw', u: -p, v: f.h + p },
    ];
    const onlyCorners = sel.length === 1 && sel[0].type === 'text';
    if (!onlyCorners) {
      if (f.w * z > 44) hs.push({ id: 'n', u: f.w / 2, v: -p }, { id: 's', u: f.w / 2, v: f.h + p });
      if (f.h * z > 44) hs.push({ id: 'w', u: -p, v: f.h / 2 }, { id: 'e', u: f.w + p, v: f.h / 2 });
    }
    if (!sel.some(isFrame)) hs.push({ id: 'rot', u: f.w / 2, v: -p - ROT_GAP / z });
    return hs.map((h) => {
      const [x, y] = framePt(f, h.u, h.v);
      return { id: h.id, x, y, angle: f.angle };
    });
  }
  function handleAt(sx, sy) {
    const r = touchy() ? 18 : 9;
    const hs = getHandles();
    const rot = hs.find((h) => h.id === 'rot' && Math.hypot(h.x - sx, h.y - sy) <= r);
    if (rot) return rot;
    let best = null, bd = Infinity;
    for (const h of hs) {
      const d = Math.hypot(h.x - sx, h.y - sy);
      if (d <= r && d < bd) { best = h; bd = d; }
    }
    return best;
  }
  function handleCursor(h) {
    if (h.id === 'rot') return ROTATE_CURSOR;
    const deg = HANDLE_DIR[h.id] + (h.angle * 180) / Math.PI;
    return RESIZE_CURSORS[((Math.round(deg / 45) % 4) + 4) % 4];
  }
  function linearHandleAt(el, sx, sy) {
    const r = touchy() ? 18 : 9;
    const pts = el.points.map((p) => toScreen(el.x + p[0], el.y + p[1]));
    if (isElbow(el)) {
      // En angle recte només es mouen els extrems; el camí es calcula sol
      const last = pts.length - 1;
      if (Math.hypot(pts[last][0] - sx, pts[last][1] - sy) <= r) return { index: last };
      if (Math.hypot(pts[0][0] - sx, pts[0][1] - sy) <= r) return { index: 0 };
      return null;
    }
    for (let i = pts.length - 1; i >= 0; i--) {
      if (Math.hypot(pts[i][0] - sx, pts[i][1] - sy) <= r) return { index: i };
    }
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 36) continue;
      if (Math.hypot((a[0] + b[0]) / 2 - sx, (a[1] + b[1]) / 2 - sy) <= r * 0.85) return { index: i, mid: true };
    }
    return null;
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
  }
  function strokePoly(pts) {
    ctx.beginPath();
    pts.forEach((p, i) => {
      const x = Math.round(p[0]) + 0.5, y = Math.round(p[1]) + 0.5;
      if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    });
    ctx.closePath();
    ctx.stroke();
  }
  function drawHandles(hs, th) {
    const size = touchy() ? 12 : 9;
    ctx.fillStyle = th.handleFill;
    ctx.strokeStyle = th.accent;
    ctx.lineWidth = 1.5;
    for (const h of hs) {
      ctx.save();
      ctx.translate(h.x, h.y);
      if (h.id === 'rot') {
        ctx.beginPath();
        ctx.arc(0, 0, size / 2 + 1, 0, Math.PI * 2);
      } else {
        ctx.rotate(h.angle);
        roundRect(-size / 2, -size / 2, size, size, 2.5);
      }
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawOverlay(th) {
    if (cropSess) { drawCropOverlay(th); return; }
    const sel = selectedEls();
    ctx.save();
    ctx.lineWidth = 1;
    ctx.strokeStyle = th.accent;
    const creating = drag && (drag.type === 'create' || drag.type === 'freedraw');
    const busy = drag && ((drag.type === 'move' && drag.moved) || drag.type === 'rotate');
    if (S.editingGroup) {
      // Marc del grup que s'està editant
      const gm = groupMembers(S.editingGroup);
      if (gm.length) {
        const b = R.sceneBounds(gm);
        ctx.setLineDash([2, 5]);
        ctx.globalAlpha = 0.7;
        strokePoly(frameCorners({ x: b.x, y: b.y, w: b.w, h: b.h, angle: 0 }, 12));
        ctx.globalAlpha = 1;
        ctx.setLineDash([]);
      }
    }
    if (sel.length && !creating) {
      if (sel.length > 1) {
        // Un marc discontinu per cada element solt o grup seleccionat
        const units = selectionUnits();
        if (units.length > 1) {
          ctx.setLineDash([4, 4]);
          for (const u of units) {
            const b = u.length === 1 ? R.rawBounds(u[0]) : R.sceneBounds(u);
            strokePoly(frameCorners({ x: b.x, y: b.y, w: b.w, h: b.h, angle: u.length === 1 ? u[0].angle || 0 : 0 }, 3));
          }
          ctx.setLineDash([]);
        }
      }
      const lin = singleLinear();
      if (lin) {
        const pts = lin.points.map((p) => toScreen(lin.x + p[0], lin.y + p[1]));
        const pr = touchy() ? 7 : 5;
        ctx.fillStyle = th.accent;
        ctx.globalAlpha = 0.45;
        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i], b = pts[i + 1];
          if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 36) continue;
          ctx.beginPath();
          ctx.arc((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, pr - 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        ctx.lineWidth = 1.5;
        pts.forEach((p, i) => {
          // Els extrems enganxats a un element es pinten plens
          const bound = (i === 0 && lin.startBinding) || (i === pts.length - 1 && lin.endBinding);
          ctx.fillStyle = bound ? th.accent : th.handleFill;
          ctx.beginPath();
          ctx.arc(p[0], p[1], pr, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        });
        if (!busy) drawHandles(getHandles(), th);
      } else {
        strokePoly(frameCorners(selFrame(), 6));
        if (!busy) drawHandles(getHandles(), th);
      }
    }
    if (drag && drag.type === 'rotate' && drag.label != null) {
      const txt = drag.label + '°';
      ctx.font = '600 12px ' + R.FONTS.normal;
      const w = ctx.measureText(txt).width + 14;
      const x = Math.min(drag.lsx + 16, W - w - 8), y = Math.max(drag.lsy - 30, 8);
      ctx.fillStyle = th.accent;
      roundRect(x, y, w, 22, 6);
      ctx.fill();
      ctx.fillStyle = th.handleFill;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillText(txt, x + 7, y + 11.5);
    }
    // Elements on s'enganxarà (o s'ha enganxat) la fletxa que s'està dibuixant
    const bindIds = [];
    if (drag && drag.type === 'create' && LINEAR.has(drag.el.type)) {
      if (drag.el.startBinding) bindIds.push(drag.el.startBinding.id);
      if (drag.el.endBinding) bindIds.push(drag.el.endBinding.id);
    } else if (drag && drag.type === 'point' && drag.bindKey && drag.el[drag.bindKey]) {
      bindIds.push(drag.el[drag.bindKey].id);
    } else if (!drag && bindHintId && (S.tool === 'arrow' || S.tool === 'line')) bindIds.push(bindHintId);
    for (const id of bindIds) drawBindHighlight(byId(id), th);
    if (hoverId && !drag && (cpEyedrop || S.tool === 'bucket' || S.tool === 'eyedropper')) {
      const el = byId(hoverId);
      if (el) {
        const b = R.rawBounds(el);
        ctx.setLineDash([4, 3]);
        ctx.lineWidth = 1.5;
        strokePoly(frameCorners({ x: b.x, y: b.y, w: b.w, h: b.h, angle: el.angle || 0 }, 4));
        ctx.setLineDash([]);
        ctx.lineWidth = 1;
      }
    }
    if (drag && drag.type === 'marquee') {
      const [ax, ay] = toScreen(drag.x0, drag.y0);
      const [bx, by] = toScreen(drag.x1, drag.y1);
      ctx.fillStyle = th.accent;
      ctx.globalAlpha = 0.08;
      ctx.fillRect(Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax), Math.abs(by - ay));
      ctx.globalAlpha = 1;
      ctx.lineWidth = 1;
      ctx.strokeRect(Math.min(ax, bx) + 0.5, Math.min(ay, by) + 0.5, Math.abs(bx - ax), Math.abs(by - ay));
    }
    ctx.restore();
  }

  /* =========================================================
   * Proves de contacte (quin element hi ha sota el punter)
   * ========================================================= */
  function distSeg(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay;
    const l2 = dx * dx + dy * dy;
    let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
    t = clamp(t, 0, 1);
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  }
  function distPolyline(px, py, pts) {
    if (pts.length === 1) return Math.hypot(px - pts[0][0], py - pts[0][1]);
    let m = Infinity;
    for (let i = 0; i < pts.length - 1; i++) m = Math.min(m, distSeg(px, py, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]));
    return m;
  }

  function hitElement(el, px, py, tol) {
    if (el.angle) {
      // Es treballa en el sistema de l'element sense girar
      const c = R.elCenter(el);
      [px, py] = rotPt(px, py, c[0], c[1], -el.angle);
    }
    const b = R.rawBounds(el);
    const sw = el.strokeWidth || 1;
    const mg = tol + sw * 2;
    if (px < b.x - mg || py < b.y - mg || px > b.x + b.w + mg || py > b.y + b.h + mg) return false;
    const lx = px - el.x, ly = py - el.y;
    const t = tol + sw / 2;
    const filled = (el.fill && el.fill !== 'transparent') || !!el.fillImage;
    switch (el.type) {
      case 'rectangle': {
        const inside = lx >= 0 && ly >= 0 && lx <= el.w && ly <= el.h;
        if (inside && filled) return true;
        const d = inside
          ? Math.min(lx, ly, el.w - lx, el.h - ly)
          : Math.hypot(Math.max(-lx, 0, lx - el.w), Math.max(-ly, 0, ly - el.h));
        return d <= t;
      }
      case 'path': {
        if (filled && R.insidePath(el, lx, ly)) return true;
        for (const rg of R.pathRings(el)) if (distPolyline(lx, ly, rg.concat([rg[0]])) <= t) return true;
        return false;
      }
      case 'polygon': {
        if (filled && R.insidePolygonEl(el, lx, ly)) return true;
        const pp = R.polygonPoints(el);
        return distPolyline(lx, ly, pp.concat([pp[0]])) <= t;
      }
      case 'diamond': {
        const hw = el.w / 2, hh = el.h / 2;
        if (filled && hw > 0 && hh > 0 && Math.abs(lx - hw) / hw + Math.abs(ly - hh) / hh <= 1) return true;
        return distPolyline(lx, ly, [[hw, 0], [el.w, hh], [hw, el.h], [0, hh], [hw, 0]]) <= t;
      }
      case 'ellipse': {
        const rx = el.w / 2, ry = el.h / 2;
        if (rx < 1 || ry < 1) return distPolyline(lx, ly, [[0, 0], [el.w, 0], [el.w, el.h], [0, el.h], [0, 0]]) <= t;
        const nx = (lx - rx) / rx, ny = (ly - ry) / ry;
        const d = Math.hypot(nx, ny);
        if (filled && d <= 1) return true;
        const a = Math.atan2(ny, nx);
        return Math.abs(d - 1) * Math.hypot(rx * Math.cos(a), ry * Math.sin(a)) <= t;
      }
      case 'line':
      case 'arrow':
        return distPolyline(lx, ly, R.linearSamples(el)) <= t;
      case 'freedraw':
        if (distPolyline(lx, ly, el.points) <= t + R.freedrawWidth(sw) / 2) return true;
        // Amb fons, també es toca per dins de la zona tancada
        return !!(((el.fill && el.fill !== 'transparent') || el.fillImage) && R.insideFreedraw(el, lx, ly));
      case 'frame': {
        // Un marc només es toca per la vora (a dins es pot seleccionar el que conté)
        const inside = lx >= 0 && ly >= 0 && lx <= el.w && ly <= el.h;
        const d = inside
          ? Math.min(lx, ly, el.w - lx, el.h - ly)
          : Math.hypot(Math.max(-lx, 0, lx - el.w), Math.max(-ly, 0, ly - el.h));
        return d <= tol;
      }
      default:
        return lx >= -tol && ly >= -tol && lx <= el.w + tol && ly <= el.h + tol;
    }
  }

  /** Element de sota el punter. Els bloquejats no es poden agafar: només es troben amb onlyLocked. */
  function hitTest(wx, wy, onlyLocked) {
    const tol = (touchy() ? 12 : 6) / S.view.zoom;
    const lbl = frameLabelAt(...toScreen(wx, wy));
    if (lbl && !lbl.locked === !onlyLocked) return lbl;
    for (let i = S.elements.length - 1; i >= 0; i--) {
      const el = S.elements[i];
      if (!el.locked === !onlyLocked && hitElement(el, wx, wy, tol)) return el;
    }
    return null;
  }
  /** Element bloquejat de sota el punter, si no n'hi ha cap de desbloquejat per sobre. */
  function lockedAt(wx, wy) {
    return hitTest(wx, wy) ? null : hitTest(wx, wy, true);
  }
  function insideShape(el, wx, wy) {
    if (el.angle) {
      const c = R.elCenter(el);
      [wx, wy] = rotPt(wx, wy, c[0], c[1], -el.angle);
    }
    return wx >= el.x && wy >= el.y && wx <= el.x + el.w && wy <= el.y + el.h;
  }
  const inBox = (x, y, b, pad) => x >= b.x - pad && y >= b.y - pad && x <= b.x + b.w + pad && y <= b.y + b.h + pad;

  /* =========================================================
   * Selecció i operacions amb elements
   * ========================================================= */
  function setSelection(ids) {
    rotSess = null;
    if (cropSess && !(ids.length === 1 && ids[0] === cropSess.id)) endCrop();
    S.selected = new Set(ids.filter((id) => { const el = byId(id); return !el || !el.locked; }));
    updateProps();
    requestRender();
  }

  function removeIds(ids) {
    const s = new Set(ids);
    S.elements = S.elements.filter((e) => !s.has(e.id));
    for (const id of s) S.selected.delete(id);
  }

  function deleteSelected() {
    if (!S.selected.size) return;
    removeIds(Array.from(S.selected));
    commit();
  }

  function duplicateSelected() {
    const sel = selectedEls();
    if (!sel.length) return;
    const off = S.grid ? GRID : 12;
    const clones = sel.map((el) => {
      const c = cloneEl(el);
      c.id = uid();
      c.seed = randSeed();
      c.x += off;
      c.y += off;
      return c;
    });
    remapGroups(clones, true);
    remapBindings(clones, new Map(sel.map((el, i) => [el.id, clones[i].id])));
    S.elements.push(...clones);
    setSelection(clones.map((c) => c.id));
    commit();
  }

  function reorder(mode) {
    if (!S.selected.size) return;
    const isSel = (e) => S.selected.has(e.id);
    let els = S.elements.slice();
    if (mode === 'front') els = els.filter((e) => !isSel(e)).concat(els.filter(isSel));
    else if (mode === 'back') els = els.filter(isSel).concat(els.filter((e) => !isSel(e)));
    else if (mode === 'forward') {
      for (let i = els.length - 2; i >= 0; i--) {
        if (isSel(els[i]) && !isSel(els[i + 1])) { const t = els[i]; els[i] = els[i + 1]; els[i + 1] = t; }
      }
    } else if (mode === 'backward') {
      for (let i = 1; i < els.length; i++) {
        if (isSel(els[i]) && !isSel(els[i - 1])) { const t = els[i]; els[i] = els[i - 1]; els[i - 1] = t; }
      }
    }
    S.elements = els;
    commit();
  }

  function alignSelected(mode) {
    if (selectionUnits().length < 2) return;
    detachOutside(selectedEls());
    const b = selectionBounds();
    for (const unit of selectionUnits()) {
      const e = R.sceneBounds(unit);
      let dx = 0, dy = 0;
      if (mode === 'left') dx = b.x - e.x;
      else if (mode === 'center') dx = b.x + b.w / 2 - (e.x + e.w / 2);
      else if (mode === 'right') dx = b.x + b.w - (e.x + e.w);
      else if (mode === 'top') dy = b.y - e.y;
      else if (mode === 'middle') dy = b.y + b.h / 2 - (e.y + e.h / 2);
      else if (mode === 'bottom') dy = b.y + b.h - (e.y + e.h);
      for (const el of unit) { el.x += dx; el.y += dy; }
    }
    commit();
  }

  /**
   * Distribueix (mateix espai entre els elements, sense moure el primer ni l'últim) o
   * ajunta (cada element tocant l'anterior, a partir del primer) en horitzontal o vertical.
   * Cada grup compta com un sol element.
   */
  /**
   * Contorn real d'un element o d'un grup (coordenades del món): vèrtexs i costats.
   * Formes i llapis tancat: el seu contorn; línies, fletxes i llapis obert: el traç;
   * la resta (text, imatges, pòsits…): el rectangle, girat si cal.
   */
  function unitOutline(unit) {
    const verts = [], edges = [];
    const addRing = (pts, closed) => {
      for (let i = 0; i < pts.length; i++) {
        verts.push(pts[i]);
        if (i < pts.length - 1 || closed) edges.push([pts[i], pts[(i + 1) % pts.length]]);
      }
    };
    for (const el of unit) {
      if (mergeable(el)) {
        for (const poly of elPolygon(el)) for (const ring of poly) addRing(ring, true);
      } else if (LINEAR.has(el.type) || el.type === 'freedraw') {
        const pts = el.type === 'freedraw' ? el.points : R.linearSamples(el);
        addRing(pts.map((p) => [el.x + p[0], el.y + p[1]]), false);
      } else {
        const [cx, cy] = R.elCenter(el);
        const a = el.angle || 0, cs = Math.cos(a), sn = Math.sin(a);
        addRing([[el.x, el.y], [el.x + el.w, el.y], [el.x + el.w, el.y + el.h], [el.x, el.y + el.h]]
          .map(([x, y]) => [cx + (x - cx) * cs - (y - cy) * sn, cy + (x - cx) * sn + (y - cy) * cs]), true);
      }
    }
    return { verts, edges };
  }
  /**
   * Quant es pot desplaçar B en el sentit negatiu de l'eix (cap a l'esquerra o amunt)
   * fins que el seu contorn toqui el d'A. Infinity si no es troben mai.
   */
  function contactGap(A, B, horiz) {
    const X = horiz ? 0 : 1, Y = horiz ? 1 : 0;
    const EPS = 1e-6;
    let best = Infinity;
    // Raig des de cada vèrtex de «from» en el sentit «dir» contra els costats de «to»
    const cast = (from, to, dir) => {
      for (const v of from.verts) {
        const py = v[Y], px = v[X];
        for (const [a, b] of to.edges) {
          const y1 = a[Y], y2 = b[Y];
          if (py < Math.min(y1, y2) - EPS || py > Math.max(y1, y2) + EPS) continue;
          let x;
          if (Math.abs(y2 - y1) < EPS) x = dir < 0 ? Math.max(a[X], b[X]) : Math.min(a[X], b[X]);
          else x = a[X] + ((py - y1) * (b[X] - a[X])) / (y2 - y1);
          const d = dir < 0 ? px - x : x - px;
          if (d > -0.01 && d < best) best = Math.max(0, d);
        }
      }
    };
    cast(B, A, -1); // B es mou cap enrere i topa amb A
    cast(A, B, 1);  // vist des d'A: avança fins a B
    return best;
  }

  function spreadSelected(mode, horiz) {
    const units = selectionUnits();
    if (mode === 'packshape') { packByShape(units, horiz); return; }
    if (units.length < (mode === 'distribute' ? 3 : 2)) {
      toast(mode === 'distribute' ? 'Per distribuir cal seleccionar 3 elements o més' : 'Per ajuntar cal seleccionar 2 elements o més');
      return;
    }
    detachOutside(selectedEls());
    const k = horiz ? 'x' : 'y', sz = horiz ? 'w' : 'h';
    const items = units.map((u) => ({ u, b: R.sceneBounds(u) }))
      .sort((a, b) => a.b[k] - b.b[k] || (a.b[k] + a.b[sz]) - (b.b[k] + b.b[sz]));
    let pos = items[0].b[k] + items[0].b[sz];
    let gap = 0;
    if (mode === 'distribute') {
      const last = items[items.length - 1].b;
      const total = items.reduce((s, it) => s + it.b[sz], 0);
      gap = (last[k] + last[sz] - items[0].b[k] - total) / (items.length - 1);
    }
    const n = mode === 'distribute' ? items.length - 1 : items.length;
    for (let i = 1; i < n; i++) {
      const it = items[i];
      const target = pos + gap;
      const d = round2(target - it.b[k]);
      if (d) for (const el of it.u) el[k] += d;
      pos = target + it.b[sz];
    }
    commit();
  }

  /**
   * Ajunta per la forma: cada element (d'esquerra a dreta o de dalt a baix) es col·loca
   * just després dels anteriors i es fa córrer cap enrere fins que el contorn toca el
   * d'algun dels ja col·locats. Així les formes encaixen (hexàgons en bresca, triangles…).
   */
  function packByShape(units, horiz) {
    if (units.length < 2) { toast('Per ajuntar cal seleccionar 2 elements o més'); return; }
    detachOutside(selectedEls());
    const k = horiz ? 'x' : 'y', sz = horiz ? 'w' : 'h';
    const items = units.map((u) => ({ u, b: R.sceneBounds(u) }))
      .sort((a, b) => a.b[k] - b.b[k] || (a.b[k] + a.b[sz]) - (b.b[k] + b.b[sz]));
    const placed = [{ out: unitOutline(items[0].u), b: items[0].b }];
    let end = items[0].b[k] + items[0].b[sz];
    for (let i = 1; i < items.length; i++) {
      const it = items[i];
      // 1) Just a continuació de tot el que ja s'ha col·locat (sense tocar-se encara)
      let d = end - it.b[k];
      const move = (dd) => { if (dd) for (const el of it.u) el[k] += dd; };
      move(d);
      // 2) Cap enrere fins que el contorn toca algun dels anteriors
      const out = unitOutline(it.u);
      let gap = Infinity;
      for (const p of placed) gap = Math.min(gap, contactGap(p.out, out, horiz));
      if (gap === Infinity) {
        // No toca cap: s'ajunta per la caixa amb l'anterior
        const prev = placed[placed.length - 1].b;
        gap = it.b[k] + d - (prev[k] + prev[sz]);
      }
      if (gap > 0.01) move(-gap);
      const nb = R.sceneBounds(it.u);
      placed.push({ out: unitOutline(it.u), b: nb });
      end = Math.max(end, nb[k] + nb[sz]);
    }
    for (const it of items) for (const el of it.u) { el.x = round2(el.x); el.y = round2(el.y); }
    commit();
  }

  function nudge(dx, dy) {
    if (!S.selected.size) return;
    detachOutside(selectedEls());
    for (const el of selectedEls()) { el.x += dx; el.y += dy; }
    commit();
  }

  function normalizeLinear(el) {
    const [px, py] = el.points[0];
    if (px || py) {
      el.x += px;
      el.y += py;
      el.points = el.points.map((p) => [p[0] - px, p[1] - py]);
    }
    bump(el);
  }

  /* =========================================================
   * Interacció amb el punter (ratolí, llapis i tàctil)
   * ========================================================= */
  const pointers = new Map();
  let drag = null;
  let spaceDown = false;
  let lastTap = { t: 0, x: 0, y: 0 };
  let lastWorldPointer = null;
  let pointerOverCanvas = false;

  function evPos(e, rect) {
    const r = rect || canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }

  function baseCursor() {
    if (spaceDown || S.tool === 'hand') return 'grab';
    switch (S.tool) {
      case 'selection': return 'default';
      case 'text': return 'text';
      case 'eraser': return ERASER_CURSOR;
      case 'bucket': return BUCKET_CURSOR;
      case 'eyedropper': return EYEDROP_CURSOR;
      default: return 'crosshair';
    }
  }
  let curCursor = '';
  function setCursor(c) {
    if (c !== curCursor) { canvas.style.cursor = c; curCursor = c; }
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('pointerenter', () => { pointerOverCanvas = true; });
  canvas.addEventListener('pointerleave', () => {
    pointerOverCanvas = false;
    if (hoverId || bindHintId || lockHoverId) { hoverId = null; bindHintId = null; lockHoverId = null; requestRender(); }
    setLinkHover(null);
  });
  // Evita els esdeveniments de ratolí simulats després d'un toc (treurien el focus de l'editor de text)
  canvas.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
  canvas.addEventListener('touchend', (e) => e.preventDefault(), { passive: false });

  function onPointerDown(e) {
    lastPointerType = e.pointerType || 'mouse';
    e.preventDefault();
    closeMenu();
    const [sx, sy] = evPos(e);
    if (pres) { presPointerDown(e, sx, sy); return; }
    if (renamingFrameId) endRenameFrame(true);
    // Clicar el llenç treu el focus dels camps (cerca, mida…), perquè les dreceres tornin a funcionar
    const ae = document.activeElement;
    if (ae && ae !== ta && ae !== document.body && /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(ae.tagName) && !ae.closest('dialog')) ae.blur();
    pointers.set(e.pointerId, { x: sx, y: sy });
    try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* res */ }
    closeCtxMenu();
    if (pointers.size === 1 && e.button === 0 && !editing) armLongPress(e); else clearLongPress();
    if (editing) {
      // Un toc fora de l'editor només confirma el text
      commitText();
      return;
    }

    if (pointers.size === 2) { cancelDrag(); startPinch(); return; }
    if (pointers.size > 2) return;

    const [wx, wy] = toWorld(sx, sy);
    // Comptagotes del selector de color: el clic agafa el color i no fa res més
    if (cpEyedrop && e.button === 0) { eyedropAt(wx, wy, 'picker'); return; }
    if (linkEditId) applyLink(true);
    // Retall d'una imatge: les nanses i l'interior retallen; un clic fora l'acaba
    if (cropSess && e.button === 0 && !spaceDown && S.tool === 'selection') {
      if (cropDown(wx, wy)) { clearLongPress(); return; }
      endCrop();
    }
    // Botonet d'enllaç: l'obre (amb l'eina de selecció)
    if (e.button === 0 && !spaceDown && S.tool === 'selection') {
      const badge = linkBadgeAt(sx, sy);
      if (badge) { clearLongPress(); setLinkHover(null); openLink(badge.el.link); return; }
    }
    if (e.button === 1 || (e.button === 0 && spaceDown) || S.tool === 'hand') {
      drag = { type: 'pan', sx, sy, vx: S.view.x, vy: S.view.y };
      setCursor('grabbing');
      return;
    }
    if (e.button !== 0) return;

    const now = performance.now();
    const near = Math.hypot(sx - lastTap.x, sy - lastTap.y) < (lastPointerType === 'mouse' ? 6 : 24);
    const isDouble = now - lastTap.t < 420 && near;
    lastTap = isDouble ? { t: 0, x: 0, y: 0 } : { t: now, x: sx, y: sy };

    switch (S.tool) {
      case 'selection':
        downSelection(e, wx, wy, sx, sy, isDouble);
        break;
      case 'eraser':
        drag = { type: 'erase', lx: wx, ly: wy };
        eraseAt(wx, wy);
        break;
      case 'bucket':
        if (e.altKey) { eyedropAt(wx, wy, 'bucket'); break; }
        drag = { type: 'paint', lx: wx, ly: wy, origs: new Map(), reason: null };
        paintAt(wx, wy);
        break;
      case 'eyedropper':
        eyedropAt(wx, wy, 'tool');
        break;
      case 'text': {
        const hit = hitTest(wx, wy);
        if (hit && (hit.type === 'text' || hit.type === 'note')) startEditText(hit, false);
        else createTextAt(wx, wy);
        drag = { type: 'focus' };
        break;
      }
      default:
        if (CREATE_TOOLS.has(S.tool)) startCreate(S.tool, wx, wy, e);
    }
    requestRender();
  }

  function downSelection(e, wx, wy, sx, sy, isDouble) {
    const lin = singleLinear();
    if (lin) {
      const h = linearHandleAt(lin, sx, sy);
      if (h) {
        if (isDouble && !h.mid && lin.points.length > 2 && !isElbow(lin)) {
          lin.points.splice(h.index, 1);
          normalizeLinear(lin);
          commit();
          return;
        }
        const orig = { x: lin.x, y: lin.y, points: lin.points.map((p) => p.slice()), startBinding: lin.startBinding, endBinding: lin.endBinding };
        let index = h.index;
        if (h.mid) {
          const a = lin.points[index], b = lin.points[index + 1];
          lin.points.splice(index + 1, 0, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
          index += 1;
          bump(lin);
        }
        // Un extrem que s'arrossega es desenganxa; es torna a enganxar si es deixa sobre un element
        const bindKey = h.mid ? null : index === 0 ? 'startBinding' : index === lin.points.length - 1 ? 'endBinding' : null;
        if (bindKey) delete lin[bindKey];
        drag = { type: 'point', el: lin, index, orig, bindKey };
        return;
      }
    }
    const handle = handleAt(sx, sy);
    if (handle) {
      if (handle.id === 'rot') startRotate(wx, wy);
      else startResize(handle.id);
      return;
    }

    const hit = hitTest(wx, wy);
    // Clic fora del grup que s'edita: se'n surt
    if (S.editingGroup && (!hit || !groupsOf(hit).includes(S.editingGroup))) S.editingGroup = null;
    if (isDouble) {
      // Doble clic sobre un grup: s'hi entra i se selecciona l'element (o subgrup) de sota
      const tg = hit && targetGroup(hit);
      if (tg) {
        S.editingGroup = tg;
        setSelection(unitIdsFor(hit));
        return;
      }
      if (hit && (hit.type === 'text' || hit.type === 'note')) { startEditText(hit, false); drag = { type: 'focus' }; return; }
      if (hit && hit.type === 'frame') { setSelection([hit.id]); startRenameFrame(hit); drag = { type: 'focus' }; return; }
      if (hit && hit.type === 'image') { startCrop(hit); return; }
      // Doble clic sobre una forma (o al seu interior, encara que no tingui fons): text centrat
      const shape = hit && SHAPES.has(hit.type) ? hit
        : !hit ? S.elements.slice().reverse().find((el) => SHAPES.has(el.type) && insideShape(el, wx, wy)) : null;
      if (shape) {
        const b = R.getBounds(shape);
        createTextAt(b.x + b.w / 2, b.y + b.h / 2, 'center', shape.angle || 0);
        drag = { type: 'focus' };
        return;
      }
      if (!hit || hit.type !== 'image') { createTextAt(wx, wy); drag = { type: 'focus' }; return; }
    }
    if (e.shiftKey) {
      if (hit) {
        const s = new Set(S.selected);
        const unit = unitIdsFor(hit);
        if (s.has(hit.id)) unit.forEach((id) => s.delete(id)); else unit.forEach((id) => s.add(id));
        setSelection(Array.from(s));
        if (S.selected.has(hit.id)) startMove(wx, wy, e.altKey);
      } else {
        drag = { type: 'marquee', x0: wx, y0: wy, x1: wx, y1: wy, base: Array.from(S.selected) };
      }
      return;
    }
    if (hit) {
      if (!S.selected.has(hit.id)) setSelection(unitIdsFor(hit));
      startMove(wx, wy, e.altKey);
      return;
    }
    if (S.selected.size && inBox(wx, wy, selectionBounds(), 6 / S.view.zoom)) {
      startMove(wx, wy, e.altKey);
      return;
    }
    setSelection([]);
    drag = { type: 'marquee', x0: wx, y0: wy, x1: wx, y1: wy, base: [], locked: lockedAt(wx, wy) };
  }

  function onPointerMove(e) {
    const rect = canvas.getBoundingClientRect();
    const [sx, sy] = evPos(e, rect);
    if (pres) { presPointerMove(e, sx, sy); return; }
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: sx, y: sy });
    moveLongPress(e);
    const [wx, wy] = toWorld(sx, sy);
    lastWorldPointer = [wx, wy];
    if (!drag) {
      if (e.pointerType === 'mouse') updateHoverCursor(sx, sy, wx, wy);
      return;
    }
    switch (drag.type) {
      case 'pinch': if (pointers.size >= 2) movePinch(); return;
      case 'pan':
        S.view.x = drag.vx + (sx - drag.sx);
        S.view.y = drag.vy + (sy - drag.sy);
        afterViewChange();
        return;
      case 'create': moveCreate(e, wx, wy); break;
      case 'freedraw': moveFreedraw(e, rect); break;
      case 'move': moveSelection(wx, wy); refreshBindings(drag.origs); break;
      case 'resize': moveResize(wx, wy, e.shiftKey); refreshBindings(drag.origs); break;
      case 'rotate': moveRotate(wx, wy, e.shiftKey); refreshBindings(drag.origs); break;
      case 'crop': cropMove(wx, wy, e.shiftKey); break;
      case 'point': movePoint(wx, wy, e.shiftKey, noBind(e)); break;
      case 'marquee': drag.x1 = wx; drag.y1 = wy; updateMarquee(); break;
      case 'erase': eraseAlong(wx, wy); break;
      case 'paint': paintAlong(wx, wy); break;
    }
    requestRender();
  }

  function onPointerUp(e) {
    pointers.delete(e.pointerId);
    clearLongPress();
    if (pres) { presPointerUp(e, ...evPos(e)); return; }
    if (!drag) {
      if (editing) ta.focus({ preventScroll: true });
      return;
    }
    if (drag.type === 'pinch') {
      if (pointers.size === 0) drag = null;
      return;
    }
    const d = drag;
    drag = null;
    switch (d.type) {
      case 'pan': setCursor(baseCursor()); break;
      case 'create': finishCreate(d); break;
      case 'freedraw': commit(); break;
      case 'move': if (d.moved) commit(); break;
      case 'resize': commit(); break;
      case 'rotate': commit(); break;
      case 'crop': break;
      case 'point': normalizeLinear(d.el); commit(); break;
      case 'erase': finishErase(); break;
      case 'paint': finishPaint(d); break;
      case 'marquee':
        if (d.locked && !lockTipShown && Math.hypot(d.x1 - d.x0, d.y1 - d.y0) * S.view.zoom < 6) {
          lockTipShown = true;
          toast('Aquest element està bloquejat. Per desbloquejar-lo, clic dret (o toc llarg) a sobre.', 4500);
        }
        break;
    }
    if (editing) ta.focus({ preventScroll: true });
    updateUI();
    requestRender();
  }

  function cancelDrag() {
    if (!drag) return;
    const d = drag;
    drag = null;
    if (d.type === 'create' || d.type === 'freedraw') removeIds([d.el.id]);
    else if (d.type === 'move') {
      if (d.dupIds) { removeIds(d.dupIds); S.selected = new Set(d.prevSel); }
      else for (const [id, o] of d.origs) { const el = byId(id); if (el) { el.x = o.x; el.y = o.y; } }
      if (d.detached) reattach(d.detached);
    } else if (d.type === 'resize' || d.type === 'rotate') {
      for (const [id, o] of d.origs) {
        const i = S.elements.findIndex((e) => e.id === id);
        if (i >= 0) S.elements[i] = o;
      }
    } else if (d.type === 'point') {
      Object.assign(d.el, d.orig);
      bump(d.el);
    } else if (d.type === 'erase') erasing.clear();
    else if (d.type === 'paint') {
      for (const [id, o] of d.origs) { const el = byId(id); if (el) { Object.assign(el, o); bump(el); } }
    }
    refreshBindings();
    updateUI();
    requestRender();
  }

  function updateHoverCursor(sx, sy, wx, wy) {
    if (spaceDown || S.tool === 'hand') return setCursor('grab');
    if (cropSess && S.tool === 'selection') return setCursor(cropCursor(wx, wy));
    if (cpEyedrop || S.tool === 'bucket' || S.tool === 'eyedropper') {
      // Ressalta l'element que es pintarà o del qual s'agafarà el color
      const t = bucketHit(wx, wy);
      const id = t && !(t.locked && S.tool === 'bucket' && !cpEyedrop) ? t.id : null;
      if (id !== hoverId) { hoverId = id; requestRender(); }
      return setCursor(cpEyedrop ? EYEDROP_CURSOR : baseCursor());
    }
    if (S.tool === 'arrow' || S.tool === 'line') {
      const c = bindCandidate(wx, wy);
      const id = c ? c.id : null;
      if (id !== bindHintId) { bindHintId = id; requestRender(); }
      return setCursor(baseCursor());
    }
    if (S.tool !== 'selection') { setLinkHover(null); return setCursor(baseCursor()); }
    const badge = linkBadgeAt(sx, sy);
    setLinkHover(badge);
    if (badge) return setCursor('pointer');
    const lin = singleLinear();
    if (lin && linearHandleAt(lin, sx, sy)) return setCursor('pointer');
    const h = handleAt(sx, sy);
    if (h) return setCursor(handleCursor(h));
    const lk = h || drag ? null : lockedAt(wx, wy);
    const lid = lk && !(S.selected.size && inBox(wx, wy, selectionBounds(), 6 / S.view.zoom)) ? lk.id : null;
    if (lid !== lockHoverId) { lockHoverId = lid; requestRender(); }
    if (hitTest(wx, wy) || (S.selected.size && inBox(wx, wy, selectionBounds(), 6 / S.view.zoom))) return setCursor('move');
    setCursor('default');
  }

  /* --- Pessic (dos dits) --- */
  function startPinch() {
    const [a, b] = Array.from(pointers.values());
    drag = {
      type: 'pinch',
      d0: Math.hypot(a.x - b.x, a.y - b.y) || 1,
      mx: (a.x + b.x) / 2,
      my: (a.y + b.y) / 2,
      view: Object.assign({}, S.view),
    };
  }
  function movePinch() {
    const [a, b] = Array.from(pointers.values());
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    const v = drag.view;
    const z = clamp((v.zoom * d) / drag.d0, MIN_ZOOM, MAX_ZOOM);
    const wx = (drag.mx - v.x) / v.zoom, wy = (drag.my - v.y) / v.zoom;
    S.view.zoom = z;
    S.view.x = mx - wx * z;
    S.view.y = my - wy * z;
    afterViewChange();
  }

  /* --- Creació d'elements --- */
  function startCreate(type, wx, wy, e) {
    setSelection([]);
    if (type === 'freedraw') {
      const el = newElement('freedraw', round2(wx), round2(wy), { points: [[0, 0]] });
      S.elements.push(el);
      drag = { type: 'freedraw', el };
      return;
    }
    if (type === 'text') return;
    const [x, y] = snapPt(wx, wy);
    const extra = LINEAR.has(type)
      ? { points: [[0, 0], [0, 0]], arrowheads: type === 'arrow' ? S.style.arrowheads : 'none', arrowType: S.style.arrowType === 'elbow' ? 'elbow' : 'straight' }
      : {};
    if (type === 'monotile') { type = 'polygon'; extra.tile = S.style.tile; }
    const el = newElement(type, x, y, extra);
    S.elements.push(el);
    drag = { type: 'create', el, x0: x, y0: y };
    if (LINEAR.has(type) && !noBind(e)) {
      // Si es comença sobre un element (o molt a prop), l'inici s'hi enganxa
      const t = bindCandidate(wx, wy, new Set([el.id]));
      if (t) el.startBinding = makeBinding(t, wx, wy);
    }
  }

  function moveCreate(e, wx, wy) {
    const el = drag.el;
    const [x, y] = snapPt(wx, wy);
    if (LINEAR.has(el.type)) {
      let dx = x - drag.x0, dy = y - drag.y0;
      if (e.shiftKey) {
        const step = Math.PI / 12;
        const a = Math.round(Math.atan2(dy, dx) / step) * step;
        const l = Math.hypot(dx, dy);
        dx = Math.cos(a) * l;
        dy = Math.sin(a) * l;
      }
      // Punt final en coordenades del món (l'inici es pot haver mogut cap a la vora d'un element)
      el.points[isElbow(el) ? el.points.length - 1 : 1] = [round2(drag.x0 + dx - el.x), round2(drag.y0 + dy - el.y)];
      const exclude = new Set([el.id]);
      if (el.startBinding) exclude.add(el.startBinding.id);
      const t = noBind(e) ? null : bindCandidate(x, y, exclude);
      if (t) el.endBinding = makeBinding(t, x, y);
      else delete el.endBinding;
      refreshArrow(el, elementMap());
    } else {
      let w = x - drag.x0, h = y - drag.y0;
      if (e.shiftKey && el.tile) {
        // Monotesel·la: les proporcions naturals de la peça
        const k = MT.aspect(el.tile);
        if (Math.abs(h) > Math.abs(w) * k) w = (w < 0 ? -1 : 1) * Math.abs(h) / k;
        else h = (h < 0 ? -1 : 1) * Math.abs(w) * k;
      } else if (e.shiftKey) {
        const s = Math.max(Math.abs(w), Math.abs(h));
        w = (w < 0 ? -1 : 1) * s;
        h = (h < 0 ? -1 : 1) * s;
      }
      el.x = Math.min(drag.x0, drag.x0 + w);
      el.y = Math.min(drag.y0, drag.y0 + h);
      el.w = Math.abs(w);
      el.h = Math.abs(h);
    }
    bump(el);
  }

  function moveFreedraw(e, rect) {
    const el = drag.el;
    const evs = (e.getCoalescedEvents && e.getCoalescedEvents()) || [];
    const list = evs.length ? evs : [e];
    const minD = 0.8 / S.view.zoom;
    for (const ce of list) {
      const [wx, wy] = toWorld(...evPos(ce, rect));
      const last = el.points[el.points.length - 1];
      const px = wx - el.x, py = wy - el.y;
      if (Math.hypot(px - last[0], py - last[1]) >= minD) el.points.push([round2(px), round2(py)]);
    }
    bump(el);
  }

  function finishCreate(d) {
    const el = d.el;
    if (el.type === 'frame') {
      // Amb un clic, un marc 16:9 centrat al punt
      if (Math.max(el.w, el.h) * S.view.zoom < 8) {
        el.w = FRAME_W;
        el.h = FRAME_H;
        el.x = snapV(d.x0 - FRAME_W / 2);
        el.y = snapV(d.y0 - FRAME_H / 2);
      } else {
        el.w = Math.max(20, el.w);
        el.h = Math.max(20, el.h);
      }
      bump(el);
      if (!S.locked) setTool('selection');
      setSelection([el.id]);
      commit();
      return;
    }
    if (el.type === 'note') {
      // Amb un clic, un pòsit de mida estàndard centrat al punt; arrossegant, la mida triada
      if (Math.max(el.w, el.h) * S.view.zoom < 8) {
        el.w = el.h = NOTE_SIZE;
        el.x = snapV(d.x0 - NOTE_SIZE / 2);
        el.y = snapV(d.y0 - NOTE_SIZE / 2);
      } else {
        el.w = Math.max(NOTE_MIN, el.w);
        el.h = Math.max(NOTE_MIN, el.h);
      }
      bump(el);
      if (!S.locked) setTool('selection');
      startEditText(el, true);
      return;
    }
    if (el.tile && Math.max(el.w, el.h) * S.view.zoom < 8) {
      // Amb un clic, una peça de mida estàndard i proporcions naturals, centrada al punt
      el.w = TILE_W;
      el.h = round2(TILE_W * MT.aspect(el.tile));
      el.x = snapV(d.x0 - el.w / 2);
      el.y = snapV(d.y0 - el.h / 2);
      bump(el);
    }
    const b = R.getBounds(el);
    if (Math.max(b.w, b.h) * S.view.zoom < 4) {
      removeIds([el.id]);
      requestRender();
      return;
    }
    if (S.locked) { commit(); return; }
    setTool('selection');
    setSelection([el.id]);
    commit();
  }

  /* --- Moure --- */
  function startMove(wx, wy, alt) {
    const sel = selectedEls();
    // Els marcs s'enduen el que tenen a dins
    const moving = alt ? sel : withFrameChildren(sel).filter((el) => !el.locked);
    drag = {
      type: 'move', x0: wx, y0: wy, moved: false, alt,
      box: selectionBounds(),
      origs: new Map(moving.map((el) => [el.id, { x: el.x, y: el.y }])),
    };
  }
  function moveSelection(wx, wy) {
    let dx = wx - drag.x0, dy = wy - drag.y0;
    if (!drag.moved) {
      if (Math.hypot(dx, dy) * S.view.zoom < 3) return;
      drag.moved = true;
      // Les fletxes que es mouen sense l'element on estan enganxades se'n desenganxen
      if (!drag.alt) drag.detached = detachOutside(Array.from(drag.origs.keys()).map(byId).filter(Boolean));
      if (drag.alt) {
        // Alt + arrossegar: duplica i mou la còpia
        const sel = selectedEls();
        const clones = sel.map((el) => { const c = cloneEl(el); c.id = uid(); c.seed = randSeed(); return c; });
        remapGroups(clones, true);
        remapBindings(clones, new Map(sel.map((el, i) => [el.id, clones[i].id])));
        drag.prevSel = sel.map((el) => el.id);
        drag.dupIds = clones.map((c) => c.id);
        S.elements.push(...clones);
        S.selected = new Set(drag.dupIds);
        drag.origs = new Map(clones.map((c) => [c.id, { x: c.x, y: c.y }]));
        detachOutside(clones);
      }
    }
    if (S.grid) {
      dx = snapV(drag.box.x + dx) - drag.box.x;
      dy = snapV(drag.box.y + dy) - drag.box.y;
    }
    for (const [id, o] of drag.origs) {
      const el = byId(id);
      if (el) { el.x = o.x + dx; el.y = o.y + dy; }
    }
  }

  /* --- Canviar la mida --- */
  function startResize(handle) {
    const sel = selectedEls();
    drag = {
      type: 'resize', handle, box: selectionBounds(),
      origs: new Map(sel.map((el) => [el.id, cloneEl(el)])),
      single: sel.length === 1 ? sel[0].type : null,
      rotated: sel.some((el) => el.angle),
    };
    detachOutside(sel);
  }

  function moveResize(wx, wy, shift) {
    if (drag.origs.size === 1 && drag.rotated) { resizeRotated(wx, wy, shift); return; }
    const h = drag.handle;
    const b = drag.box;
    [wx, wy] = snapPt(wx, wy);
    let x1 = b.x, y1 = b.y;
    const x2 = b.x + b.w, y2 = b.y + b.h;
    let nx2 = x2, ny2 = y2;
    if (h.includes('w')) x1 = wx;
    if (h.includes('e')) nx2 = wx;
    if (h.includes('n')) y1 = wy;
    if (h.includes('s')) ny2 = wy;
    let nw = nx2 - x1, nh = ny2 - y1;
    // Amb elements girats dins la selecció, l'escala ha de ser uniforme per no deformar-los
    const keep = drag.single === 'text' ? true : drag.single === 'image' ? !shift : drag.rotated ? true : shift;
    if (keep && b.w > 0 && b.h > 0) {
      const ratio = b.w / b.h;
      if (h.length === 2) {
        if (Math.abs(nw) / b.w > Math.abs(nh) / b.h) nh = (nh < 0 ? -1 : 1) * Math.abs(nw) / ratio;
        else nw = (nw < 0 ? -1 : 1) * Math.abs(nh) * ratio;
        x1 = h.includes('w') ? x2 - nw : b.x;
        y1 = h.includes('n') ? y2 - nh : b.y;
      } else if (h === 'n' || h === 's') {
        nw = Math.abs(nh) * ratio;
        x1 = b.x + (b.w - nw) / 2;
      } else {
        nh = Math.abs(nw) / ratio;
        y1 = b.y + (b.h - nh) / 2;
      }
    }
    const sx = b.w ? nw / b.w : 1;
    const sy = b.h ? nh / b.h : 1;
    for (const [id, o] of drag.origs) {
      const el = byId(id);
      if (el) applyScale(el, o, b, x1, y1, sx, sy);
    }
  }

  function applyScale(el, o, b, x1, y1, sx, sy) {
    const mapX = (x) => x1 + (x - b.x) * sx;
    const mapY = (y) => y1 + (y - b.y) * sy;
    if (o.type === 'image') {
      el.flipX = sx < 0 ? !o.flipX : !!o.flipX;
      el.flipY = sy < 0 ? !o.flipY : !!o.flipY;
    }
    if (o.tile) {
      if (sx < 0) el.tfx = !o.tfx; else el.tfx = !!o.tfx;
      if (sy < 0) el.tfy = !o.tfy; else el.tfy = !!o.tfy;
      if (!el.tfx) delete el.tfx;
      if (!el.tfy) delete el.tfy;
    } else if (o.sideStrokes) {
      let l = o.sideStrokes;
      if (sx < 0) l = mirrorSideList(el, l, true);
      if (sy < 0) l = mirrorSideList(el, l, false);
      el.sideStrokes = l;
    }
    if (o.type === 'path') {
      let p = o.polys;
      if (sx < 0) p = mirrorPolys(p, true);
      if (sy < 0) p = mirrorPolys(p, false);
      el.polys = p;
    }
    if (o.angle) {
      // Element girat: s'escala la mida i es mou el centre (una reflexió inverteix l'angle)
      let ang = o.angle;
      if (sx < 0) ang = -ang;
      if (sy < 0) ang = -ang;
      el.angle = normAngle(ang);
      const ncx = mapX(o.x + o.w / 2), ncy = mapY(o.y + o.h / 2);
      if (o.type === 'text') {
        el.fontSize = clamp(round2(o.fontSize * Math.abs(sy || sx)), 4, 1000);
        measureTextEl(el);
      } else {
        el.w = o.w * Math.abs(sx);
        el.h = o.h * Math.abs(sy);
      }
      el.x = ncx - el.w / 2;
      el.y = ncy - el.h / 2;
      bump(el);
      return;
    }
    if (LINEAR.has(el.type) || el.type === 'freedraw') {
      el.x = mapX(o.x);
      el.y = mapY(o.y);
      el.points = o.points.map((p) => [round2(p[0] * sx), round2(p[1] * sy)]);
    } else if (el.type === 'text') {
      const s = drag && drag.single === 'text' ? Math.abs(sy || sx) : Math.sqrt(Math.abs(sx * sy)) || 1;
      el.fontSize = clamp(round2(o.fontSize * s), 4, 1000);
      measureTextEl(el);
      const nx = mapX(o.x), ny = mapY(o.y);
      el.x = sx < 0 ? nx - el.w : nx;
      el.y = sy < 0 ? ny - el.h : ny;
    } else {
      const ax = mapX(o.x), bx = mapX(o.x + o.w), ay = mapY(o.y), by = mapY(o.y + o.h);
      el.x = Math.min(ax, bx);
      el.y = Math.min(ay, by);
      el.w = Math.abs(bx - ax);
      el.h = Math.abs(by - ay);
    }
    bump(el);
  }

  /** Canviar la mida d'un sol element girat: es treballa en el sistema de l'element. */
  function resizeRotated(wx, wy, shift) {
    const [id, o] = drag.origs.entries().next().value;
    const el = byId(id);
    if (!el) return;
    const h = drag.handle;
    const a = o.angle;
    const cx = o.x + o.w / 2, cy = o.y + o.h / 2;
    const [lx, ly] = rotPt(wx, wy, cx, cy, -a);
    const px = lx - o.x, py = ly - o.y;
    let nw = o.w, nh = o.h;
    if (h.includes('e')) nw = px;
    if (h.includes('w')) nw = o.w - px;
    if (h.includes('s')) nh = py;
    if (h.includes('n')) nh = o.h - py;
    nw = Math.max(nw, 1);
    nh = Math.max(nh, 1);
    const keep = o.type === 'text' ? true : o.type === 'image' ? !shift : shift;
    if (keep && o.w > 0 && o.h > 0) {
      const ratio = o.w / o.h;
      if (h.length === 2) {
        if (nw / o.w > nh / o.h) nh = nw / ratio;
        else nw = nh * ratio;
      } else if (h === 'n' || h === 's') nw = nh * ratio;
      else nh = nw / ratio;
    }
    if (o.type === 'text') {
      el.fontSize = clamp(round2(o.fontSize * (nh / o.h)), 4, 1000);
      measureTextEl(el);
      nw = el.w;
      nh = el.h;
    }
    // La vora o cantonada oposada a la nansa queda fixa
    const x1 = h.includes('w') ? o.w - nw : h.includes('e') ? 0 : (o.w - nw) / 2;
    const y1 = h.includes('n') ? o.h - nh : h.includes('s') ? 0 : (o.h - nh) / 2;
    const [ncx, ncy] = rotPt(o.x + x1 + nw / 2, o.y + y1 + nh / 2, cx, cy, a);
    el.w = nw;
    el.h = nh;
    el.x = ncx - nw / 2;
    el.y = ncy - nh / 2;
    bump(el);
  }

  /* --- Girar i invertir --- */
  function rotationCenter(sel) {
    if (sel.length === 1) return R.elCenter(sel[0]);
    const b = R.sceneBounds(sel);
    return [b.x + b.w / 2, b.y + b.h / 2];
  }

  /** Gira els elements (a partir de les còpies originals) un angle d al voltant de (cx, cy). */
  function rotateEls(origs, cx, cy, d) {
    for (const [id, o] of origs) {
      const el = byId(id);
      if (!el) continue;
      if (LINEAR.has(o.type) || o.type === 'freedraw') {
        const wp = o.points.map((p) => rotPt(o.x + p[0], o.y + p[1], cx, cy, d));
        el.x = wp[0][0];
        el.y = wp[0][1];
        el.points = wp.map((q) => [round2(q[0] - el.x), round2(q[1] - el.y)]);
      } else {
        const [nx, ny] = rotPt(o.x + o.w / 2, o.y + o.h / 2, cx, cy, d);
        el.x = nx - o.w / 2;
        el.y = ny - o.h / 2;
        el.angle = normAngle((o.angle || 0) + d);
      }
      bump(el);
    }
  }

  function startRotate(wx, wy) {
    const sel = selectedEls();
    const [cx, cy] = rotationCenter(sel);
    drag = {
      type: 'rotate', cx, cy,
      a0: Math.atan2(wy - cy, wx - cx),
      base: sel.length === 1 ? sel[0].angle || 0 : 0,
      origs: new Map(sel.map((el) => [el.id, cloneEl(el)])),
      label: null,
    };
    detachOutside(sel);
  }

  function moveRotate(wx, wy, shift) {
    let target = drag.base + Math.atan2(wy - drag.cy, wx - drag.cx) - drag.a0;
    if (shift) {
      // Maj: passos de 15°
      const step = Math.PI / 12;
      target = Math.round(target / step) * step;
    } else {
      // Petit imant als angles rectes
      const right = Math.round(target / (Math.PI / 2)) * (Math.PI / 2);
      if (Math.abs(target - right) < 0.04) target = right;
    }
    rotateEls(drag.origs, drag.cx, drag.cy, target - drag.base);
    drag.label = Math.round((normAngle(target) * 180) / Math.PI) % 360;
    [drag.lsx, drag.lsy] = toScreen(wx, wy);
  }

  function rotateSelectedBy(d) {
    if (editing) commitText();
    const sel = selectedEls();
    if (!sel.length) return;
    if (sel.some(isFrame)) { toast('Els marcs no es poden girar'); return; }
    const [cx, cy] = rotationCenter(sel);
    detachOutside(sel);
    rotateEls(new Map(sel.map((el) => [el.id, cloneEl(el)])), cx, cy, d);
    commit();
  }

  /* =========================================================
   * Retallar imatges (retall rectangular per qualsevol costat)
   * El retall es desa a la imatge com a fraccions de la imatge original (crop: {x, y, w, h})
   * i es pot tornar a ajustar o restablir. La resta d'elements es converteixen primer en imatge.
   * ========================================================= */
  const cropBar = $('#crop-bar');
  let cropTipShown = false;
  /** Fraccions «a la pantalla» (amb els miralls aplicats) ↔ fraccions de la imatge original. */
  function cropFlip(r, el) {
    return { x: el.flipX ? 1 - r.x - r.w : r.x, y: el.flipY ? 1 - r.y - r.h : r.y, w: r.w, h: r.h };
  }
  function startCrop(el) {
    if (!el || el.type !== 'image' || el.locked) return;
    if (editing) commitText();
    closeCtxMenu();
    if (cropSess && cropSess.id === el.id) return;
    if (cropSess) endCrop();
    if (!files[el.fileId]) { toast('Aquesta imatge no està disponible i no es pot retallar'); return; }
    if (S.editingGroup && !groupsOf(el).includes(S.editingGroup)) S.editingGroup = null;
    setSelection([el.id]);
    const d = cropFlip(el.crop || { x: 0, y: 0, w: 1, h: 1 }, el);
    const gw = el.w / d.w, gh = el.h / d.h;
    cropSess = {
      id: el.id,
      G: { x: el.x - d.x * gw, y: el.y - d.y * gh, w: gw, h: gh },
      P: [el.x + el.w / 2, el.y + el.h / 2],
      angle: el.angle || 0,
      d,
      orig: JSON.stringify([el.x, el.y, el.w, el.h, el.crop || null]),
    };
    detachOutside([el]);
    cropBar.hidden = false;
    placeCropBar();
    updateProps();
    requestRender();
    if (!cropTipShown) {
      cropTipShown = true;
      toast('Arrossega les vores o les cantonades per retallar (amb Maj, mantens les proporcions). Retorn o Esc per acabar.', 5000);
    }
  }
  function applyCrop(d) {
    const s = cropSess, el = s && byId(s.id);
    if (!el) { cropSess = null; return; }
    s.d = d;
    const G = s.G;
    const lc = [G.x + (d.x + d.w / 2) * G.w, G.y + (d.y + d.h / 2) * G.h];
    const [wx, wy] = rotPt(lc[0], lc[1], s.P[0], s.P[1], s.angle);
    el.w = d.w * G.w;
    el.h = d.h * G.h;
    el.x = wx - el.w / 2;
    el.y = wy - el.h / 2;
    const c = cropFlip(d, el);
    if (c.x < 1e-6 && c.y < 1e-6 && c.w > 1 - 1e-6 && c.h > 1 - 1e-6) delete el.crop;
    else el.crop = c;
    bump(el);
    refreshBindings(new Set([el.id]));
    requestRender();
  }
  function endCrop() {
    const s = cropSess;
    if (!s) return;
    cropSess = null;
    if (drag && drag.type === 'crop') drag = null;
    cropBar.hidden = true;
    const el = byId(s.id);
    if (el && JSON.stringify([el.x, el.y, el.w, el.h, el.crop || null]) !== s.orig) {
      el.x = round2(el.x); el.y = round2(el.y); el.w = round2(el.w); el.h = round2(el.h);
      bump(el);
      commit();
    }
    updateProps();
    requestRender();
  }
  /** Punt del món → espai de la imatge sencera sense girar. */
  const cropLocal = (wx, wy) => rotPt(wx, wy, cropSess.P[0], cropSess.P[1], -cropSess.angle);
  function cropRect() {
    const { G, d } = cropSess;
    return { x: G.x + d.x * G.w, y: G.y + d.y * G.h, w: d.w * G.w, h: d.h * G.h };
  }
  /** Nansa del retall sota el punt (n, s, e, w o combinacions), 'move' a dins de la imatge o null. */
  function cropHandleAt(wx, wy, tolPx) {
    const [gx, gy] = cropLocal(wx, wy);
    const r = cropRect(), G = cropSess.G;
    const tol = tolPx / S.view.zoom;
    const inY = gy > r.y - tol && gy < r.y + r.h + tol, inX = gx > r.x - tol && gx < r.x + r.w + tol;
    let h = '';
    if (inX && Math.abs(gy - r.y) < tol) h += 'n';
    else if (inX && Math.abs(gy - (r.y + r.h)) < tol) h += 's';
    if (inY && Math.abs(gx - r.x) < tol) h += 'w';
    else if (inY && Math.abs(gx - (r.x + r.w)) < tol) h += 'e';
    if (h) return { mode: h, g: [gx, gy] };
    return gx >= G.x && gx <= G.x + G.w && gy >= G.y && gy <= G.y + G.h ? { mode: 'move', g: [gx, gy] } : null;
  }
  function cropDown(wx, wy) {
    const h = cropHandleAt(wx, wy, touchy() ? 18 : 9);
    if (!h) return false;
    drag = { type: 'crop', mode: h.mode, g0: h.g, d0: Object.assign({}, cropSess.d) };
    return true;
  }
  function cropMove(wx, wy, shift) {
    const s = cropSess;
    if (!s) return;
    const G = s.G, d0 = drag.d0;
    const [gx, gy] = cropLocal(wx, wy);
    const dx = (gx - drag.g0[0]) / G.w, dy = (gy - drag.g0[1]) / G.h;
    const minW = Math.min(d0.w, 12 / S.view.zoom / G.w), minH = Math.min(d0.h, 12 / S.view.zoom / G.h);
    const m = drag.mode;
    if (m === 'move') {
      // Es mou la finestra del retall sobre la imatge
      applyCrop({ x: clamp(d0.x + dx, 0, 1 - d0.w), y: clamp(d0.y + dy, 0, 1 - d0.h), w: d0.w, h: d0.h });
      return;
    }
    let x1 = d0.x, y1 = d0.y, x2 = d0.x + d0.w, y2 = d0.y + d0.h;
    if (m.includes('w')) x1 = clamp(d0.x + dx, 0, x2 - minW);
    if (m.includes('e')) x2 = clamp(x2 + dx, x1 + minW, 1);
    if (m.includes('n')) y1 = clamp(d0.y + dy, 0, y2 - minH);
    if (m.includes('s')) y2 = clamp(y2 + dy, y1 + minH, 1);
    if (shift && m.length === 2) {
      // Maj a les cantonades: les mateixes proporcions que abans d'arrossegar
      const ratio = (d0.w * G.w) / (d0.h * G.h);
      let wpx = (x2 - x1) * G.w, hpx = (y2 - y1) * G.h;
      if (wpx / hpx > ratio) wpx = hpx * ratio; else hpx = wpx / ratio;
      const maxW = (m.includes('w') ? x2 : 1 - x1) * G.w, maxH = (m.includes('n') ? y2 : 1 - y1) * G.h;
      const k = Math.min(1, maxW / wpx, maxH / hpx);
      wpx *= k;
      hpx *= k;
      if (m.includes('w')) x1 = x2 - wpx / G.w; else x2 = x1 + wpx / G.w;
      if (m.includes('n')) y1 = y2 - hpx / G.h; else y2 = y1 + hpx / G.h;
    }
    applyCrop({ x: x1, y: y1, w: x2 - x1, h: y2 - y1 });
  }
  /** Cursor sobre les nanses del retall. */
  function cropCursor(wx, wy) {
    const h = cropHandleAt(wx, wy, 9);
    if (!h) return 'default';
    if (h.mode === 'move') return 'move';
    return handleCursor({ id: h.mode, angle: cropSess.angle });
  }
  /** «Retalla»: una imatge entra directament al mode de retall; la resta, primer es converteix en imatge. */
  async function cropSelected() {
    if (editing) commitText();
    closeCtxMenu();
    const sel = selectedEls();
    if (!sel.length) return;
    if (sel.length === 1 && sel[0].type === 'image') { startCrop(sel[0]); return; }
    if (sel.some((el) => el.type === 'frame')) { toast('Els marcs no es poden retallar'); return; }
    await rasterizeSelected();
    const img = selectedEls();
    if (img.length === 1 && img[0].type === 'image') {
      startCrop(img[0]);
      toast('S\'ha convertit en imatge per poder-la retallar (Ctrl+Z ho desfà). Arrossega les vores per retallar.', 5000);
    }
  }
  function resetCropSelected() {
    closeCtxMenu();
    if (cropSess) { applyCrop({ x: 0, y: 0, w: 1, h: 1 }); return; }
    const sel = selectedEls();
    if (sel.length !== 1 || sel[0].type !== 'image' || !sel[0].crop) return;
    startCrop(sel[0]);
    applyCrop({ x: 0, y: 0, w: 1, h: 1 });
    endCrop();
  }
  function placeCropBar() {
    if (cropBar.hidden) return;
    const ar = app.getBoundingClientRect();
    const tb = toolbar.getBoundingClientRect();
    const atTop = tb.top - ar.top < H / 2;
    const bh = cropBar.offsetHeight, bw = cropBar.offsetWidth;
    cropBar.style.top = Math.round(atTop ? tb.bottom - ar.top + 8 : tb.top - ar.top - bh - 8) + 'px';
    cropBar.style.left = Math.round(clamp(W / 2 - bw / 2, 8, Math.max(8, W - bw - 8))) + 'px';
  }
  cropBar.addEventListener('click', (e) => {
    const b = e.target.closest('[data-crop]');
    if (!b) return;
    if (b.dataset.crop === 'reset') applyCrop({ x: 0, y: 0, w: 1, h: 1 });
    else endCrop();
  });
  function drawCropOverlay(th) {
    const s = cropSess, el = byId(s.id);
    if (!el) return;
    const z = S.view.zoom;
    const G = s.G, r = cropRect();
    ctx.save();
    ctx.translate(S.view.x, S.view.y);
    ctx.scale(z, z);
    ctx.translate(s.P[0], s.P[1]);
    ctx.rotate(s.angle);
    ctx.translate(-s.P[0], -s.P[1]);
    // La part que queda fora del retall, esvaïda
    const src = R.imageSource(el, S.theme, files, requestRender);
    const outside = new Path2D();
    outside.rect(G.x, G.y, G.w, G.h);
    outside.rect(r.x, r.y, r.w, r.h);
    if (src) {
      ctx.save();
      ctx.clip(outside, 'evenodd');
      ctx.globalAlpha = 0.3;
      ctx.translate(G.x + (el.flipX ? G.w : 0), G.y + (el.flipY ? G.h : 0));
      ctx.scale(el.flipX ? -1 : 1, el.flipY ? -1 : 1);
      ctx.drawImage(src, 0, 0, G.w, G.h);
      ctx.restore();
    }
    // Vora de la imatge sencera
    ctx.lineWidth = 1 / z;
    ctx.strokeStyle = th.muted;
    ctx.setLineDash([4 / z, 4 / z]);
    ctx.strokeRect(G.x, G.y, G.w, G.h);
    ctx.setLineDash([]);
    // Requadre del retall i línies de terços
    ctx.strokeStyle = th.accent;
    ctx.lineWidth = 1.5 / z;
    ctx.strokeRect(r.x, r.y, r.w, r.h);
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 1 / z;
    ctx.beginPath();
    for (const f of [1 / 3, 2 / 3]) {
      ctx.moveTo(r.x + r.w * f, r.y); ctx.lineTo(r.x + r.w * f, r.y + r.h);
      ctx.moveTo(r.x, r.y + r.h * f); ctx.lineTo(r.x + r.w, r.y + r.h * f);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
    // Nanses: cantonades en forma de L i una barra a cada costat
    const L = Math.min(16 / z, r.w / 3, r.h / 3), lw = 4 / z, o = lw / 2;
    ctx.lineWidth = lw;
    ctx.lineCap = 'square';
    ctx.lineJoin = 'miter';
    ctx.beginPath();
    ctx.moveTo(r.x - o, r.y + L); ctx.lineTo(r.x - o, r.y - o); ctx.lineTo(r.x + L, r.y - o);
    ctx.moveTo(r.x + r.w - L, r.y - o); ctx.lineTo(r.x + r.w + o, r.y - o); ctx.lineTo(r.x + r.w + o, r.y + L);
    ctx.moveTo(r.x + r.w + o, r.y + r.h - L); ctx.lineTo(r.x + r.w + o, r.y + r.h + o); ctx.lineTo(r.x + r.w - L, r.y + r.h + o);
    ctx.moveTo(r.x + L, r.y + r.h + o); ctx.lineTo(r.x - o, r.y + r.h + o); ctx.lineTo(r.x - o, r.y + r.h - L);
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    ctx.moveTo(cx - L / 2, r.y - o); ctx.lineTo(cx + L / 2, r.y - o);
    ctx.moveTo(cx - L / 2, r.y + r.h + o); ctx.lineTo(cx + L / 2, r.y + r.h + o);
    ctx.moveTo(r.x - o, cy - L / 2); ctx.lineTo(r.x - o, cy + L / 2);
    ctx.moveTo(r.x + r.w + o, cy - L / 2); ctx.lineTo(r.x + r.w + o, cy + L / 2);
    ctx.stroke();
    ctx.restore();
  }

  /* =========================================================
   * Mosaic de qualsevol element: repeteix la selecció en files × columnes
   * Disposicions: graella, maó (files desplaçades) i encaixat segons la forma
   * (triangles alternats, hexàgons en bresca, rombes i cercles al portell).
   * ========================================================= */
  const arrayDlg = $('#array-dialog');
  const arrayOpts = { rows: 3, cols: 3, gap: 20, layout: 'grid', group: true, gapTouched: false };
  let arrayUnit = null; // { els, b, fit }
  const ARRAY_MAX = 5000; // elements que pot crear com a màxim

  /** Quin encaix admet la selecció (un sol element sense girar): 'tri', 'hex', 'diamond', 'circle' o null. */
  function arrayFitKind(els) {
    if (els.length !== 1) return null;
    const el = els[0];
    if (normAngle(el.angle || 0) > 1e-6 && Math.abs(normAngle(el.angle || 0) - 2 * Math.PI) > 1e-6) return null;
    if (el.type === 'diamond') return 'diamond';
    if (el.type === 'ellipse') return 'circle';
    if (el.type === 'polygon' && !el.tile) {
      const n = R.clampSides(el.sides);
      if (n === 3) return 'tri';
      if (n === 6) return 'hex';
    }
    return null;
  }
  const FIT_NAMES = { tri: 'triangles alternats', hex: 'hexàgons en bresca', diamond: 'rombes encaixats', circle: 'cercles al portell' };

  /** Posició (i gir) de cada còpia respecte a l'original. La primera és l'original. */
  function arrayPlacements() {
    const { rows, cols, layout } = arrayOpts;
    const gap = arrayOpts.gap;
    const { b, fit } = arrayUnit;
    const out = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        let x, y, rot = false;
        if (layout === 'fit' && fit) {
          const w = b.w, h = b.h;
          if (fit === 'tri') {
            x = c * (w / 2 + gap); y = r * (h + gap); rot = (c + r) % 2 === 1;
          } else if (fit === 'hex') {
            x = c * ((w * 3) / 4 + gap); y = r * (h + gap) + (c % 2 ? (h + gap) / 2 : 0);
          } else if (fit === 'diamond') {
            x = c * (w + gap) + (r % 2 ? (w + gap) / 2 : 0); y = r * (h / 2 + gap / 2);
          } else {
            x = c * (w + gap) + (r % 2 ? (w + gap) / 2 : 0); y = r * ((h * Math.sqrt(3)) / 2 + gap);
          }
        } else {
          x = c * (b.w + gap) + (layout === 'brick' && r % 2 ? (b.w + gap) / 2 : 0);
          y = r * (b.h + gap);
        }
        out.push({ x, y, rot });
      }
    }
    return out;
  }
  /** Còpies de la unitat (sense afegir-les a la pissarra). */
  function arrayClones(places, forPreview) {
    const unit = arrayUnit.els;
    const out = [];
    places.forEach((p, i) => {
      if (i === 0 && !forPreview) return; // l'original es queda on és
      const clones = unit.map((el) => {
        const c = cloneEl(el);
        c.id = forPreview ? 'pv_' + i + '_' + el.id : uid();
        if (!forPreview) c.seed = randSeed();
        c.x += p.x;
        c.y += p.y;
        if (p.rot) c.angle = normAngle((c.angle || 0) + Math.PI);
        return c;
      });
      if (!forPreview) {
        remapGroups(clones, true);
        remapBindings(clones, new Map(unit.map((el, k) => [el.id, clones[k].id])));
      }
      out.push(...clones);
    });
    return out;
  }
  function readArrayInputs() {
    const num = (id, lo, hi, def) => {
      const v = Math.round(+$(id).value);
      return Number.isFinite(v) ? clamp(v, lo, hi) : def;
    };
    arrayOpts.rows = num('#array-rows', 1, 60, arrayOpts.rows);
    arrayOpts.cols = num('#array-cols', 1, 60, arrayOpts.cols);
    arrayOpts.gap = num('#array-gap', 0, 1000, arrayOpts.gap);
  }
  function syncArrayDialog() {
    $('#array-rows').value = arrayOpts.rows;
    $('#array-cols').value = arrayOpts.cols;
    $('#array-gap').value = arrayOpts.gap;
    $('#array-group').checked = arrayOpts.group;
    $('#array-fit').hidden = !arrayUnit.fit;
    $('#array-fit').title = arrayUnit.fit ? 'Les peces encaixen: ' + FIT_NAMES[arrayUnit.fit] : '';
    for (const b of $$('[data-layout]', arrayDlg)) {
      const on = b.dataset.layout === arrayOpts.layout;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    }
    drawArrayPreview();
  }
  function drawArrayPreview() {
    const cv = $('#array-preview');
    const box = cv.parentElement;
    const dpr = window.devicePixelRatio || 1;
    const cw = box.clientWidth, ch = box.clientHeight;
    cv.width = Math.round(cw * dpr);
    cv.height = Math.round(ch * dpr);
    cv.style.width = cw + 'px';
    cv.style.height = ch + 'px';
    const c = cv.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, cv.width, cv.height);
    const places = arrayPlacements();
    const n = places.length * arrayUnit.els.length;
    const total = n - arrayUnit.els.length;
    let info = arrayOpts.rows + ' × ' + arrayOpts.cols + ' = ' + places.length + (places.length === 1 ? ' peça' : ' peces');
    info += total > 0 ? ' (l\'original i ' + (places.length - 1) + (places.length - 1 === 1 ? ' còpia' : ' còpies') + ').' : '.';
    if (arrayOpts.layout === 'fit' && arrayUnit.fit) info += ' Encaix: ' + FIT_NAMES[arrayUnit.fit] + '.';
    if (n > ARRAY_MAX) info = 'Massa elements (' + n + '): el màxim és ' + ARRAY_MAX + '. Redueix les files o les columnes.';
    $('#array-info').textContent = info;
    $('#array-create').disabled = n > ARRAY_MAX || places.length < 2;
    if (n > ARRAY_MAX) return;
    // Vista prèvia amb els elements de veritat (fins a 600 peces)
    const els = arrayClones(places.slice(0, 600), true);
    const bb = R.sceneBounds(els);
    const s = Math.min((cw - 20) / Math.max(bb.w, 1), (ch - 20) / Math.max(bb.h, 1), 2);
    const ox = (cw - bb.w * s) / 2 - bb.x * s, oy = (ch - bb.h * s) / 2 - bb.y * s;
    c.setTransform(dpr * s, 0, 0, dpr * s, dpr * ox, dpr * oy);
    for (const el of els) R.drawElement(c, el, S.theme, { files, zoom: s, onImageLoad: () => requestAnimationFrame(drawArrayPreview) });
  }
  function openArrayDialog() {
    if (editing) commitText();
    closeCtxMenu();
    endCrop();
    const sel = selectedEls();
    if (!sel.length) { toast('Selecciona l\'element (o els elements) que vols repetir'); return; }
    if (sel.some((el) => el.type === 'frame')) { toast('Els marcs no es poden repetir en mosaic'); return; }
    const b = R.sceneBounds(sel);
    const fit = arrayFitKind(sel);
    arrayUnit = { els: sel, b, fit };
    // Si la forma encaixa, per defecte s'encaixa i sense espai
    if (fit) { arrayOpts.layout = 'fit'; if (!arrayOpts.gapTouched) arrayOpts.gap = 0; }
    else {
      if (arrayOpts.layout === 'fit') arrayOpts.layout = 'grid';
      if (!arrayOpts.gapTouched) arrayOpts.gap = 20;
    }
    arrayDlg.showModal();
    syncArrayDialog();
  }
  arrayDlg.addEventListener('input', (e) => {
    if (!e.target.matches('input[type="number"]')) return;
    if (e.target.id === 'array-gap') arrayOpts.gapTouched = true;
    readArrayInputs();
    drawArrayPreview();
  });
  arrayDlg.addEventListener('change', (e) => {
    if (e.target.id === 'array-group') { arrayOpts.group = e.target.checked; return; }
    if (e.target.matches('input[type="number"]')) { readArrayInputs(); syncArrayDialog(); }
  });
  arrayDlg.addEventListener('click', (e) => {
    const b = e.target.closest('[data-layout]');
    if (!b) return;
    arrayOpts.layout = b.dataset.layout;
    syncArrayDialog();
  });
  arrayDlg.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.matches('input[type="number"]')) { e.preventDefault(); $('#array-create').click(); }
  });
  $('#array-create').addEventListener('click', (e) => {
    e.preventDefault();
    readArrayInputs();
    const places = arrayPlacements();
    if (places.length < 2 || places.length * arrayUnit.els.length > ARRAY_MAX) return;
    arrayDlg.close();
    const unit = arrayUnit.els.filter((el) => byId(el.id));
    if (!unit.length) return;
    arrayUnit.els = unit;
    const copies = arrayClones(places, false);
    const all = unit.concat(copies);
    if (arrayOpts.group) {
      // Un grup nou que ho inclou tot, dins dels grups que ja compartien (si n'hi ha)
      const outer = commonGroups(unit).length;
      const gid = 'g_' + uid();
      for (const el of all) {
        const g = groupsOf(el).slice();
        g.splice(g.length - outer, 0, gid);
        el.groupIds = g;
        bump(el);
      }
    }
    const top = Math.max(...unit.map((el) => S.elements.indexOf(el)));
    S.elements.splice(top + 1, 0, ...copies);
    if (S.tool !== 'selection') setTool('selection');
    S.editingGroup = null;
    setSelection(expandToUnits(all.map((el) => el.id)));
    commit();
    toast(places.length + ' peces en mosaic (' + arrayOpts.rows + ' × ' + arrayOpts.cols + ')' + (arrayOpts.group ? ', agrupades' : '') + '. Es desfà amb Ctrl+Z.');
  });

  /* --- Imatge de fons dels elements (panell «Imatge de fons» i menú contextual) --- */
  const fileFill = $('#file-fill');
  let fillPickIds = [];
  function pickFillImage() {
    if (editing) commitText();
    closeCtxMenu();
    fillPickIds = selectedEls().filter((el) => FILL_IMG.has(el.type)).map((el) => el.id);
    if (!fillPickIds.length) return;
    fileFill.value = '';
    fileFill.click();
  }
  /** Llegeix una imatge i la redueix (màx. 1600 px); si no té transparència, en JPEG per ocupar poc. */
  async function compactImage(file, max) {
    const raw = await readAsDataURL(file);
    if (file.type === 'image/svg+xml' || file.type === 'image/gif') return raw;
    const img = await loadImage(raw);
    const iw = img.naturalWidth || 1, ih = img.naturalHeight || 1;
    const s = Math.min(1, max / Math.max(iw, ih));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(iw * s));
    c.height = Math.max(1, Math.round(ih * s));
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0, c.width, c.height);
    const px = x.getImageData(0, 0, c.width, c.height).data;
    let alpha = false;
    for (let i = 3; i < px.length; i += 4) if (px[i] < 250) { alpha = true; break; }
    const out = alpha ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.88);
    return out.length < raw.length || s < 1 ? out : raw;
  }
  async function setFillImageFromFile(file) {
    const ids = fillPickIds.slice();
    try {
      const url = await compactImage(file, 1600);
      const fid = 'img_' + uid();
      files[fid] = url;
      let n = 0;
      for (const id of ids) {
        const el = byId(id);
        if (!el || !FILL_IMG.has(el.type)) continue;
        const prev = el.fillImage;
        el.fillImage = { fileId: fid, fit: prev ? prev.fit : 'cover', scale: prev ? prev.scale : 100 };
        bump(el);
        n++;
      }
      if (!n) return;
      commit();
      updateProps();
      const fd = ids.map(byId).some((el) => el && el.type === 'freedraw' && !R.freedrawLoop(el));
      toast(fd ? 'Imatge de fons posada. Al llapis, només es veu si el traç és tancat.' : 'Imatge de fons posada');
    } catch (err) {
      toast('No s\'ha pogut carregar la imatge');
    }
  }
  fileFill.addEventListener('change', () => {
    const f = fileFill.files && fileFill.files[0];
    if (f) setFillImageFromFile(f);
  });
  function removeFillImage() {
    closeCtxMenu();
    const els = selectedEls().filter((el) => el.fillImage);
    if (!els.length) return;
    for (const el of els) { delete el.fillImage; bump(el); }
    commit();
    updateProps();
    toast('S\'ha tret la imatge de fons');
  }
  /** Canvia l'ajust o la mida del mosaic de les imatges de fons seleccionades. */
  function setFillImageProp(key, value, final) {
    const els = selectedEls().filter((el) => el.fillImage);
    for (const el of els) { el.fillImage = Object.assign({}, el.fillImage, { [key]: value }); bump(el); }
    if (key === 'scale') $('#fimg-scale-out').textContent = value + ' %';
    if (final && els.length) { commit(); updateProps(); }
    requestRender();
  }
  let fimgThumbId = null;
  function syncFillImage(sel) {
    const fi = (sel.find((el) => el.fillImage) || {}).fillImage;
    $('#fimg-empty').hidden = !!fi;
    $('#fimg-set').hidden = !fi;
    if (!fi) return;
    if (fimgThumbId !== fi.fileId) {
      fimgThumbId = fi.fileId;
      $('#fimg-thumb').style.backgroundImage = files[fi.fileId] ? 'url("' + files[fi.fileId] + '")' : '';
    }
    for (const b of $$('[data-fit]', propsEl)) b.classList.toggle('active', b.dataset.fit === fi.fit);
    $('#fimg-scale-row').hidden = fi.fit !== 'tile';
    const sc = $('#fimg-scale');
    if (document.activeElement !== sc) sc.value = fi.scale || 100;
    $('#fimg-scale-out').textContent = (fi.scale || 100) + ' %';
  }

  /* --- Angle exacte (panell «Gir»): control lliscant, camp numèric i angles fixos --- */
  /** Angle de referència de la selecció: el del primer element que en té (les línies no en guarden). */
  function refAngle(sel) {
    const el = sel.find((e) => !LINEAR.has(e.type) && e.type !== 'freedraw');
    return el ? normAngle(el.angle || 0) : 0;
  }
  const toDeg = (a) => ((Math.round((a * 180) / Math.PI) % 360) + 360) % 360;
  /** Posa la selecció a `deg` graus (respecte a l'angle de referència); amb final, desa a l'historial. */
  function setSelectionAngle(deg, final) {
    if (editing) commitText();
    const sel = selectedEls();
    if (!sel.length || sel.some(isFrame)) { rotSess = null; return; }
    if (!rotSess) {
      const [cx, cy] = rotationCenter(sel);
      detachOutside(sel);
      rotSess = { cx, cy, base: refAngle(sel), origs: new Map(sel.map((el) => [el.id, cloneEl(el)])) };
    }
    const target = (deg * Math.PI) / 180;
    let d = target - rotSess.base;
    if (Math.abs(d) < 1e-9) d = 0;
    rotateEls(rotSess.origs, rotSess.cx, rotSess.cy, d);
    refreshBindings(rotSess.origs);
    const out = $('#rot-input');
    if (document.activeElement !== out) out.value = deg;
    if (final) {
      rotSess = null;
      commit();
      updateProps();
    }
    requestRender();
  }
  function syncRotation(sel) {
    if (rotSess) return;
    const deg = toDeg(refAngle(sel));
    const rg = $('#rot-range'), inp = $('#rot-input');
    if (document.activeElement !== rg) rg.value = deg;
    if (document.activeElement !== inp) inp.value = deg;
    for (const b of $$('[data-angle]', propsEl)) b.classList.toggle('active', +b.dataset.angle === deg);
  }

  /** Inverteix la selecció horitzontalment ('h') o verticalment ('v') respecte al seu centre. */
  /** Reflecteix una forma fusionada dins de la seva caixa. */
  const mirrorPolys = (polys, horiz) => polys.map((poly) => poly.map((r) => r.map((p) => (horiz ? [1 - p[0], p[1]] : [p[0], 1 - p[1]]))));

  function flipSelected(axis) {
    if (editing) commitText();
    const sel = selectedEls();
    if (!sel.length) return;
    detachOutside(sel);
    const b = selectionBounds();
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    const horiz = axis === 'h';
    for (const el of sel) {
      if (LINEAR.has(el.type) || el.type === 'freedraw') {
        if (horiz) {
          el.x = 2 * cx - el.x;
          el.points = el.points.map((p) => [-p[0] || 0, p[1]]);
        } else {
          el.y = 2 * cy - el.y;
          el.points = el.points.map((p) => [p[0], -p[1] || 0]);
        }
        if (LINEAR.has(el.type)) normalizeLinear(el);
        else bump(el);
        continue;
      }
      const [ex, ey] = R.elCenter(el);
      if (horiz) el.x = 2 * cx - ex - el.w / 2;
      else el.y = 2 * cy - ey - el.h / 2;
      // Una reflexió inverteix el sentit del gir; el text es manté llegible
      el.angle = normAngle(-(el.angle || 0));
      if (el.type === 'image') {
        if (horiz) el.flipX = !el.flipX;
        else el.flipY = !el.flipY;
      }
      if (el.type === 'path') el.polys = mirrorPolys(el.polys, horiz);
      if (el.tile) {
        // El contorn es reflecteix mantenint la numeració dels costats (els colors per costat el segueixen)
        if (horiz) el.tfx = !el.tfx || undefined; else el.tfy = !el.tfy || undefined;
        if (!el.tfx) delete el.tfx;
        if (!el.tfy) delete el.tfy;
      } else if (el.sideStrokes) el.sideStrokes = mirrorSideList(el, el.sideStrokes, horiz);
      bump(el);
    }
    commit();
  }

  /* --- Punts de línies i fletxes --- */
  function movePoint(wx, wy, shift, skipBind) {
    const el = drag.el;
    let [x, y] = snapPt(wx, wy);
    // En angle recte, l'extrem final és sempre l'últim punt (el camí es recalcula)
    if (isElbow(el) && drag.index !== 0) drag.index = el.points.length - 1;
    if (shift && el.points.length > 1 && !isElbow(el)) {
      const nb = el.points[drag.index === 0 ? 1 : drag.index - 1];
      const ax = el.x + nb[0], ay = el.y + nb[1];
      const step = Math.PI / 12;
      const a = Math.round(Math.atan2(y - ay, x - ax) / step) * step;
      const l = Math.hypot(x - ax, y - ay);
      x = ax + Math.cos(a) * l;
      y = ay + Math.sin(a) * l;
    }
    el.points[drag.index] = [round2(x - el.x), round2(y - el.y)];
    bump(el);
    if (drag.bindKey) {
      const other = el[drag.bindKey === 'startBinding' ? 'endBinding' : 'startBinding'];
      const exclude = new Set([el.id]);
      if (other && (el.points.length === 2 || isElbow(el))) exclude.add(other.id);
      const t = skipBind ? null : bindCandidate(x, y, exclude);
      if (t) el[drag.bindKey] = makeBinding(t, x, y);
      else delete el[drag.bindKey];
    }
    refreshArrow(el, elementMap());
  }

  /* --- Selecció per àrea --- */
  function updateMarquee() {
    const x = Math.min(drag.x0, drag.x1), y = Math.min(drag.y0, drag.y1);
    const w = Math.abs(drag.x1 - drag.x0), h = Math.abs(drag.y1 - drag.y0);
    const ids = S.elements.filter((el) => {
      const b = R.getBounds(el);
      return b.x >= x && b.y >= y && b.x + b.w <= x + w && b.y + b.h <= y + h;
    }).map((el) => el.id);
    setSelection(drag.base.concat(expandToUnits(ids)));
  }

  /* --- Goma --- */
  function eraseAt(wx, wy) {
    const tol = (touchy() ? 12 : 6) / S.view.zoom;
    for (const el of S.elements) {
      if (!el.locked && !erasing.has(el.id) && hitElement(el, wx, wy, tol)) unitIdsFor(el).forEach((id) => { if (!byId(id).locked) erasing.add(id); });
    }
  }
  function eraseAlong(wx, wy) {
    const dx = wx - drag.lx, dy = wy - drag.ly;
    const n = Math.max(1, Math.ceil((Math.hypot(dx, dy) * S.view.zoom) / 4));
    for (let i = 1; i <= n; i++) eraseAt(drag.lx + (dx * i) / n, drag.ly + (dy * i) / n);
    drag.lx = wx;
    drag.ly = wy;
  }
  function finishErase() {
    if (erasing.size) {
      removeIds(Array.from(erasing));
      erasing.clear();
      commit();
    }
  }

  /* --- Roda del ratolí / trackpad --- */
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (pres) return;
    const [sx, sy] = evPos(e);
    let dx = e.deltaX, dy = e.deltaY;
    if (e.deltaMode === 1) { dx *= 16; dy *= 16; } else if (e.deltaMode === 2) { dx *= H; dy *= H; }
    if (e.ctrlKey || e.metaKey) {
      zoomTo(S.view.zoom * Math.exp(-clamp(dy, -60, 60) * 0.01), sx, sy);
      return;
    }
    if (e.shiftKey && !dx) { dx = dy; dy = 0; }
    S.view.x -= dx;
    S.view.y -= dy;
    afterViewChange();
  }, { passive: false });

  // Evita el zoom de pàgina amb gestos a Safari
  document.addEventListener('gesturestart', (e) => e.preventDefault());

  /* =========================================================
   * Text
   * ========================================================= */
  let editing = null;

  function createTextAt(wx, wy, align, angle) {
    const fs = S.style.fontSize;
    const el = newElement('text', wx, wy - (fs * LH) / 2, {
      text: '', fontSize: fs, fontFamily: S.style.fontFamily,
      textAlign: align || S.style.textAlign, w: 0, h: fs * LH, angle: angle || 0,
    });
    S.elements.push(el);
    startEditText(el, true);
  }

  function startEditText(el, isNew) {
    if (editing) commitText();
    S.selected = new Set();
    updateProps();
    editing = el.type === 'note' ? { el, isNew, note: true, h0: el.h } : { el, isNew, ref: textRef(el) };
    el._editing = true;
    ta.value = el.text || '';
    ta.hidden = false;
    positionEditor();
    ta.focus({ preventScroll: true });
    const n = ta.value.length;
    ta.setSelectionRange(n, n);
    requestRender();
  }

  /** Punt fix del text mentre s'escriu (vora superior, segons l'alineació), en coordenades del món. */
  function textRef(el) {
    const f = alignFactor(el.textAlign);
    return rotPt(el.x + el.w * f, el.y, el.x + el.w / 2, el.y + el.h / 2, el.angle || 0);
  }
  /** Col·loca el text perquè el seu punt fix coincideixi amb ref, tenint en compte el gir. */
  function placeFromRef(el, ref) {
    const f = alignFactor(el.textAlign);
    const [dx, dy] = rotPt(el.w * f - el.w / 2, -el.h / 2, 0, 0, el.angle || 0);
    el.x = ref[0] - dx - el.w / 2;
    el.y = ref[1] - dy - el.h / 2;
  }

  /** Editor d'un pòsit: ocupa tot el pòsit, amb el marge interior, i el text salta de línia. */
  function positionNoteEditor() {
    const el = editing.el;
    const z = S.view.zoom;
    const need = Math.max(editing.h0, R.noteMinHeight(el, ta.value));
    if (Math.abs(need - el.h) > 0.5) {
      el.h = need;
      bump(el);
      refreshBindings(new Set([el.id]));
    }
    const [sx, sy] = toScreen(el.x, el.y);
    const s = ta.style;
    s.left = sx + 'px';
    s.top = sy + 'px';
    s.width = el.w * z + 'px';
    s.height = el.h * z + 'px';
    s.padding = R.notePad(el) * z + 'px';
    s.whiteSpace = 'pre-wrap';
    s.overflowWrap = 'anywhere';
    s.font = el.fontSize * z + 'px ' + R.FONTS[el.fontFamily];
    s.lineHeight = String(LH);
    s.color = R.themeColor(el.stroke, S.theme);
    s.textAlign = el.textAlign;
    s.opacity = String((el.opacity == null ? 100 : el.opacity) / 100);
    s.marginLeft = '0px';
    s.transformOrigin = '50% 50%';
    s.transform = el.angle ? 'rotate(' + el.angle + 'rad)' : '';
    requestRender();
  }

  function positionEditor() {
    if (!editing) return;
    if (editing.note) { positionNoteEditor(); return; }
    const el = editing.el;
    const z = S.view.zoom;
    ta.style.padding = '0px';
    ta.style.whiteSpace = '';
    ta.style.overflowWrap = '';
    const m = R.measureText(ta.value, el.fontSize, el.fontFamily);
    el.w = m.w;
    el.h = m.h;
    placeFromRef(el, editing.ref);
    refreshBindings(new Set([el.id]));
    const [sx, sy] = toScreen(el.x, el.y);
    const s = ta.style;
    s.left = sx + 'px';
    s.top = sy + 'px';
    s.font = el.fontSize * z + 'px ' + R.FONTS[el.fontFamily];
    s.lineHeight = String(LH);
    s.width = Math.ceil(m.w * z + 4) + 'px';
    s.height = Math.ceil(m.h * z) + 'px';
    s.color = R.themeColor(el.stroke, S.theme);
    s.textAlign = el.textAlign;
    s.opacity = String((el.opacity == null ? 100 : el.opacity) / 100);
    s.marginLeft = -2 * alignFactor(el.textAlign) + 'px';
    s.transformOrigin = (m.w * z) / 2 + 2 * alignFactor(el.textAlign) + 'px ' + (m.h * z) / 2 + 'px';
    s.transform = el.angle ? 'rotate(' + el.angle + 'rad)' : '';
  }

  function commitText() {
    if (!editing) return;
    const { el, isNew } = editing;
    const isNote = !!editing.note;
    editing = null;
    el._editing = false;
    ta.hidden = true;
    if (document.activeElement === ta) ta.blur();
    const text = ta.value.replace(/\s+$/, '');
    if (isNote) {
      // Un pòsit buit es manté (és una nota per omplir més tard)
      if (el.text !== text) el.text = text;
      bump(el);
      fitNote(el);
      if (!S.locked && (S.tool === 'note' || S.tool === 'text')) setTool('selection');
      setSelection([el.id]);
      commit();
      return;
    }
    if (!text.trim()) {
      removeIds([el.id]);
      if (!isNew) commit();
      updateUI();
      requestRender();
      return;
    }
    const ref = textRef(el);
    if (el.text !== text) { el.text = text; bump(el); }
    measureTextEl(el);
    placeFromRef(el, ref);
    if (!S.locked && S.tool === 'text') setTool('selection');
    setSelection([el.id]);
    commit();
  }

  ta.addEventListener('input', positionEditor);
  ta.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) {
      e.preventDefault();
      commitText();
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const s = ta.selectionStart;
      ta.setRangeText('    ', s, ta.selectionEnd, 'end');
      positionEditor();
    }
  });
  ta.addEventListener('blur', () => {
    // Si el focus ha anat a un altre control (botó, menú…), es confirma el text
    if (editing && pointers.size === 0) setTimeout(() => { if (editing && document.activeElement !== ta) commitText(); }, 0);
  });

  /* =========================================================
   * Eines i interfície
   * ========================================================= */
  let polyHintShown = false;
  let tileHintShown = false;
  function setTool(t) {
    if (t === 'image') { openImagePicker(); return; }
    if (editing) commitText();
    if (t === 'eyedropper' && S.tool !== 'eyedropper') eyedropPrev = S.tool;
    // La primera vegada, es recorda on es tria el nombre de cares
    if (t === 'polygon' && S.tool !== 'polygon' && !polyHintShown) {
      polyHintShown = true;
      toast('Polígon de ' + R.clampSides(S.style.sides) + ' cares: canvia-ho a «Cares del polígon» del panell' + (W <= 640 ? ' (botó «Estil»)' : ''), 4000);
    }
    if (t === 'monotile' && S.tool !== 'monotile' && !tileHintShown) {
      tileHintShown = true;
      toast('Monotesel·la aperiòdica: ' + MT.NAMES[S.style.tile].toLowerCase() + '. Tria la peça o crea un mosaic al panell' + (W <= 640 ? ' (botó «Estil»)' : '') + '.', 4500);
    }
    S.tool = t;
    if (cpEyedrop) setCpEyedrop(false);
    hoverId = null;
    bindHintId = null;
    if (t !== 'selection') { S.editingGroup = null; setSelection([]); }
    for (const b of $$('[data-tool]', toolbar)) {
      if (b.dataset.tool !== 'lock') b.setAttribute('aria-pressed', String(b.dataset.tool === t));
    }
    setCursor(baseCursor());
    updateProps();
    requestRender();
  }

  function toggleLock() {
    S.locked = !S.locked;
    updateUI();
    saveSoon();
    toast(S.locked ? 'L\'eina es mantindrà activa després de dibuixar' : 'L\'eina tornarà a la selecció després de dibuixar');
  }
  function toggleGrid() {
    S.grid = !S.grid;
    updateUI();
    saveSoon();
    requestRender();
  }

  /* --- Pas de les fletxes (preferència desada) --- */
  const nudgeInput = $('#nudge-input');
  function setNudge(v) {
    const n = Math.round(+v);
    if (!isFinite(n) || n < 1) return false;
    S.nudge = Math.min(n, 500);
    updateNudgeUI();
    saveSoon();
    return true;
  }
  function updateNudgeUI() {
    for (const b of $$('#nudge-seg [data-step]')) b.classList.toggle('active', +b.dataset.step === S.nudge);
    if (document.activeElement !== nudgeInput) nudgeInput.value = S.nudge;
  }
  $('#nudge-seg').addEventListener('click', (e) => {
    const b = e.target.closest('[data-step]');
    if (b) setNudge(b.dataset.step);
  });
  nudgeInput.addEventListener('input', () => setNudge(nudgeInput.value));
  nudgeInput.addEventListener('change', () => {
    if (!setNudge(nudgeInput.value)) nudgeInput.value = S.nudge;
    else nudgeInput.value = S.nudge;
  });
  /* --- Fons de la pissarra (es desa amb el dibuix) --- */
  function validBg(c) {
    if (typeof c !== 'string') return null;
    c = c.trim().toLowerCase();
    if (/^#[0-9a-f]{3}$/.test(c)) c = '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3];
    return /^#[0-9a-f]{6}$/.test(c) ? c : null;
  }
  function setBackground(c) {
    S.background = validBg(c);
    const meta = $('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', R.canvasBg(S.theme, S.background));
    updateBgUI();
    saveSoon();
    requestRender();
  }
  /* --- Imatge de fons de la pissarra (es desa amb el dibuix) --- */
  function validBgImage(o) {
    if (!o || typeof o !== 'object' || typeof o.fileId !== 'string' || !files[o.fileId]) return null;
    return {
      fileId: o.fileId,
      mode: ['cover', 'contain', 'tile'].includes(o.mode) ? o.mode : 'cover',
      opacity: clamp(Math.round(+o.opacity || 100), 10, 100),
      w: Math.max(1, +o.w || 1),
      h: Math.max(1, +o.h || 1),
    };
  }
  /** Imatges del dibuix: les dels elements i la del fons. */
  function sceneFiles() {
    const out = usedFiles(S.elements);
    if (S.bgImage && files[S.bgImage.fileId]) out[S.bgImage.fileId] = files[S.bgImage.fileId];
    return out;
  }
  function setBgImage(o) {
    S.bgImage = validBgImage(o);
    updateBgImageUI();
    saveSoon();
    requestRender();
  }
  function updateBgImageUI() {
    const b = S.bgImage;
    $('#bgimg-pick').hidden = !!b;
    $('#bgimg-set').hidden = !b;
    if (!b) return;
    $('#bgimg-thumb').style.backgroundImage = 'url("' + files[b.fileId] + '")';
    for (const x of $$('#bgimg-mode [data-mode]')) x.classList.toggle('active', x.dataset.mode === b.mode);
    $('#bgimg-opacity').value = b.opacity;
    $('#bgimg-op-out').textContent = b.opacity + '%';
  }
  /** Redueix la imatge (màx. 2048 px) i la desa en JPEG si no té transparència, per ocupar poc. */
  async function setBgImageFromFile(file) {
    try {
      const img = await loadImage(await readAsDataURL(file));
      const iw = img.naturalWidth || 1, ih = img.naturalHeight || 1;
      const s = Math.min(1, 2048 / Math.max(iw, ih));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(iw * s));
      c.height = Math.max(1, Math.round(ih * s));
      const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(img, 0, 0, c.width, c.height);
      const px = x.getImageData(0, 0, c.width, c.height).data;
      let alpha = false;
      for (let i = 3; i < px.length; i += 4) if (px[i] < 250) { alpha = true; break; }
      const url = alpha ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.86);
      const prev = S.bgImage;
      const fid = 'bg_' + uid();
      files[fid] = url;
      setBgImage({ fileId: fid, mode: prev ? prev.mode : 'cover', opacity: prev ? prev.opacity : 100, w: c.width, h: c.height });
      if (prev) delete files[prev.fileId];
      toast('Imatge de fons posada');
    } catch (err) {
      toast('No s\'ha pogut carregar la imatge');
    }
  }
  const fileBg = $('#file-bg');
  const pickBgFile = () => { fileBg.value = ''; fileBg.click(); };
  $('#bgimg-pick').addEventListener('click', pickBgFile);
  $('#bgimg-change').addEventListener('click', pickBgFile);
  fileBg.addEventListener('change', () => {
    const f = fileBg.files && fileBg.files[0];
    if (f) setBgImageFromFile(f);
  });
  $('#bgimg-remove').addEventListener('click', () => {
    const prev = S.bgImage;
    setBgImage(null);
    if (prev) delete files[prev.fileId];
    toast('S\'ha tret la imatge de fons');
  });
  $('#bgimg-mode').addEventListener('click', (e) => {
    const b = e.target.closest('[data-mode]');
    if (!b || !S.bgImage) return;
    S.bgImage.mode = b.dataset.mode;
    updateBgImageUI();
    saveSoon();
    requestRender();
  });
  $('#bgimg-opacity').addEventListener('input', (e) => {
    if (!S.bgImage) return;
    S.bgImage.opacity = clamp(+e.target.value, 10, 100);
    $('#bgimg-op-out').textContent = S.bgImage.opacity + '%';
    saveSoon();
    requestRender();
  });

  function updateBgUI() {
    updateBgImageUI();
    const v = S.background;
    let matched = false;
    for (const b of $$('#bg-swatches [data-bg]')) {
      if (b.dataset.bg !== 'default') b.style.setProperty('--c', R.canvasBg(S.theme, b.dataset.bg));
      const on = b.dataset.bg === 'default' ? !v : b.dataset.bg === v;
      b.classList.toggle('active', on);
      if (on) matched = true;
    }
    const custom = $('#bg-swatches .swatch-custom');
    custom.classList.toggle('active', !matched);
    custom.style.setProperty('--c', R.canvasBg(S.theme, v));
    if (picker.key === 'bg') refreshPicker();
  }
  $('#bg-swatches').addEventListener('click', (e) => {
    const b = e.target.closest('[data-bg]');
    if (b) setBackground(b.dataset.bg === 'default' ? null : b.dataset.bg);
  });

  nudgeInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { nudgeInput.blur(); closeMenu(); }
  });
  function toggleTheme() {
    S.theme = S.theme === 'dark' ? 'light' : 'dark';
    applyTheme();
    saveSoon();
  }

  function applyTheme() {
    try { if (!libEl.hidden) setTimeout(renderLibrary, 0); } catch (_) { /* encara no s'ha creat */ }
    document.documentElement.dataset.theme = S.theme;
    const meta = $('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', R.canvasBg(S.theme, S.background));
    updateBgUI();
    if (picker.key) buildPickerSwatches();
    for (const sw of $$('.swatch[data-value]')) {
      const v = sw.dataset.value;
      if (v !== 'transparent') sw.style.setProperty('--c', R.themeColor(v, S.theme));
    }
    const label = S.theme === 'dark' ? 'Tema clar' : 'Tema fosc';
    $('#menu-theme span').textContent = label;
    $('#theme-btn').title = S.theme === 'dark' ? 'Canvia a tema clar' : 'Canvia a tema fosc';
    $('#theme-btn').setAttribute('aria-label', $('#theme-btn').title);
    if (editing) positionEditor();
    updateProps();
    requestRender();
  }

  /** Tipus d'element que afecta el panell d'estil (selecció o eina activa). */
  function contextTypes() {
    const sel = selectedEls();
    if (sel.length) return new Set(sel.map((e) => e.type));
    if (S.tool === 'monotile') return new Set(['polygon']);
    if (CREATE_TOOLS.has(S.tool)) return new Set([S.tool]);
    if (editing) return new Set([editing.el.type]);
    return new Set();
  }

  const bucketMode = () => S.tool === 'bucket' && !S.selected.size && !editing;
  const contextHasShape = () => bucketMode() || Array.from(contextTypes()).some((t) => SHAPES.has(t));

  function currentValue(key) {
    if (key === 'stroke' && sideSel.size) {
      const st = sideTarget();
      if (st && st.id === sideSelFor) return sideColor(st, Math.min(...sideSel));
    }
    const target = editing ? [editing.el] : selectedEls();
    const el = target.find((e) => appliesTo(key, e.type) && (key !== 'stroke' || e.stroke !== 'transparent' || SHAPES.has(e.type))
      && (key !== 'tile' || e.tile) && (key !== 'sides' || !e.tile));
    if (el) return el[key];
    if (key === 'stroke' && S.style.stroke === 'transparent' && !contextHasShape()) return S.style.lastStroke || '#1e1e1e';
    if (S.tool === 'note' && !bucketMode()) {
      if (key === 'fill') return S.style.noteFill;
      if (key === 'shadow') return S.style.noteShadow;
    }
    return S.style[key];
  }

  function updateProps() {
    if (!sideTarget()) { sideSel.clear(); sideSelFor = null; }
    const types = contextTypes();
    const sel = selectedEls();
    const any = (key) => Array.from(types).some((t) => appliesTo(key, t));
    const bucket = bucketMode();
    const show = types.size > 0 || bucket;
    propsEl.classList.toggle('visible', show);
    const tgl = $('#props-toggle');
    tgl.hidden = !show;
    tgl.setAttribute('aria-expanded', String(show && propsEl.classList.contains('open')));

    const secVis = {};
    for (const sec of $$('[data-prop]', propsEl)) {
      const key = sec.dataset.prop;
      let vis;
      if (bucket) {
        // Pot de pintura: només el color (i l'emplenat) que es farà servir
        const tgt = S.style.bucketTarget;
        vis = key === 'bucketTarget' || key === tgt || (key === 'fillStyle' && tgt === 'fill' && S.style.fill !== 'transparent');
      } else if (key === 'bucketTarget') vis = false;
      else if (key === 'layers' || key === 'actions' || key === 'transform') vis = sel.length > 0;
      else if (key === 'align') vis = sel.length > 1;
      else if (key === 'distribute') vis = selectionUnits().length > 1;
      else if (key === 'sideStrokes') vis = !!sideTarget();
      else if (key === 'fillImage') vis = sel.some((el) => FILL_IMG.has(el.type)) && !editing;
      else if (key === 'rotation') vis = sel.length > 0 && !editing && !sel.some(isFrame);
      else if (key === 'sides') vis = sel.length ? sel.some((el) => el.type === 'polygon' && !el.tile) : S.tool === 'polygon';
      else if (key === 'tile') vis = sel.length ? sel.some(isTile) : S.tool === 'monotile';
      else if (key === 'size') vis = sel.length > 0 && !editing;
      else if (key === 'merge') vis = sel.filter(mergeable).length > 1;
      else if (key === 'fillStyle') vis = any('fillStyle') && currentValue('fill') !== 'transparent';
      else vis = any(key);
      sec.hidden = !vis;
      secVis[key] = vis;
    }
    if (sel.length) {
      const units = selectionUnits();
      $('[data-action="group"]', propsEl).disabled = units.length < 2;
      $('[data-action="ungroup"]', propsEl).disabled = !sel.some((el) => targetGroup(el));
      renderSidesMap();
      syncSizeInputs();
      const nUnits = selectionUnits().length;
      for (const db of $$('[data-action^="distribute-"]', propsEl)) db.disabled = nUnits < 3;
      const lk = $('[data-action="link"]', propsEl);
      lk.disabled = sel.length !== 1;
      lk.hidden = sel.length > 1; // amb diversos elements no es pot posar enllaç
      lk.title = sel.length === 1 && sel[0].link ? 'Edita l\'enllaç — Ctrl+K' : sel.length === 1 ? 'Afegeix un enllaç — Ctrl+K' : 'Enllaç: selecciona un sol element';
    }
    // El traç transparent només té sentit per a rectangles, rombes i el·lipses
    $('.swatches[data-key="stroke"] [data-value="transparent"]', propsEl).disabled = !contextHasShape();
    // Un pòsit sempre té color de fons
    $('.swatches[data-key="fill"] [data-value="transparent"]', propsEl).disabled = !bucket && types.size > 0 && Array.from(types).every((t) => t === 'note');
    $('#fill-hint').hidden = !types.has('freedraw');

    for (const group of $$('[data-key]', propsEl)) {
      const key = group.dataset.key;
      const v = currentValue(key);
      if (key === 'sides') {
        const si = $('#sides-input');
        if (document.activeElement !== si) si.value = R.clampSides(v);
      }
      if (group.tagName === 'INPUT') {
        if (group.type === 'range') {
          group.value = v;
          $('#opacity-out').textContent = v;
        }
        continue;
      }
      let matched = false;
      for (const b of $$('button[data-value]', group)) {
        const on = String(b.dataset.value).toLowerCase() === String(v).toLowerCase();
        b.classList.toggle('active', on);
        if (on) matched = true;
      }
      const custom = $('.swatch-custom', group);
      if (custom) {
        custom.classList.toggle('active', !matched && v !== 'transparent');
        custom.style.setProperty('--c', R.themeColor(v, S.theme));
      }
    }
    if (secVis.rotation) syncRotation(sel);
    // Camps numèrics al costat dels botons (gruix i traç a mà)
    for (const [key, id] of NUM_PROPS) {
      if (!secVis[key]) continue;
      const inp = $(id);
      const v = currentValue(key);
      if (document.activeElement !== inp) inp.value = v == null ? '' : String(v);
    }
    if (secVis.fillImage) syncFillImage(sel);
    syncActionBar(secVis);
    if (!libEl.hidden) $('#lib-add').disabled = !S.selected.size;
    if (picker.key === 'stroke' || picker.key === 'fill') {
      // Si la propietat ja no es pot editar (canvi de selecció), es tanca el selector
      const sec = $('[data-prop="' + picker.key + '"]', propsEl);
      if (!propsEl.classList.contains('visible') || (sec && sec.hidden)) closePicker();
      else refreshPicker();
    }
  }

  function setProp(key, value, doCommit) {
    if (doCommit === undefined) doCommit = true;
    // Amb costats triats, el color del traç només s'aplica a aquests costats
    if (key === 'stroke' && sideSel.size) {
      const st = sideTarget();
      if (st && st.id === sideSelFor && R.shapeSides(st)) { setSideStroke(st, value, doCommit); return; }
    }
    const targets = editing ? [editing.el] : selectedEls();
    const ctxTypes = contextTypes();
    const onlyNotes = ctxTypes.size > 0 && Array.from(ctxTypes).every((t) => t === 'note');
    // Els pòsits tenen el seu color i la seva ombra per defecte
    if ((key === 'fill' || key === 'shadow') && ctxTypes.has('note')) {
      if (key === 'fill' && value !== 'transparent') S.style.noteFill = value;
      if (key === 'shadow') S.style.noteShadow = value;
    }
    if ((key !== 'arrowheads' || !singleLineSelected()) && !((key === 'fill' || key === 'shadow') && onlyNotes)) S.style[key] = value;
    if (key === 'stroke' && value !== 'transparent') S.style.lastStroke = value;
    for (const el of targets) {
      if (!appliesTo(key, el.type)) continue;
      if (key === 'sides' && el.tile) continue;
      if (key === 'arrowType') {
        if (!LINEAR.has(el.type) || el.arrowType === value) continue;
        el.arrowType = value;
        // Recta: només els extrems; en angle: es calcula el camí
        if (value !== 'elbow') el.points = [el.points[0], el.points[el.points.length - 1]];
        refreshArrow(el, elementMap());
        if (value !== 'elbow' && !el.startBinding && !el.endBinding) bump(el);
        continue;
      }
      if (key === 'tile') {
        if (!el.tile || el.tile === value) continue;
        // Canvi de peça: mateixa amplada i centre, proporcions de la nova peça
        const [cx, cy] = R.elCenter(el);
        el.tile = value;
        el.h = round2(el.w * MT.aspect(value));
        el.x = cx - el.w / 2;
        el.y = cy - el.h / 2;
        bump(el);
        continue;
      }
      if (key === 'stroke' && value === 'transparent' && !SHAPES.has(el.type)) continue;
      if (key === 'fill' && value === 'transparent' && el.type === 'note') continue;
      el[key] = value;
      if (editing && el === editing.el && key === 'textAlign') editing.ref = textRef(el);
      if (el.type === 'text' && (key === 'fontSize' || key === 'fontFamily') && !el._editing) measureTextEl(el);
      if (key === 'shadow' && !value) delete el.shadow;
      // Si canvia el nombre de cares o les cantonades, els colors per costat s'hi adapten
      if (key === 'sides' && el.sideStrokes) { el.sideStrokes = fitSideList(el.sideStrokes, R.clampSides(value)); if (!el.sideStrokes) delete el.sideStrokes; }
      bump(el);
    }
    if (editing) { positionEditor(); ta.focus({ preventScroll: true }); }
    updateProps();
    requestRender();
    if (doCommit && !editing) commit();
    else saveSoon();
  }
  function singleLineSelected() {
    const sel = selectedEls();
    return sel.length > 0 && sel.every((e) => e.type === 'line');
  }

  function updateUI() {
    for (const b of $$('[data-tool]', toolbar)) {
      if (b.dataset.tool === 'lock') b.setAttribute('aria-pressed', String(S.locked));
      else b.setAttribute('aria-pressed', String(b.dataset.tool === S.tool));
    }
    $('#undo-btn').disabled = history.index <= 0;
    $('#redo-btn').disabled = history.index >= history.stack.length - 1;
    $('#zoom-label').textContent = Math.round(S.view.zoom * 100) + '%';
    $('#menu-grid').setAttribute('aria-checked', String(S.grid));
    $('#menu-minimap').setAttribute('aria-checked', String(minimapOn()));
    $('#menu-zen').setAttribute('aria-checked', String(!!S.zen));
    updateNudgeUI();
    updateProps();
  }

  /* =========================================================
   * Selector de color propi (substitueix la finestra del sistema)
   * ========================================================= */
  // Paleta Open Color (la mateixa família de colors que fa servir l'Excalidraw)
  const OC = {
    gris: ['#f8f9fa', '#f1f3f5', '#e9ecef', '#dee2e6', '#ced4da', '#adb5bd', '#868e96', '#495057', '#343a40', '#212529'],
    vermell: ['#fff5f5', '#ffe3e3', '#ffc9c9', '#ffa8a8', '#ff8787', '#ff6b6b', '#fa5252', '#f03e3e', '#e03131', '#c92a2a'],
    rosa: ['#fff0f6', '#ffdeeb', '#fcc2d7', '#faa2c1', '#f783ac', '#f06595', '#e64980', '#d6336c', '#c2255c', '#a61e4d'],
    'raïm': ['#f8f0fc', '#f3d9fa', '#eebefa', '#e599f7', '#da77f2', '#cc5de8', '#be4bdb', '#ae3ec9', '#9c36b5', '#862e9c'],
    violeta: ['#f3f0ff', '#e5dbff', '#d0bfff', '#b197fc', '#9775fa', '#845ef7', '#7950f2', '#7048e8', '#6741d9', '#5f3dc4'],
    blau: ['#e7f5ff', '#d0ebff', '#a5d8ff', '#74c0fc', '#4dabf7', '#339af0', '#228be6', '#1c7ed6', '#1971c2', '#1864ab'],
    cian: ['#e3fafc', '#c5f6fa', '#99e9f2', '#66d9e8', '#3bc9db', '#22b8cf', '#15aabf', '#1098ad', '#0c8599', '#0b7285'],
    'verd blavós': ['#e6fcf5', '#c3fae8', '#96f2d7', '#63e6be', '#38d9a9', '#20c997', '#12b886', '#0ca678', '#099268', '#087f5b'],
    verd: ['#ebfbee', '#d3f9d8', '#b2f2bb', '#8ce99a', '#69db7c', '#51cf66', '#40c057', '#37b24d', '#2f9e44', '#2b8a3e'],
    groc: ['#fff9db', '#fff3bf', '#ffec99', '#ffe066', '#ffd43b', '#fcc419', '#fab005', '#f59f00', '#f08c00', '#e67700'],
    taronja: ['#fff4e6', '#ffe8cc', '#ffd8a8', '#ffc078', '#ffa94d', '#ff922b', '#fd7e14', '#f76707', '#e8590c', '#d9480f'],
  };
  const OC_SHADES = [0, 2, 4, 6, 8, 9];
  const PICKER_TITLES = { stroke: 'Color del traç', fill: 'Color del fons', bg: 'Fons de la pissarra' };

  const cpEl = $('#color-picker');
  const cpSv = $('#cp-sv');
  const cpHandle = $('#cp-sv-handle');
  const cpHue = $('#cp-hue');
  const cpHex = $('#cp-hex');
  const picker = { key: null, anchor: null, h: 0, s: 0, v: 0, value: null, changed: false };

  function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgbToHsv(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    let h = 0;
    if (d) {
      if (max === r) h = ((g - b) / d) % 6;
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
      if (h < 0) h += 360;
    }
    return [h, max ? d / max : 0, max];
  }
  function hsvToHex(h, s, v) {
    const f = (n) => {
      const k = (n + h / 60) % 6;
      return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255);
    };
    return '#' + [f(5), f(3), f(1)].map((x) => x.toString(16).padStart(2, '0')).join('');
  }
  /** Com es veurà el color a la pissarra amb el tema actual. */
  const shownColor = (v) => (picker.key === 'bg' ? R.canvasBg(S.theme, v) : R.themeColor(v, S.theme));

  function pickerCurrent() {
    if (picker.key === 'bg') return S.background;
    return currentValue(picker.key);
  }

  function makeSwatch(value, title, extraClass) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'cp-sw' + (extraClass ? ' ' + extraClass : '');
    b.dataset.color = value;
    b.title = title;
    b.setAttribute('aria-label', title);
    if (value !== 'transparent' && value !== 'default') b.style.setProperty('--c', shownColor(value));
    return b;
  }

  function buildPickerSwatches() {
    const basics = $('#cp-basics');
    basics.textContent = '';
    if (picker.key === 'bg') basics.append(makeSwatch('default', 'Per defecte del tema', 'swatch-default'));
    else {
      const none = makeSwatch('transparent', picker.key === 'stroke' ? 'Sense traç (només formes)' : 'Sense fons', 'swatch-none');
      if (picker.key === 'stroke' && !contextHasShape()) none.disabled = true;
      basics.append(none);
    }
    basics.append(makeSwatch('#1e1e1e', 'Tinta (#1e1e1e)'), makeSwatch('#ffffff', 'Blanc (#ffffff)'));

    const pal = $('#cp-palette');
    pal.textContent = '';
    const names = Object.keys(OC);
    for (const shade of OC_SHADES) {
      for (const name of names) {
        const hex = OC[name][shade];
        pal.append(makeSwatch(hex, name.charAt(0).toUpperCase() + name.slice(1) + ' ' + shade + ' (' + hex + ')'));
      }
    }

    const rec = $('#cp-recent');
    rec.textContent = '';
    for (const c of S.recentColors) rec.append(makeSwatch(c, 'Recent (' + c + ')'));
    $('#cp-recent-wrap').hidden = !S.recentColors.length;
    $('#cp-note').hidden = S.theme !== 'dark';
    markActiveSwatch();
  }

  function markActiveSwatch() {
    const v = picker.value == null ? (picker.key === 'bg' ? 'default' : 'transparent') : picker.value;
    for (const b of $$('.cp-sw', cpEl)) b.classList.toggle('active', b.dataset.color === v);
  }

  /** Actualitza el quadre, la barra de to, l'hexadecimal i la mostra a partir de picker.h/s/v i picker.value. */
  function renderPicker(syncHex) {
    cpSv.style.setProperty('--hue', String(Math.round(picker.h)));
    cpHandle.style.left = picker.s * 100 + '%';
    cpHandle.style.top = (1 - picker.v) * 100 + '%';
    cpHandle.style.background = hsvToHex(picker.h, picker.s, picker.v);
    cpSv.setAttribute('aria-valuetext', 'Saturació ' + Math.round(picker.s * 100) + '%, brillantor ' + Math.round(picker.v * 100) + '%');
    cpHue.value = Math.round(picker.h) % 360;
    const v = picker.value;
    const pv = $('#cp-preview');
    const none = v == null || v === 'transparent';
    pv.classList.toggle('is-none', none && picker.key !== 'bg');
    pv.style.setProperty('--c', none ? (picker.key === 'bg' ? R.canvasBg(S.theme, null) : 'transparent') : shownColor(v));
    if (syncHex && document.activeElement !== cpHex) cpHex.value = none ? '' : v.slice(1);
    cpHex.placeholder = none ? (picker.key === 'bg' ? 'per defecte' : 'transparent') : '';
    $('.cp-hex', cpEl).classList.remove('invalid');
    markActiveSwatch();
  }

  /** Torna a llegir el valor actual (selecció o fons) sense perdre el to quan el color és gris. */
  function refreshPicker() {
    if (!picker.key) return;
    const cur = pickerCurrent();
    const val = cur && /^#[0-9a-f]{6}$/i.test(cur) ? cur.toLowerCase() : cur === 'transparent' ? 'transparent' : null;
    if (val === picker.value) return;
    picker.value = val;
    if (val && val !== 'transparent') {
      const [h, s, v] = rgbToHsv(...hexToRgb(val));
      if (s > 0.001 && v > 0.001) picker.h = h;
      picker.s = s;
      picker.v = v;
    }
    renderPicker(true);
  }

  /** Aplica un color des del selector (live: sense entrada nova a l'historial fins que es tanca). */
  function applyPicked(val, syncHex) {
    picker.value = val;
    picker.changed = true;
    if (picker.key === 'bg') setBackground(val);
    else setProp(picker.key, val || 'transparent', false);
    renderPicker(syncHex);
  }
  function applyHsv() {
    applyPicked(hsvToHex(picker.h, picker.s, picker.v), true);
  }

  function placePicker() {
    if (window.matchMedia('(max-width: 640px)').matches || !picker.anchor) {
      cpEl.style.left = cpEl.style.top = '';
      return;
    }
    const a = picker.anchor.getBoundingClientRect();
    const host = picker.anchor.closest('.props, .menu');
    const hr = host ? host.getBoundingClientRect() : a;
    const pw = cpEl.offsetWidth, ph = cpEl.offsetHeight;
    let x = hr.right + 10;
    if (x + pw > W - 8) x = Math.max(8, hr.left - pw - 10);
    if (x + pw > W - 8) x = Math.max(8, W - pw - 8);
    const y = clamp(a.top - 40, 8, Math.max(8, H - ph - 8));
    cpEl.style.left = Math.round(x) + 'px';
    cpEl.style.top = Math.round(y) + 'px';
  }

  function openPicker(key, anchor) {
    if (picker.key === key) { closePicker(); return; }
    if (picker.key) closePicker();
    if (editing && key !== 'bg') commitText();
    picker.key = key;
    picker.anchor = anchor;
    picker.changed = false;
    picker.value = undefined;
    picker.h = 0; picker.s = 0; picker.v = 0;
    $('#cp-title').textContent = PICKER_TITLES[key];
    cpEl.setAttribute('aria-label', PICKER_TITLES[key]);
    buildPickerSwatches();
    cpEl.hidden = false;
    refreshPicker();
    if (picker.value === undefined) renderPicker(true);
    placePicker();
    for (const b of $$('[data-picker]')) b.setAttribute('aria-expanded', String(b === anchor));
  }

  function closePicker(restoreFocus) {
    if (!picker.key) return;
    const key = picker.key;
    const anchor = picker.anchor;
    // El focus no pot quedar dins del selector amagat (bloquejaria les dreceres de teclat)
    if (cpEl.contains(document.activeElement)) {
      if (restoreFocus && anchor && anchor.offsetParent) anchor.focus({ preventScroll: true });
      else document.activeElement.blur();
    }
    const val = picker.value;
    if (picker.changed) {
      if (val && /^#[0-9a-f]{6}$/.test(val)) {
        S.recentColors = [val].concat(S.recentColors.filter((c) => c !== val)).slice(0, 11);
      }
      if (key !== 'bg' && !editing) commit();
      saveSoon();
    }
    if (cpEyedrop) setCpEyedrop(false);
    picker.key = null;
    picker.anchor = null;
    cpEl.hidden = true;
    for (const b of $$('[data-picker]')) b.setAttribute('aria-expanded', 'false');
  }

  // Obrir des de qualsevol mostra «Més colors…»
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-picker]');
    if (b) openPicker(b.dataset.picker, b);
  });
  // Clic fora: tanca (i, si és sobre el llenç, no fa res més)
  document.addEventListener('pointerdown', (e) => {
    if (!picker.key || cpEl.contains(e.target) || e.target.closest('[data-picker]')) return;
    if (cpEyedrop && e.target === canvas) return; // el clic és per agafar el color
    closePicker();
    if (e.target === canvas) { e.stopPropagation(); e.preventDefault(); }
  }, true);
  window.addEventListener('resize', () => { if (picker.key) placePicker(); });

  // Mostres
  cpEl.addEventListener('click', (e) => {
    const b = e.target.closest('.cp-sw');
    if (!b || b.disabled) return;
    const c = b.dataset.color;
    if (c === 'default' || c === 'transparent') { applyPicked(null, true); return; }
    const [h, s, v] = rgbToHsv(...hexToRgb(c));
    if (s > 0.001 && v > 0.001) picker.h = h;
    picker.s = s;
    picker.v = v;
    applyPicked(c, true);
  });
  $('#cp-close').addEventListener('click', () => closePicker(true));

  // Quadre de saturació i brillantor
  function svFromEvent(e) {
    const r = cpSv.getBoundingClientRect();
    picker.s = clamp((e.clientX - r.left) / r.width, 0, 1);
    picker.v = clamp(1 - (e.clientY - r.top) / r.height, 0, 1);
    applyHsv();
  }
  cpSv.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    cpSv.focus({ preventScroll: true });
    try { cpSv.setPointerCapture(e.pointerId); } catch (_) { /* res */ }
    svFromEvent(e);
  });
  cpSv.addEventListener('pointermove', (e) => { if (cpSv.hasPointerCapture && cpSv.hasPointerCapture(e.pointerId)) svFromEvent(e); });
  cpSv.addEventListener('keydown', (e) => {
    const st = e.shiftKey ? 0.1 : 0.02;
    if (e.key === 'ArrowLeft') picker.s = clamp(picker.s - st, 0, 1);
    else if (e.key === 'ArrowRight') picker.s = clamp(picker.s + st, 0, 1);
    else if (e.key === 'ArrowUp') picker.v = clamp(picker.v + st, 0, 1);
    else if (e.key === 'ArrowDown') picker.v = clamp(picker.v - st, 0, 1);
    else return;
    e.preventDefault();
    applyHsv();
  });
  // Barra de to
  cpHue.addEventListener('input', () => {
    picker.h = +cpHue.value;
    if (picker.value == null || picker.value === 'transparent' || picker.s < 0.01) {
      // Si no hi havia color (o era gris), es pren un color viu del to triat
      picker.s = Math.max(picker.s, 0.75);
      picker.v = Math.max(picker.v, 0.85);
    }
    applyHsv();
  });
  // Codi hexadecimal
  cpHex.addEventListener('input', () => {
    let t = cpHex.value.trim().replace(/^#/, '').toLowerCase();
    if (/^[0-9a-f]{3}$/.test(t)) t = t.replace(/./g, (c) => c + c);
    if (/^[0-9a-f]{6}$/.test(t)) {
      const c = '#' + t;
      const [h, s, v] = rgbToHsv(...hexToRgb(c));
      if (s > 0.001 && v > 0.001) picker.h = h;
      picker.s = s;
      picker.v = v;
      applyPicked(c, false);
    } else {
      $('.cp-hex', cpEl).classList.toggle('invalid', t.length >= 3);
    }
  });
  cpHex.addEventListener('blur', () => renderPicker(true));
  cpHex.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); closePicker(true); } });
  // Comptagotes: el següent clic a la pissarra agafa el color d'un element o del fons
  $('#cp-eyedrop').addEventListener('click', () => setCpEyedrop(!cpEyedrop));
  function pickerApplyColor(c) {
    const [h, s, v] = rgbToHsv(...hexToRgb(c));
    if (s > 0.001 && v > 0.001) picker.h = h;
    picker.s = s;
    picker.v = v;
    applyPicked(c, true);
  }
  // Dins del selector, les tecles no activen les dreceres de la pissarra
  cpEl.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      if (cpEyedrop) setCpEyedrop(false); else closePicker(true);
    }
    if (!e.ctrlKey && !e.metaKey) e.stopPropagation();
  });

  /* =========================================================
   * Pot de pintura i comptagotes
   * ========================================================= */
  let hoverId = null; // element ressaltat amb el pot o el comptagotes
  let cpEyedrop = false; // comptagotes del selector de color actiu
  let eyedropPrev = 'selection'; // eina a la qual es torna després del comptagotes

  /** Punt dins de la forma (rectangle, rombe o el·lipse), tingui fons o no. */
  function insideShapeGeom(el, wx, wy) {
    if (el.type === 'freedraw') return R.insideFreedraw(el, wx - el.x, wy - el.y);
    if (el.angle) {
      const c = R.elCenter(el);
      [wx, wy] = rotPt(wx, wy, c[0], c[1], -el.angle);
    }
    const lx = wx - el.x, ly = wy - el.y, hw = el.w / 2, hh = el.h / 2;
    if (lx < 0 || ly < 0 || lx > el.w || ly > el.h) return false;
    if (el.type === 'ellipse') return hw > 0 && hh > 0 && ((lx - hw) / hw) ** 2 + ((ly - hh) / hh) ** 2 <= 1;
    if (el.type === 'diamond') return hw > 0 && hh > 0 && Math.abs(lx - hw) / hw + Math.abs(ly - hh) / hh <= 1;
    if (el.type === 'path') return R.insidePath(el, lx, ly);
    if (el.type === 'polygon') return R.insidePolygonEl(el, lx, ly);
    return true;
  }
  /** Element de més amunt sota el punter; l'interior de les formes compta encara que no tinguin fons. */
  function bucketHit(wx, wy) {
    const tol = (touchy() ? 12 : 6) / S.view.zoom;
    for (let i = S.elements.length - 1; i >= 0; i--) {
      const el = S.elements[i];
      if (hitElement(el, wx, wy, tol) || (FILLED.has(el.type) && insideShapeGeom(el, wx, wy))) return el;
    }
    return null;
  }

  /* --- Pot de pintura --- */
  function paintEl(el) {
    if (drag.origs.has(el.id)) return;
    if (el.locked) { drag.reason = drag.reason || 'locked'; return; }
    const tgt = S.style.bucketTarget;
    if (el.type === 'image') { drag.reason = drag.reason || 'image'; return; }
    if (tgt === 'fill') {
      if (!FILLED.has(el.type)) { drag.reason = drag.reason || 'nofill'; return; }
      if (el.type === 'freedraw' && !R.freedrawLoop(el)) { drag.reason = drag.reason || 'notclosed'; return; }
      if (el.type === 'note') {
        if (S.style.fill === 'transparent') { drag.reason = drag.reason || 'notefill'; return; }
        if (el.fill === S.style.fill) { drag.reason = drag.reason || 'same'; return; }
        drag.origs.set(el.id, { fill: el.fill });
        el.fill = S.style.fill;
        bump(el);
        return;
      }
      if (el.fill === S.style.fill && (el.fillStyle === S.style.fillStyle || S.style.fill === 'transparent')) { drag.reason = drag.reason || 'same'; return; }
      drag.origs.set(el.id, { fill: el.fill, fillStyle: el.fillStyle });
      el.fill = S.style.fill;
      el.fillStyle = S.style.fillStyle;
    } else {
      let c = S.style.stroke;
      if (c === 'transparent' && !SHAPES.has(el.type)) { drag.reason = drag.reason || 'notransparent'; return; }
      if (el.stroke === c) { drag.reason = drag.reason || 'same'; return; }
      drag.origs.set(el.id, { stroke: el.stroke });
      el.stroke = c;
    }
    bump(el);
  }
  function paintAt(wx, wy) {
    const el = bucketHit(wx, wy);
    if (el) paintEl(el);
  }
  function paintAlong(wx, wy) {
    const dx = wx - drag.lx, dy = wy - drag.ly;
    const n = Math.max(1, Math.ceil((Math.hypot(dx, dy) * S.view.zoom) / 6));
    for (let i = 1; i <= n; i++) paintAt(drag.lx + (dx * i) / n, drag.ly + (dy * i) / n);
    drag.lx = wx;
    drag.ly = wy;
  }
  function finishPaint(d) {
    if (d.origs.size) { commit(); return; }
    const msg = {
      nofill: 'Les línies i el text no tenen fons. Tria «Traç» a «Pinta» per canviar-ne el color.',
      notclosed: 'Aquest traç de llapis no està tancat: perquè tingui fons, l\'inici ha de tocar el final o el traç s\'ha de creuar.',
      notefill: 'Els pòsits sempre tenen color: tria un color de fons per pintar-los.',
      notransparent: 'El traç transparent només es pot posar a les formes.',
      image: 'Les imatges no es poden pintar.',
      locked: 'Aquest element està bloquejat: desbloqueja\'l (clic dret o toc llarg a sobre) per pintar-lo.',
    }[d.reason];
    if (msg) toast(msg, 4000);
  }

  /* --- Comptagotes --- */
  const imgSampler = new Map();
  /** Color d'un píxel d'una imatge inserida (o null si és transparent). */
  async function getSampler(fileId) {
    const src = files[fileId];
    if (!src) return null;
    let entry = imgSampler.get(fileId);
    if (!entry || entry.src !== src) {
      const img = new Image();
      img.src = src;
      try { await img.decode(); } catch (_) { return null; }
      const c = document.createElement('canvas');
      c.width = img.naturalWidth || 1;
      c.height = img.naturalHeight || 1;
      const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(img, 0, 0);
      entry = { src, ctx: x, w: c.width, h: c.height };
      imgSampler.set(fileId, entry);
    }
    return entry;
  }
  function pixelHex(entry, px, py) {
    px = clamp(Math.floor(px), 0, entry.w - 1);
    py = clamp(Math.floor(py), 0, entry.h - 1);
    const d = entry.ctx.getImageData(px, py, 1, 1).data;
    if (d[3] < 16) return null;
    return '#' + [d[0], d[1], d[2]].map((n) => n.toString(16).padStart(2, '0')).join('');
  }
  async function sampleImage(el, wx, wy) {
    const entry = await getSampler(el.fileId);
    if (!entry) return null;
    if (el.angle) {
      const ce = R.elCenter(el);
      [wx, wy] = rotPt(wx, wy, ce[0], ce[1], -el.angle);
    }
    let u = (wx - el.x) / el.w, v = (wy - el.y) / el.h;
    if (el.flipX) u = 1 - u;
    if (el.flipY) v = 1 - v;
    return pixelHex(entry, u * entry.w, v * entry.h);
  }
  /** Color de la imatge de fons en un punt (o null si allà no n'hi ha). */
  async function sampleBgImage(wx, wy) {
    const b = S.bgImage;
    const entry = b && (await getSampler(b.fileId));
    if (!entry) return null;
    if (b.mode === 'tile') {
      const mod = (a, n) => ((a % n) + n) % n;
      return pixelHex(entry, mod(wx, entry.w), mod(wy, entry.h));
    }
    const [sx, sy] = toScreen(wx, wy);
    const s = b.mode === 'contain' ? Math.min(W / entry.w, H / entry.h) : Math.max(W / entry.w, H / entry.h);
    const ox = (W - entry.w * s) / 2, oy = (H - entry.h * s) / 2;
    const px = (sx - ox) / s, py = (sy - oy) / s;
    if (px < 0 || py < 0 || px >= entry.w || py >= entry.h) return null;
    return pixelHex(entry, px, py);
  }
  /**
   * Color de la pissarra en un punt: el fons d'una forma (si s'hi fa clic a dins i en té),
   * el traç de l'element, un píxel d'una imatge o, si no hi ha res, el fons de la pissarra.
   * Es retorna el color desat (el de tema clar), no el que es veu en tema fosc.
   */
  async function colorAt(wx, wy) {
    const el = bucketHit(wx, wy);
    if (el) {
      if (el.type === 'image') {
        const c = await sampleImage(el, wx, wy);
        if (c) return { color: c, kind: null, from: 'imatge' };
      } else {
        const hasFill = el.fill && el.fill !== 'transparent';
        const hasStroke = el.stroke && el.stroke !== 'transparent';
        if (FILLED.has(el.type) && hasFill && insideShapeGeom(el, wx, wy)) return { color: el.fill, kind: 'fill', from: 'fons' };
        if (hasStroke) return { color: el.stroke, kind: 'stroke', from: 'traç' };
        if (hasFill) return { color: el.fill, kind: 'fill', from: 'fons' };
      }
    }
    if (S.bgImage) {
      const c = await sampleBgImage(wx, wy);
      if (c) return { color: c, kind: null, from: 'imatge de fons' };
    }
    return { color: S.background || '#ffffff', kind: null, from: 'pissarra' };
  }

  /**
   * mode 'picker': el color va al selector de color obert.
   * mode 'bucket' (Alt+clic amb el pot): passa a ser el color amb què pinta el pot.
   * mode 'tool' (eina comptagotes): es desa com a color de traç o de fons i es torna a l'eina anterior.
   */
  async function eyedropAt(wx, wy, mode) {
    const res = await colorAt(wx, wy);
    const c = validBg(res.color) || res.color;
    if (!/^#[0-9a-f]{6}$/.test(c)) return;
    if (mode === 'picker') {
      setCpEyedrop(false);
      if (picker.key) pickerApplyColor(c);
      return;
    }
    const kind = mode === 'tool' && res.kind ? res.kind : S.style.bucketTarget;
    S.style[kind] = c;
    if (kind === 'stroke') S.style.lastStroke = c;
    if (mode === 'tool') S.style.bucketTarget = kind;
    saveSoon();
    toast('Color agafat: ' + c + ' (' + (kind === 'fill' ? 'fons' : 'traç') + ')');
    if (mode === 'tool') setTool(eyedropPrev && eyedropPrev !== 'eyedropper' ? eyedropPrev : 'selection');
    else updateProps();
  }

  function setCpEyedrop(on) {
    cpEyedrop = on;
    $('#cp-eyedrop').setAttribute('aria-pressed', String(on));
    if (!on) hoverId = null;
    setCursor(on ? EYEDROP_CURSOR : baseCursor());
    if (on && window.matchMedia('(pointer: coarse)').matches) toast('Toca un element o la pissarra per agafar-ne el color');
    requestRender();
  }

  /* --- Panell de propietats --- */
  const parseVal = (v) => (/^-?\d+(\.\d+)?$/.test(v) ? +v : v);
  propsEl.addEventListener('pointerdown', (e) => {
    // Evita que l'editor de text perdi el focus quan es canvia l'estil mentre s'escriu
    if (editing && e.target.closest('button')) e.preventDefault();
  });
  propsEl.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-value], button[data-angle], button[data-fit]');
    if (!b) return;
    if (b.dataset.angle != null) { setSelectionAngle(+b.dataset.angle, true); return; }
    if (b.dataset.fit) { setFillImageProp('fit', b.dataset.fit, true); return; }
    const group = b.closest('[data-key]');
    if (group) setProp(group.dataset.key, parseVal(b.dataset.value));
  });
  propsEl.addEventListener('input', (e) => {
    const t = e.target;
    if (t.id === 'rot-range') { setSelectionAngle(+t.value, false); return; }
    if (t.id === 'fimg-scale') { setFillImageProp('scale', +t.value, false); return; }
    const np = NUM_PROPS.find(([, id]) => id === '#' + t.id);
    if (np) {
      // Mentre s'escriu, el canvi es veu en directe (es desa a l'historial en confirmar)
      const v = parseFloat(String(t.value).replace(',', '.'));
      if (Number.isFinite(v) && (np[0] !== 'strokeWidth' || v > 0)) setProp(np[0], np[2](v), false);
      return;
    }
    if (t.type === 'range') setProp('opacity', +t.value, false);
    if (t.id === 'sides-input') {
      const n = Math.round(+t.value);
      if (n >= 3 && n <= 24) setProp('sides', n, false);
    }
  });
  // Retorn als camps numèrics: confirma i torna el teclat a la pissarra (perquè les dreceres funcionin)
  propsEl.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== 'Escape') return;
    const np = NUM_PROPS.find(([, id]) => id === '#' + e.target.id);
    if (!np) return;
    e.preventDefault();
    if (e.key === 'Escape') { e.target.value = ''; updateProps(); }
    e.target.blur();
  });
  propsEl.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'rot-range') { setSelectionAngle(+t.value, true); return; }
    if (t.id === 'fimg-scale') { setFillImageProp('scale', +t.value, true); return; }
    const np = NUM_PROPS.find(([, id]) => id === '#' + t.id);
    if (np) {
      const v = parseFloat(String(t.value).replace(',', '.'));
      if (Number.isFinite(v) && (np[0] !== 'strokeWidth' || v > 0)) { t.value = np[2](v); setProp(np[0], np[2](v)); }
      else updateProps();
      return;
    }
    if (t.id === 'rot-input') {
      const v = Math.round(+t.value);
      if (Number.isFinite(v)) setSelectionAngle(((v % 360) + 360) % 360, true);
      else updateProps();
      return;
    }
    if (t.type === 'range' && !editing) commit();
    if (t.id === 'sides-input') {
      t.value = R.clampSides(t.value);
      setProp('sides', +t.value);
    }
  });

  /* --- Barra d'eines --- */
  toolbar.addEventListener('click', (e) => {
    const b = e.target.closest('[data-tool]');
    if (!b) return;
    if (b.dataset.tool === 'lock') toggleLock();
    else setTool(b.dataset.tool);
  });

  /* --- Menú --- */
  let menuOpen = false;
  function openMenu() {
    menu.hidden = false;
    menuOpen = true;
    menuBtn.setAttribute('aria-expanded', 'true');
  }
  function closeMenu() {
    if (!menuOpen) return;
    menu.hidden = true;
    menuOpen = false;
    menuBtn.setAttribute('aria-expanded', 'false');
  }
  menuBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (menuOpen) closeMenu(); else openMenu();
  });
  document.addEventListener('pointerdown', (e) => {
    if (menuOpen && !menu.contains(e.target) && !menuBtn.contains(e.target) && !cpEl.contains(e.target)) closeMenu();
  }, true);

  /* --- Accions (botons amb data-action) --- */
  function runAction(a) {
    switch (a) {
      case 'open': openFilePicker(); break;
      case 'save': openSaveDialog(); break;
      case 'export': openExport(); break;
      case 'image': openImagePicker(); break;
      case 'grid': toggleGrid(); break;
      case 'minimap': toggleMinimap(); break;
      case 'present': startPresentation(0); break;
      case 'present-dialog': openPresentDialog(); break;
      case 'zen': toggleZen(); break;
      case 'theme': toggleTheme(); break;
      case 'fit': fitToContent(); break;
      case 'clear': clearCanvas(); break;
      case 'help': openHelp(false); break;
      case 'whats-new': openHelp(true); break;
      case 'new-board': openNewBoard(); break;
      case 'lib-add': addSelectionToLibrary(); break;
      case 'library': toggleLibrary(); break;
      case 'undo': undo(); break;
      case 'redo': redo(); break;
      case 'zoom-in': zoomStep(1); break;
      case 'zoom-out': zoomStep(-1); break;
      case 'zoom-reset': zoomTo(1); break;
      case 'front': case 'back': case 'forward': case 'backward': reorder(a); break;
      case 'duplicate': duplicateSelected(); break;
      case 'export-selection': openExport(); break;
      case 'link': startLinkEdit(); break;
      case 'merge-union': mergeSelected('union'); break;
      case 'merge-subtract': mergeSelected('subtract'); break;
      case 'merge-intersect': mergeSelected('intersect'); break;
      case 'merge-exclude': mergeSelected('exclude'); break;
      case 'rasterize': rasterizeSelected(); break;
      case 'group': groupSelected(); break;
      case 'ungroup': ungroupSelected(); break;
      case 'rotate-left': rotateSelectedBy(-Math.PI / 2); break;
      case 'rotate-right': rotateSelectedBy(Math.PI / 2); break;
      case 'flip-h': flipSelected('h'); break;
      case 'flip-v': flipSelected('v'); break;
      case 'delete': deleteSelected(); break;
      case 'lock': lockSelected(); break;
      case 'mosaic': openMosaicDialog(); break;
      case 'fill-image': pickFillImage(); break;
      case 'fill-image-remove': removeFillImage(); break;
      case 'crop': cropSelected(); break;
      case 'crop-reset': resetCropSelected(); break;
      case 'array': openArrayDialog(); break;
      case 'unlock-all': unlockAll(); break;
      case 'props-toggle': {
        const open = !propsEl.classList.contains('open');
        propsEl.classList.toggle('open', open);
        $('#props-toggle').setAttribute('aria-expanded', String(open));
        break;
      }
      default:
        if (a.indexOf('align-') === 0) alignSelected(a.slice(6));
        else if (a === 'distribute-h' || a === 'distribute-v') spreadSelected('distribute', a === 'distribute-h');
        else if (a === 'pack-h' || a === 'pack-v') spreadSelected('pack', a === 'pack-h');
        else if (a === 'pack-shape-h' || a === 'pack-shape-v') spreadSelected('packshape', a === 'pack-shape-h');
    }
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-action]');
    if (!b || b.disabled) return;
    if (menu.contains(b)) closeMenu();
    runAction(b.dataset.action);
  });

  /* --- Avisos --- */
  let toastTimer = 0;
  function toast(msg, ms) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), ms || 2600);
  }

  /* --- Confirmació --- */
  function confirmDialog(msg, okLabel) {
    const dlg = $('#confirm-dialog');
    $('#confirm-msg').textContent = msg;
    $('#confirm-ok').textContent = okLabel || 'D\'acord';
    dlg.returnValue = '';
    dlg.showModal();
    return new Promise((res) => {
      dlg.addEventListener('close', () => res(dlg.returnValue === 'ok'), { once: true });
    });
  }

  /* --- Nova pissarra --- */
  let pendingNew = false; // s'ha triat «Desa-la primer» i s'espera que es desi el fitxer
  function openNewBoard() {
    closeMenu();
    closeCtxMenu();
    if (editing) commitText();
    const n = S.elements.length;
    if (!n && !S.bgImage) { newBoard(); return; }
    const parts = [];
    if (n) parts.push(n === 1 ? '1 element' : n + ' elements');
    if (S.bgImage) parts.push('una imatge de fons');
    $('#new-msg').textContent = 'La pissarra actual té ' + parts.join(' i ') +
      (S.fileName ? ' («' + S.fileName + '»)' : '') + '. Vols desar-la en un fitxer abans de començar-ne una de nova? ' +
      'Si no la deses, es perdrà: la pissarra nova la substitueix en aquest navegador i no es pot desfer.';
    const dlg = $('#new-dialog');
    dlg.returnValue = '';
    dlg.showModal();
    $('#new-save').focus();
    dlg.addEventListener('close', () => {
      if (dlg.returnValue === 'discard') newBoard();
      else if (dlg.returnValue === 'save') {
        pendingNew = true;
        openSaveDialog();
      }
    }, { once: true });
  }
  /** Comença una pissarra buida: sense elements, ni fons, ni nom, amb la vista inicial i l'historial nou. */
  function newBoard() {
    if (editing) commitText();
    if (renamingFrameId) endRenameFrame(false);
    linkEditId = null;
    S.elements = [];
    S.selected = new Set();
    S.editingGroup = null;
    setBackground(null);
    setBgImage(null);
    setFileName(null);
    for (const k of Object.keys(files)) delete files[k];
    S.view = { x: 0, y: 0, zoom: 1 };
    history.stack = [];
    history.index = -1;
    commit();
    afterViewChange();
    updateProps();
    toast('Pissarra nova');
  }

  async function clearCanvas() {
    if (!S.elements.length) return;
    const ok = await confirmDialog('Vols esborrar tot el dibuix? Ho podràs desfer amb Ctrl+Z.', 'Neteja');
    if (!ok) return;
    if (editing) commitText();
    S.elements = [];
    S.selected.clear();
    setFileName(null); // un llenç net és un dibuix nou
    commit();
  }

  /* =========================================================
   * Teclat
   * ========================================================= */
  const TOOL_KEYS = {
    v: 'selection', 1: 'selection', h: 'hand', r: 'rectangle', 2: 'rectangle', d: 'diamond', 3: 'diamond',
    o: 'ellipse', 4: 'ellipse', a: 'arrow', 5: 'arrow', l: 'line', 6: 'line', p: 'freedraw', 7: 'freedraw',
    t: 'text', 8: 'text', n: 'note', f: 'frame', k: 'polygon', j: 'monotile', 9: 'image', e: 'eraser', 0: 'eraser', b: 'bucket', i: 'eyedropper',
  };
  function isTypingTarget(t) {
    if (!t) return false;
    if (t.tagName === 'TEXTAREA' || t.isContentEditable) return true;
    return t.tagName === 'INPUT' && !['checkbox', 'radio', 'range', 'color', 'button'].includes(t.type);
  }

  window.addEventListener('keydown', (e) => {
    if (pres) { if (!presBar.contains(e.target) || (e.key !== 'Enter' && e.key !== ' ')) presKey(e); return; }
    if (isTypingTarget(e.target)) return;
    if ($('dialog[open]')) return;
    if (cropSess && (e.key === 'Enter' || e.key === 'Escape')) { e.preventDefault(); endCrop(); return; }
    if (cropSess && (e.ctrlKey || e.metaKey) && /^[zy]$/i.test(e.key)) endCrop();
    const mod = e.ctrlKey || e.metaKey;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;

    if (e.code === 'Space' && !mod) {
      e.preventDefault();
      if (!spaceDown) { spaceDown = true; if (!drag) setCursor('grab'); }
      return;
    }

    if (mod) {
      if (k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
      if (k === 'y') { e.preventDefault(); redo(); return; }
      if (k === 'a') { e.preventDefault(); setTool('selection'); S.editingGroup = null; setSelection(S.elements.map((el) => el.id)); return; }
      if (k === 'g') { e.preventDefault(); if (e.shiftKey) ungroupSelected(); else groupSelected(); return; }
      if (k === 'd') { e.preventDefault(); duplicateSelected(); return; }
      if (k === 'k') { e.preventDefault(); startLinkEdit(); return; }
      if (k === 'l' && e.shiftKey && !e.altKey) { e.preventDefault(); if (S.selected.size) lockSelected(); else unlockAll(); return; }
      if (e.altKey && !e.shiftKey && S.selected.size) {
        const mop = { KeyU: 'union', KeyS: 'subtract', KeyI: 'intersect', KeyX: 'exclude' }[e.code];
        if (mop) { e.preventDefault(); mergeSelected(mop); return; }
      }
      if (k === 's') { e.preventDefault(); openSaveDialog(); return; }
      if (k === 'o') { e.preventDefault(); openFilePicker(); return; }
      if (k === 'e' && e.shiftKey) { e.preventDefault(); openExport(); return; }
      if (k === '=' || k === '+') { e.preventDefault(); zoomStep(1); return; }
      if (k === '-') { e.preventDefault(); zoomStep(-1); return; }
      if (k === '0') { e.preventDefault(); zoomTo(1); return; }
      if (e.code === 'BracketRight') { e.preventDefault(); reorder(e.shiftKey ? 'front' : 'forward'); return; }
      if (e.code === 'BracketLeft') { e.preventDefault(); reorder(e.shiftKey ? 'back' : 'backward'); return; }
      return;
    }

    if (e.altKey && e.shiftKey && e.code === 'KeyD') { e.preventDefault(); toggleTheme(); return; }
    if (e.altKey && e.shiftKey && e.code === 'KeyR') { e.preventDefault(); rotateSelectedBy(-Math.PI / 2); return; }
    if (e.altKey && e.shiftKey && e.code === 'KeyC') { e.preventDefault(); copyAsPng(); return; }
    if (e.altKey && e.shiftKey && e.code === 'KeyP') { e.preventDefault(); startPresentation(0); return; }
    if (e.shiftKey && !e.altKey && !mod && e.code === 'KeyL') { e.preventDefault(); toggleLibrary(); return; }
    if (e.altKey && e.shiftKey && (e.code === 'KeyH' || e.code === 'KeyV') && S.selected.size) { e.preventDefault(); spreadSelected('distribute', e.code === 'KeyH'); return; }
    if (e.altKey && !e.shiftKey && !mod && e.code === 'KeyZ') { e.preventDefault(); toggleZen(); return; }
    if (e.shiftKey && e.code === 'Digit1') { e.preventDefault(); fitToContent(); return; }
    if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) { e.preventDefault(); ctxFromKeyboard(); return; }
    if (e.altKey) return;

    switch (e.key) {
      case 'Delete':
      case 'Backspace':
        if (S.selected.size) { e.preventDefault(); deleteSelected(); }
        return;
      case 'Escape':
        if (cpEyedrop) { setCpEyedrop(false); return; }
        if (picker.key) { closePicker(); return; }
        if (drag) cancelDrag();
        else if (menuOpen) closeMenu();
        else if (S.editingGroup) {
          // Surt del grup i el deixa seleccionat
          const g = S.editingGroup;
          S.editingGroup = null;
          setSelection(expandToUnits(groupMembers(g).map((el) => el.id)));
        } else { setSelection([]); setTool('selection'); }
        return;
      case 'Enter': {
        const sel = selectedEls();
        if (sel.length === 1 && (sel[0].type === 'text' || sel[0].type === 'note')) { e.preventDefault(); startEditText(sel[0], false); }
        else if (sel.length === 1 && sel[0].type === 'frame') { e.preventDefault(); startRenameFrame(sel[0]); }
        else if (sel.length === 1 && sel[0].type === 'image') { e.preventDefault(); startCrop(sel[0]); }
        return;
      }
      case 'ArrowLeft': case 'ArrowRight': case 'ArrowUp': case 'ArrowDown': {
        if (!S.selected.size) return;
        e.preventDefault();
        // Pas triat al menú (o una casella si hi ha la quadrícula); amb Maj, 10 vegades més
        const base = S.grid ? GRID : S.nudge;
        const st = e.shiftKey ? base * 10 : base;
        const dx = e.key === 'ArrowLeft' ? -st : e.key === 'ArrowRight' ? st : 0;
        const dy = e.key === 'ArrowUp' ? -st : e.key === 'ArrowDown' ? st : 0;
        nudge(dx, dy);
        return;
      }
      case '?':
        openHelp(false);
        return;
    }
    if (e.shiftKey && !drag && S.selected.size) {
      if (e.code === 'KeyH') { e.preventDefault(); flipSelected('h'); return; }
      if (e.code === 'KeyV') { e.preventDefault(); flipSelected('v'); return; }
      if (e.code === 'KeyR') { e.preventDefault(); rotateSelectedBy(Math.PI / 2); return; }
    }
    if (e.shiftKey || drag) return;
    if (k === 'q') { toggleLock(); return; }
    if (k === 'g') { toggleGrid(); return; }
    if (k === 'm') { toggleMinimap(); return; }
    const tool = TOOL_KEYS[k];
    if (tool) setTool(tool);
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') { spaceDown = false; if (!drag) setCursor(baseCursor()); }
  });
  window.addEventListener('blur', () => { spaceDown = false; });

  /* =========================================================
   * Porta-retalls
   * ========================================================= */
  /**
   * Identificador d'aquesta pissarra (un per navegador). Viatja amb el que es copia per saber,
   * en enganxar, si ve d'una altra pissarra i cal adaptar-ne la mida al zoom d'aquí.
   */
  const BOARD_ID = (() => {
    let id = null;
    try { id = localStorage.getItem('pissarra:board'); } catch (_) { /* sense emmagatzematge */ }
    if (!id) {
      id = 'b_' + uid() + uid();
      try { localStorage.setItem('pissarra:board', id); } catch (_) { /* res */ }
    }
    return id;
  })();
  function clipboardPayload(els) {
    return JSON.stringify({
      type: 'pissarra/clipboard', elements: serialize(els), files: usedFiles(els),
      zoom: S.view.zoom, board: BOARD_ID, app: VERSION,
    });
  }
  document.addEventListener('copy', (e) => {
    if (isTypingTarget(document.activeElement) || editing) return;
    const sel = selectedEls();
    if (!sel.length) return;
    memClip = clipboardPayload(sel);
    e.clipboardData.setData('text/plain', memClip);
    e.preventDefault();
  });
  document.addEventListener('cut', (e) => {
    if (isTypingTarget(document.activeElement) || editing) return;
    const sel = selectedEls();
    if (!sel.length) return;
    memClip = clipboardPayload(sel);
    e.clipboardData.setData('text/plain', memClip);
    e.preventDefault();
    deleteSelected();
  });
  document.addEventListener('paste', (e) => {
    if (isTypingTarget(document.activeElement) || editing || $('dialog[open]')) return;
    const dt = e.clipboardData;
    if (!dt) return;
    const img = Array.from(dt.files || []).find((f) => f.type.indexOf('image/') === 0);
    if (img) { e.preventDefault(); insertImageFile(img, pastePoint()); return; }
    const txt = dt.getData('text/plain');
    if (txt) { e.preventDefault(); pasteText(txt); }
  });
  function pastePoint() {
    if (ctxPasteAt) return ctxPasteAt.slice();
    return pointerOverCanvas && lastWorldPointer ? lastWorldPointer.slice() : viewCenter();
  }
  function pasteText(txt) {
    let data = null;
    try { data = JSON.parse(txt); } catch (_) { /* text normal */ }
    if (data && data.type === 'pissarra/clipboard' && Array.isArray(data.elements)) {
      // D'una altra pissarra: es manté la mida que tenia a la pantalla en copiar-ho
      const foreign = data.board && data.board !== BOARD_ID && +data.zoom > 0;
      const n = pasteElements(data.elements, data.files, foreign ? +data.zoom : null);
      const vnote = newerVersionNote(data.app, data.elements.length - (n || 0));
      if (vnote) toast('S\'ha enganxat. ' + vnote, 7000);
      return;
    }
    if (data && (data.type === 'excalidraw/clipboard' || data.type === 'excalidraw') && Array.isArray(data.elements)) {
      const r = fromExcalidraw(data);
      pasteElements(r.elements, r.files);
      return;
    }
    const [x, y] = pastePoint();
    const el = newElement('text', x, y, { text: txt.replace(/\r\n?/g, '\n').replace(/\s+$/, ''), textAlign: 'left' });
    measureTextEl(el);
    el.x -= el.w / 2;
    el.y -= el.h / 2;
    S.elements.push(el);
    setTool('selection');
    setSelection([el.id]);
    commit();
  }
  /* =========================================================
   * Enllaços dels elements
   * ========================================================= */
  /**
   * Adreça segura per a un enllaç: http(s), mailto o tel. Si no porta protocol s'hi afegeix
   * https:// (o mailto: si és una adreça de correu). Retorna '' si és buida i null si no és vàlida.
   */
  function sanitizeUrl(v) {
    v = String(v == null ? '' : v).trim();
    if (!v) return '';
    if (/^[^\s@/:]+@[^\s@/:]+\.[^\s@/:]+$/.test(v)) v = 'mailto:' + v;
    if (/^(https?:|mailto:|tel:)/i.test(v)) {
      try {
        const u = new URL(v);
        if (/^https?:$/.test(u.protocol) && !u.hostname) return null;
        return u.href;
      } catch (_) { return null; }
    }
    // Qualsevol altre protocol (javascript:, data:…) es rebutja; «host:port» es permet
    if (/^[a-z][a-z0-9+.-]*:/i.test(v) && !/^[^:/]+:\d+(\/|$)/.test(v)) return null;
    try {
      const u = new URL('https://' + v.replace(/^\/+/, ''));
      if (!u.hostname.includes('.') && u.hostname !== 'localhost') return null;
      return u.href;
    } catch (_) { return null; }
  }
  /** Adreça més curta per mostrar-la (sense https:// ni la barra final). */
  function prettyUrl(u) {
    let s = String(u || '').replace(/^https?:\/\//i, '').replace(/^mailto:/i, '').replace(/\/$/, '');
    try { s = decodeURI(s); } catch (_) { /* es deixa tal qual */ }
    return s;
  }
  function openLink(url) {
    const u = sanitizeUrl(url);
    if (!u) return;
    const a = document.createElement('a');
    a.href = u;
    if (/^https?:/i.test(u)) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  /* --- Botonet d'enllaç a la cantonada dels elements --- */
  const LINK_PATH = new Path2D('M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1');
  const BADGE_R = 11;
  let linkBadges = [];
  let linkHoverId = null;
  function drawLinkBadges(th) {
    linkBadges = [];
    const hidden = drag && drag.type !== 'focus' && drag.type !== 'pan';
    for (const el of S.elements) {
      if (!el.link || el._editing || S.selected.has(el.id) || erasing.has(el.id)) continue;
      const b = R.getBounds(el);
      const [sx, sy] = toScreen(b.x + b.w, b.y);
      const cx = Math.round(sx + 4), cy = Math.round(sy - 4);
      if (cx < -BADGE_R || cy < -BADGE_R || cx > W + BADGE_R || cy > H + BADGE_R) continue;
      linkBadges.push({ el, x: cx, y: cy });
      if (hidden) continue;
      const hot = el.id === linkHoverId;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, BADGE_R, 0, TAU);
      ctx.fillStyle = hot ? th.accent : S.theme === 'dark' ? '#1f2026' : '#ffffff';
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = th.accent;
      ctx.stroke();
      ctx.translate(cx - 7.2, cy - 7.2);
      ctx.scale(0.6, 0.6);
      ctx.lineWidth = 2.3;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = hot ? (S.theme === 'dark' ? '#121316' : '#ffffff') : th.accent;
      ctx.stroke(LINK_PATH);
      ctx.restore();
    }
  }
  /* Cadenat sobre l'element bloquejat que hi ha sota el punter */
  const LOCK_PATH = new Path2D('M5 10.5h14v10H5zM8 10.5V7.5a4 4 0 0 1 8 0v3');
  function drawLockBadge(th) {
    if (!lockHoverId || (drag && drag.type !== 'focus')) return;
    const el = byId(lockHoverId);
    if (!el || !el.locked || S.tool !== 'selection') return;
    const b = R.getBounds(el);
    const [x1, y1] = toScreen(b.x, b.y);
    const [x2] = toScreen(b.x + b.w, b.y);
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1;
    ctx.strokeStyle = th.accent;
    ctx.globalAlpha = 0.6;
    const [, y2] = toScreen(b.x, b.y + b.h);
    ctx.strokeRect(Math.round(x1) - 4.5, Math.round(y1) - 4.5, Math.round(x2 - x1) + 9, Math.round(y2 - y1) + 9);
    ctx.restore();
    const cx = Math.round(x2 + 4 - (el.link ? BADGE_R * 2 + 6 : 0)), cy = Math.round(y1 - 4);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, BADGE_R, 0, TAU);
    ctx.fillStyle = S.theme === 'dark' ? '#1f2026' : '#ffffff';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = th.accent;
    ctx.stroke();
    ctx.translate(cx - 7.2, cy - 7.6);
    ctx.scale(0.6, 0.6);
    ctx.lineWidth = 2.3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = th.accent;
    ctx.stroke(LOCK_PATH);
    ctx.restore();
  }
  function linkBadgeAt(sx, sy) {
    const r = BADGE_R + (touchy() ? 8 : 2);
    for (let i = linkBadges.length - 1; i >= 0; i--) {
      const b = linkBadges[i];
      if (Math.hypot(sx - b.x, sy - b.y) <= r) return b;
    }
    return null;
  }
  const linkTip = $('#link-tip');
  function setLinkHover(badge) {
    const id = badge ? badge.el.id : null;
    if (id === linkHoverId) return;
    linkHoverId = id;
    if (badge) {
      linkTip.textContent = prettyUrl(badge.el.link);
      linkTip.hidden = false;
      const w = linkTip.offsetWidth;
      linkTip.style.left = clamp(badge.x + BADGE_R + 6, 8, W - w - 8) + 'px';
      linkTip.style.top = Math.max(8, badge.y - 12) + 'px';
    } else linkTip.hidden = true;
    requestRender();
  }

  /* --- Barra de l'enllaç de l'element seleccionat --- */
  const linkBar = $('#link-bar');
  const lbView = $('#lb-view');
  const lbForm = $('#lb-form');
  const lbInput = $('#lb-input');
  const lbUrl = $('#lb-url');
  const lbErr = $('#lb-err');
  let linkEditId = null;
  const linkTarget = () => { const sel = selectedEls(); return sel.length === 1 ? sel[0] : null; };

  /** Espai lliure del llenç entre les barres de dalt i les de baix (coordenades de pantalla). */
  function uiEdges() {
    const ar = app.getBoundingClientRect();
    let top = menuBtn.getBoundingClientRect().bottom - ar.top;
    let bottom = H;
    const tb = toolbar.getBoundingClientRect();
    if (tb.top - ar.top > H / 2) bottom = Math.min(bottom, tb.top - ar.top);
    else top = Math.max(top, tb.bottom - ar.top);
    for (const g of $$('.bottom-bar > :not(.minimap)')) {
      const r = g.getBoundingClientRect();
      if (r.height) bottom = Math.min(bottom, r.top - ar.top);
    }
    return { top, bottom };
  }

  function syncLinkBar() {
    const el = linkTarget();
    if (linkEditId && (!el || el.id !== linkEditId)) linkEditId = null;
    const busy = drag && drag.type !== 'focus';
    const show = el && !editing && !busy && S.tool === 'selection' && (el.link || linkEditId === el.id) && !$('dialog[open]');
    if (!show) { if (!linkBar.hidden) linkBar.hidden = true; return; }
    const editMode = linkEditId === el.id;
    lbView.hidden = editMode;
    lbForm.hidden = !editMode;
    if (!editMode) {
      if (lbUrl.getAttribute('href') !== el.link) {
        lbUrl.href = el.link;
        lbUrl.textContent = prettyUrl(el.link);
        lbUrl.target = /^https?:/i.test(el.link) ? '_blank' : '';
      }
      lbErr.hidden = true;
    }
    linkBar.hidden = false;
    const b = R.getBounds(el);
    const [x1, y1] = toScreen(b.x, b.y);
    const [x2, y2] = toScreen(b.x + b.w, b.y + b.h);
    const bw = linkBar.offsetWidth, bh = linkBar.offsetHeight;
    const edges = uiEdges();
    const left = clamp((x1 + x2) / 2 - bw / 2, 8, Math.max(8, W - bw - 8));
    let top = y2 + 16;
    // Si no hi cap a sota, a sobre (deixant lloc per a la nansa de girar)
    if (top + bh > edges.bottom - 8) top = y1 - 44 - bh;
    top = clamp(top, edges.top + 8, Math.max(edges.top + 8, edges.bottom - bh - 8));
    linkBar.style.left = Math.round(left) + 'px';
    linkBar.style.top = Math.round(top) + 'px';
  }

  function startLinkEdit() {
    if (editing) commitText();
    const el = linkTarget();
    if (!el) {
      toast(S.selected.size
        ? 'L\'enllaç es posa a un sol element. Per triar un element d\'un grup, fes-hi doble clic.'
        : 'Selecciona un element per afegir-hi un enllaç.', 4500);
      return;
    }
    closeMenu();
    linkEditId = el.id;
    lbInput.value = el.link || '';
    lbErr.hidden = true;
    syncLinkBar();
    lbInput.focus({ preventScroll: true });
    lbInput.select();
  }
  /** Desa l'enllaç escrit. Amb quiet, si no és vàlid es descarta sense avisar. */
  function applyLink(quiet) {
    const el = byId(linkEditId);
    if (!el) { linkEditId = null; return; }
    const u = sanitizeUrl(lbInput.value);
    if (u === null) {
      if (quiet) { linkEditId = null; requestRender(); return; }
      lbErr.textContent = 'Aquesta adreça no és vàlida. Escriu-la com «exemple.cat» o «https://exemple.cat».';
      lbErr.hidden = false;
      lbInput.focus();
      return;
    }
    linkEditId = null;
    if (document.activeElement === lbInput) lbInput.blur();
    if (!u) { removeLink(el); return; }
    if (el.link !== u) { el.link = u; bump(el); commit(); }
    requestRender();
  }
  function removeLink(el) {
    linkEditId = null;
    if (el && el.link) {
      delete el.link;
      bump(el);
      commit();
      toast('S\'ha tret l\'enllaç');
    }
    requestRender();
  }
  lbForm.addEventListener('submit', (e) => { e.preventDefault(); applyLink(false); });
  lbInput.addEventListener('input', () => { lbErr.hidden = true; });
  lbInput.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      linkEditId = null;
      lbInput.blur();
      requestRender();
    }
  });
  $('#lb-edit').addEventListener('click', startLinkEdit);
  $('#lb-remove').addEventListener('click', () => removeLink(linkTarget()));

  /* =========================================================
   * Posició de la barra d'eines (a dalt o a baix)
   * ========================================================= */
  const mqPhone = window.matchMedia('(max-width: 640px)');
  /** Sense preferència: a dalt a l'ordinador i la tauleta, i a baix al mòbil (a l'abast del polze). */
  const toolbarPos = () => S.toolbarPos || (mqPhone.matches ? 'bottom' : 'top');
  function applyToolbarPos() {
    if (S.toolbarPos) document.documentElement.dataset.toolbar = S.toolbarPos;
    else delete document.documentElement.dataset.toolbar;
    requestAnimationFrame(() => placeActionBar());
    const pos = toolbarPos();
    for (const b of $$('#tbpos-seg [data-tbpos]')) {
      const on = b.dataset.tbpos === pos;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    }
    requestRender();
  }
  $('#tbpos-seg').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tbpos]');
    if (!b) return;
    S.toolbarPos = b.dataset.tbpos;
    applyToolbarPos();
    saveSoon();
  });
  if (mqPhone.addEventListener) mqPhone.addEventListener('change', () => { applyToolbarPos(); updateUI(); });

  /* =========================================================
   * Llibreria d'elements personalitzats
   * Es desa al navegador (a part del dibuix), i serveix per a qualsevol pissarra.
   * ========================================================= */
  const LIB_KEY = 'pissarra:library';
  const LIB_EXT = '.pissarralib';
  const libEl = $('#library');
  const libGrid = $('#lib-grid');
  const libMenu = $('#lib-menu');
  const libSearch = $('#lib-search');
  const libThumbs = new Map(); // id + tema → imatge en miniatura
  const validLibItem = (it) => it && typeof it.id === 'string' && Array.isArray(it.elements) && it.elements.length > 0;
  let library = (() => {
    try {
      const d = JSON.parse(localStorage.getItem(LIB_KEY) || 'null');
      return d && Array.isArray(d.items) ? d.items.filter(validLibItem) : [];
    } catch (_) { return []; }
  })();
  function saveLibrary() {
    try {
      localStorage.setItem(LIB_KEY, JSON.stringify({ version: 1, app: VERSION, items: library }));
      return true;
    } catch (_) {
      toast('La llibreria no cap al navegador (massa imatges?). Exporta-la per no perdre-la.', 6000);
      return false;
    }
  }

  /* --- Noms a l'atzar: un nom i un adjectiu que hi concorda --- */
  const RN_M = ['Núvol', 'Estel', 'Riu', 'Bosc', 'Far', 'Cargol', 'Drac', 'Pi', 'Vaixell', 'Globus', 'Llamp', 'Roure', 'Gat', 'Mussol', 'Coet'];
  const RN_F = ['Lluna', 'Estrella', 'Guineu', 'Balena', 'Muntanya', 'Onada', 'Ploma', 'Papallona', 'Illa', 'Bombolla', 'Brúixola', 'Tortuga', 'Flor', 'Clau', 'Espurna'];
  const RN_A = [['blau', 'blava'], ['verd', 'verda'], ['vermell', 'vermella'], ['daurat', 'daurada'], ['petit', 'petita'],
    ['valent', 'valenta'], ['tranquil', 'tranquil·la'], ['brillant', 'brillant'], ['alegre', 'alegre'], ['lleuger', 'lleugera'],
    ['misteriós', 'misteriosa'], ['gegant', 'gegant'], ['curiós', 'curiosa'], ['rodó', 'rodona'], ['silenciós', 'silenciosa']];
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  function randomName() {
    for (let i = 0; i < 20; i++) {
      const fem = Math.random() < 0.5;
      const n = pick(fem ? RN_F : RN_M) + ' ' + pick(RN_A)[fem ? 1 : 0];
      if (!library.some((it) => it.name === n)) return n;
    }
    return 'Element ' + (library.length + 1);
  }
  function uniqueName(n, exceptId) {
    const taken = (x) => library.some((it) => it.name === x && it.id !== exceptId);
    if (!taken(n)) return n;
    let k = 2;
    while (taken(n + ' (' + k + ')')) k++;
    return n + ' (' + k + ')';
  }

  /* --- Diàleg per demanar un nom --- */
  const dlgPrompt = $('#prompt-dialog');
  const promptInput = $('#prompt-input');
  function promptDialog(o) {
    $('#prompt-title').textContent = o.title;
    $('#prompt-label').textContent = o.label;
    $('#prompt-hint').textContent = o.hint || '';
    $('#prompt-hint').hidden = !o.hint;
    $('#prompt-suffix').textContent = o.suffix || '';
    $('#prompt-suffix').hidden = !o.suffix;
    $('#prompt-ok').textContent = o.ok || 'D\'acord';
    promptInput.value = o.value || '';
    promptInput.placeholder = o.placeholder || '';
    dlgPrompt.returnValue = '';
    dlgPrompt.showModal();
    promptInput.focus();
    promptInput.select();
    return new Promise((res) => {
      dlgPrompt.addEventListener('close', () => res(dlgPrompt.returnValue === 'ok' ? promptInput.value : null), { once: true });
    });
  }
  promptInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); dlgPrompt.close('ok'); }
  });

  /* --- Panell --- */
  function openLibrary() {
    closeMenu();
    closeCtxMenu();
    libEl.hidden = false;
    $('#lib-btn').setAttribute('aria-pressed', 'true');
    renderLibrary();
  }
  function closeLibrary() {
    libEl.hidden = true;
    libMenu.hidden = true;
    $('#lib-btn').setAttribute('aria-pressed', 'false');
  }
  const toggleLibrary = () => (libEl.hidden ? openLibrary() : closeLibrary());

  function libThumb(item) {
    const key = item.id + '|' + S.theme + '|' + (item.v || 0);
    let url = libThumbs.get(key);
    if (url) return url;
    try {
      const els = item.elements.filter(isValidElement).map(normalizeElement);
      const svg = R.toSVG(els, { theme: S.theme, bg: false, scale: 1, files: item.files || {}, pad: 6 });
      url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    } catch (_) { url = ''; }
    libThumbs.set(key, url);
    return url;
  }
  function renderLibrary() {
    if (libEl.hidden) return;
    const q = libSearch.value.trim().toLowerCase();
    const list = library.filter((it) => !q || (it.name || '').toLowerCase().includes(q));
    libGrid.textContent = '';
    $('#lib-empty').hidden = library.length > 0;
    $('#lib-noresults').hidden = !library.length || list.length > 0;
    $('#lib-export').disabled = !library.length;
    $('#lib-add').disabled = !S.selected.size;
    $('#lib-count').textContent = library.length ? '(' + library.length + ')' : '';
    for (const it of list) {
      const card = document.createElement('div');
      card.className = 'lib-item';
      card.dataset.id = it.id;
      card.draggable = true;
      const th = document.createElement('button');
      th.type = 'button';
      th.className = 'lib-thumb';
      th.title = 'Insereix «' + it.name + '» (o arrossega-ho a la pissarra)';
      const img = document.createElement('img');
      img.alt = '';
      img.draggable = false;
      img.src = libThumb(it);
      th.appendChild(img);
      const meta = document.createElement('div');
      meta.className = 'lib-meta';
      const nm = document.createElement('span');
      nm.className = 'lib-name';
      nm.textContent = it.name;
      nm.title = it.name;
      const more = document.createElement('button');
      more.type = 'button';
      more.className = 'lib-more';
      more.setAttribute('aria-label', 'Opcions de «' + it.name + '»');
      more.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="18" cy="12" r="1.4"/></svg>';
      meta.append(nm, more);
      card.append(th, meta);
      libGrid.appendChild(card);
    }
  }
  const libItem = (id) => library.find((it) => it.id === id);

  function insertLibraryItem(it, at) {
    if (!it) return;
    if (editing) commitText();
    ctxPasteAt = at || null;
    try { pasteElements(JSON.parse(JSON.stringify(it.elements)), it.files || {}); } finally { ctxPasteAt = null; }
    if (W <= 640) closeLibrary(); // al mòbil, el panell taparia el que s'acaba d'inserir
  }

  async function addSelectionToLibrary() {
    if (editing) commitText();
    closeCtxMenu();
    const sel = withFrameChildren(S.elements.filter((el) => S.selected.has(el.id)));
    if (!sel.length) { toast('Selecciona el que vulguis afegir a la llibreria'); return; }
    const sug = randomName();
    const name = await promptDialog({
      title: 'Afegeix a la llibreria', label: 'Nom de l\'element', value: '', placeholder: sug, ok: 'Afegeix',
      hint: 'Si no hi poses cap nom, es dirà «' + sug + '».',
    });
    if (name === null) return;
    const item = {
      id: 'lib_' + uid(), name: uniqueName((name.trim() || sug).slice(0, 60)), created: Date.now(),
      elements: serialize(sel), files: usedFiles(sel),
    };
    library.unshift(item);
    if (!saveLibrary()) { library.shift(); return; }
    openLibrary();
    toast('«' + item.name + '» s\'ha afegit a la llibreria');
  }

  function libFileData(items) {
    return JSON.stringify({ type: 'pissarra-library', version: 1, app: VERSION, items });
  }
  function exportLibraryItem(it) {
    download(new Blob([libFileData([it])], { type: 'application/json' }), (cleanFileName(it.name) || 'element') + LIB_EXT);
    toast('S\'ha exportat «' + it.name + '»');
  }
  async function exportLibrary() {
    if (!library.length) return;
    const name = await promptDialog({
      title: 'Exporta la llibreria', label: 'Nom del fitxer', value: 'llibreria-pissarra', suffix: LIB_EXT, ok: 'Exporta',
      hint: library.length === 1 ? 'Es desarà 1 element.' : 'Es desaran els ' + library.length + ' elements.',
    });
    if (name === null) return;
    const clean = cleanFileName(name.replace(/\.pissarralib$/i, '')) || 'llibreria-pissarra';
    download(new Blob([libFileData(library)], { type: 'application/json' }), clean + LIB_EXT);
    toast('S\'ha exportat «' + clean + LIB_EXT + '»');
  }

  /** Afegeix a la llibreria els elements d'un fitxer (de Pissarra o de l'Excalidraw). Retorna quants. */
  function importLibraryData(d) {
    let incoming = [];
    if (d && d.type === 'pissarra-library' && Array.isArray(d.items)) incoming = d.items.filter(validLibItem);
    else if (d && d.type === 'excalidrawlib') {
      const raw = Array.isArray(d.libraryItems) ? d.libraryItems : Array.isArray(d.library) ? d.library.map((els) => ({ elements: els })) : [];
      for (const li of raw) {
        const conv = fromExcalidraw({ elements: li.elements || [], files: d.files || {} });
        if (conv.elements.length) incoming.push({ id: 'lib_' + uid(), name: li.name || '', elements: conv.elements, files: conv.files });
      }
    } else throw new Error('format');
    let added = 0;
    for (const src of incoming.slice().reverse()) {
      const it = {
        id: String(src.id), name: String(src.name || '').slice(0, 60), created: +src.created || Date.now(),
        elements: src.elements, files: src.files && typeof src.files === 'object' ? sanitizeFiles(src.files) : {},
      };
      const same = libItem(it.id);
      if (same && JSON.stringify(same.elements) === JSON.stringify(it.elements)) continue; // ja hi és
      if (same) it.id = 'lib_' + uid();
      it.name = uniqueName(it.name || randomName());
      library.unshift(it);
      added++;
    }
    if (added && !saveLibrary()) { library.splice(0, added); return 0; }
    return added;
  }
  async function importLibraryFile(file) {
    try {
      const n = importLibraryData(JSON.parse(await file.text()));
      openLibrary();
      toast(n ? (n === 1 ? 'S\'ha afegit 1 element a la llibreria' : 'S\'han afegit ' + n + ' elements a la llibreria') : 'Aquests elements ja eren a la llibreria');
      return true;
    } catch (_) {
      toast('Aquest fitxer no és una llibreria de Pissarra ni de l\'Excalidraw');
      return false;
    }
  }

  async function renameLibraryItem(it) {
    const name = await promptDialog({ title: 'Reanomena', label: 'Nom de l\'element', value: it.name, placeholder: it.name, ok: 'Desa' });
    if (name === null || !name.trim()) return;
    it.name = uniqueName(name.trim().slice(0, 60), it.id);
    saveLibrary();
    renderLibrary();
  }
  async function deleteLibraryItem(it) {
    const ok = await confirmDialog('Vols treure «' + it.name + '» de la llibreria?', 'Treu-lo');
    if (!ok) return;
    library = library.filter((x) => x.id !== it.id);
    saveLibrary();
    renderLibrary();
  }

  /* --- Esdeveniments del panell --- */
  $('#lib-btn').addEventListener('click', toggleLibrary);
  $('#lib-close').addEventListener('click', closeLibrary);
  $('#lib-add').addEventListener('click', addSelectionToLibrary);
  $('#lib-export').addEventListener('click', exportLibrary);
  const libFile = $('#file-lib');
  $('#lib-import').addEventListener('click', () => { libFile.value = ''; libFile.click(); });
  libFile.addEventListener('change', () => { const f = libFile.files && libFile.files[0]; if (f) importLibraryFile(f); });
  libSearch.addEventListener('input', renderLibrary);
  let libMenuFor = null;
  libGrid.addEventListener('click', (e) => {
    const card = e.target.closest('.lib-item');
    if (!card) return;
    const it = libItem(card.dataset.id);
    if (e.target.closest('.lib-more')) {
      const r = e.target.closest('.lib-more').getBoundingClientRect();
      const ar = app.getBoundingClientRect();
      libMenuFor = it;
      libMenu.hidden = false;
      const mw = libMenu.offsetWidth, mh = libMenu.offsetHeight;
      libMenu.style.left = clamp(r.right - ar.left - mw, 8, W - mw - 8) + 'px';
      libMenu.style.top = (r.bottom - ar.top + mh + 8 > H ? r.top - ar.top - mh - 4 : r.bottom - ar.top + 4) + 'px';
      $('button', libMenu).focus();
      return;
    }
    if (e.target.closest('.lib-thumb')) insertLibraryItem(it);
  });
  libMenu.addEventListener('click', (e) => {
    const b = e.target.closest('[data-lib]');
    if (!b || !libMenuFor) return;
    const it = libMenuFor;
    libMenu.hidden = true;
    libMenuFor = null;
    if (b.dataset.lib === 'insert') insertLibraryItem(it);
    else if (b.dataset.lib === 'rename') renameLibraryItem(it);
    else if (b.dataset.lib === 'export') exportLibraryItem(it);
    else if (b.dataset.lib === 'delete') deleteLibraryItem(it);
  });
  document.addEventListener('pointerdown', (e) => {
    if (!libMenu.hidden && !libMenu.contains(e.target) && !e.target.closest('.lib-more')) libMenu.hidden = true;
  }, true);
  libEl.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      if (!libMenu.hidden) libMenu.hidden = true; else closeLibrary();
    }
  });
  libMenu.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); libMenu.hidden = true; } });
  // Arrossegar un element de la llibreria a la pissarra
  libGrid.addEventListener('dragstart', (e) => {
    const card = e.target.closest('.lib-item');
    if (!card || !e.dataTransfer) return;
    e.dataTransfer.setData('application/x-pissarra-lib', card.dataset.id);
    e.dataTransfer.effectAllowed = 'copy';
  });

  /* =========================================================
   * Barra d'accions de la selecció (més d'un element)
   * Capes, gira i inverteix, alinea, distribueix i ajunta, fusiona i accions surten en una
   * barra sota la barra d'eines (o a sobre, si és a baix) i desapareixen del panell.
   * ========================================================= */
  const actionBar = $('#action-bar');
  const AB_KEYS = ['layers', 'transform', 'align', 'distribute', 'merge', 'actions'];
  const abGroups = {};
  (function buildActionBar() {
    for (const key of AB_KEYS) {
      const sec = $('[data-prop="' + key + '"]', propsEl);
      if (!sec) continue;
      const g = document.createElement('div');
      g.className = 'ab-group';
      g.setAttribute('role', 'group');
      const label = $('h3', sec).textContent;
      g.setAttribute('aria-label', label);
      const lab = document.createElement('span');
      lab.className = 'ab-label';
      lab.textContent = label;
      const box = document.createElement('div');
      box.className = 'ab-buttons';
      for (const b of $$('button[data-action]', sec)) {
        const c = b.cloneNode(true);
        c.removeAttribute('id');
        c.setAttribute('aria-label', (b.title || '').split(' — ')[0]);
        box.appendChild(c);
      }
      g.append(lab, box);
      actionBar.appendChild(g);
      abGroups[key] = g;
    }
  })();
  const actionBarOn = () => S.selected.size > 1 && !editing && !bucketMode() && !S.zen && !pres && S.tool === 'selection';
  /** Sincronitza la barra amb el panell (visibilitat i estat dels botons) i la col·loca. */
  function syncActionBar(secVis) {
    const on = actionBarOn();
    for (const key of AB_KEYS) {
      const sec = $('[data-prop="' + key + '"]', propsEl);
      if (on && sec) sec.hidden = true;
      if (abGroups[key]) abGroups[key].hidden = !(on && secVis[key]);
    }
    if (!on) { actionBar.hidden = true; document.documentElement.classList.remove('abar-bottom'); return; }
    for (const c of $$('button[data-action]', actionBar)) {
      const o = $('button[data-action="' + c.dataset.action + '"]', propsEl);
      if (!o) continue;
      c.disabled = o.disabled;
      c.hidden = o.hidden;
      if (c.title !== o.title) { c.title = o.title; c.setAttribute('aria-label', (o.title || '').split(' — ')[0]); }
    }
    actionBar.hidden = false;
    placeActionBar();
  }
  function placeActionBar() {
    if (actionBar.hidden) return;
    const ar = app.getBoundingClientRect();
    const tb = toolbar.getBoundingClientRect();
    const edges = uiEdges();
    // A l'ordinador, que no tapi el panell d'estil de l'esquerra
    let minLeft = 8;
    if (W > 640 && propsEl.classList.contains('visible')) minLeft = Math.max(minLeft, propsEl.getBoundingClientRect().right - ar.left + 8);
    actionBar.style.maxWidth = Math.max(160, W - minLeft - 8) + 'px';
    const bh = actionBar.offsetHeight;
    const atTop = tb.top - ar.top < H / 2;
    const top = atTop ? tb.bottom - ar.top + 8 : edges.bottom - bh - 8;
    // Que no tapi el minimapa: si són a la mateixa alçada, la barra s'acaba abans
    let maxRight = W - 8;
    if (!mmEl.hidden) {
      const m = mmEl.getBoundingClientRect();
      const mt = m.top - ar.top, mb = m.bottom - ar.top;
      if (m.height && top < mb && top + bh > mt) maxRight = Math.min(maxRight, m.left - ar.left - 8);
    }
    actionBar.style.maxWidth = Math.max(160, maxRight - minLeft) + 'px';
    const bw2 = actionBar.offsetWidth;
    const left = clamp(W / 2 - bw2 / 2, minLeft, Math.max(minLeft, maxRight - bw2));
    actionBar.style.left = Math.round(left) + 'px';
    actionBar.style.top = Math.round(top) + 'px';
    // Els avisos pugen per sobre de la barra quan és a baix
    document.documentElement.classList.toggle('abar-bottom', !atTop);
    if (!atTop) document.documentElement.style.setProperty('--abar-off', Math.round(H - top + 10) + 'px');
  }
  window.addEventListener('resize', () => requestAnimationFrame(() => { placeActionBar(); placeCropBar(); }));

  /* =========================================================
   * Mida escrita a mà (amplada i alçada)
   * ========================================================= */
  const sizeW = $('#size-w'), sizeH = $('#size-h'), sizeLock = $('#size-lock');
  /** Mida actual de la selecció: d'un sol element, la seva (sense girar); si no, la del requadre. */
  function selectionSize() {
    const sel = selectedEls();
    if (!sel.length) return null;
    if (sel.length === 1) {
      const el = sel[0];
      if (LINEAR.has(el.type) || el.type === 'freedraw') {
        const b = R.rawBounds(el);
        return { w: b.w, h: b.h, single: el, pts: true, b };
      }
      return { w: el.w, h: el.h, single: el };
    }
    const b = selectionBounds();
    return { w: b.w, h: b.h, b };
  }
  const fmtDim = (v) => String(Math.round(v * 10) / 10);
  function syncSizeInputs() {
    const s = selectionSize();
    if (!s) return;
    const textOnly = s.single && s.single.type === 'text';
    if (document.activeElement !== sizeW) sizeW.value = fmtDim(s.w);
    if (document.activeElement !== sizeH) sizeH.value = fmtDim(s.h);
    // Una línia recta horitzontal o vertical no té alçada (o amplada) per escalar
    sizeW.disabled = s.w < 0.05;
    sizeH.disabled = s.h < 0.05;
    const locked = textOnly || !!S.style.lockRatio;
    sizeLock.setAttribute('aria-pressed', String(locked));
    sizeLock.disabled = textOnly;
    sizeLock.title = textOnly ? 'El text sempre manté les proporcions (canvia la mida de la lletra)' : 'Mantén les proporcions';
  }
  /** Aplica una amplada o una alçada noves (amb les proporcions, si cal). */
  function applySize(which, value) {
    const s = selectionSize();
    if (!s || !(value > 0)) { syncSizeInputs(); return; }
    value = clamp(value, 1, 100000);
    let nw = s.w, nh = s.h;
    const locked = (s.single && s.single.type === 'text') || S.style.lockRatio;
    if (which === 'w') { nw = value; if (locked && s.w > 0) nh = s.h * (value / s.w); }
    else { nh = value; if (locked && s.h > 0) nw = s.w * (value / s.h); }
    const sx = s.w > 0.05 ? nw / s.w : 1, sy = s.h > 0.05 ? nh / s.h : 1;
    if (Math.abs(sx - 1) < 1e-6 && Math.abs(sy - 1) < 1e-6) { syncSizeInputs(); return; }
    detachOutside(selectedEls());
    const el = s.single;
    if (el && !s.pts) {
      if (el.type === 'text') {
        el.fontSize = clamp(round2(el.fontSize * (which === 'w' ? sx : sy)), 4, 1000);
        measureTextEl(el);
        bump(el);
      } else {
        // La cantonada de dalt a l'esquerra (girada amb l'element) no es mou
        const a = el.angle || 0, cs = Math.cos(a), sn = Math.sin(a);
        const cx = el.x + el.w / 2, cy = el.y + el.h / 2;
        const kx = cx - (el.w / 2) * cs + (el.h / 2) * sn, ky = cy - (el.w / 2) * sn - (el.h / 2) * cs;
        el.w = round2(el.w * sx);
        el.h = round2(el.h * sy);
        const ncx = kx + (el.w / 2) * cs - (el.h / 2) * sn, ncy = ky + (el.w / 2) * sn + (el.h / 2) * cs;
        el.x = round2(ncx - el.w / 2);
        el.y = round2(ncy - el.h / 2);
        bump(el);
      }
    } else {
      // Línies, llapis o diversos elements: s'escalen des del costat de dalt a l'esquerra del requadre
      const b = s.b;
      for (const e of selectedEls()) applyScale(e, JSON.parse(JSON.stringify(e, stripPrivate)), b, b.x, b.y, sx, sy);
    }
    commit();
    updateProps();
  }
  for (const [inp, which] of [[sizeW, 'w'], [sizeH, 'h']]) {
    inp.addEventListener('change', () => applySize(which, parseFloat(String(inp.value).replace(',', '.'))));
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); inp.blur(); }
      else if (e.key === 'Escape') { e.preventDefault(); syncSizeInputs(); inp.blur(); }
    });
  }
  sizeLock.addEventListener('click', () => {
    S.style.lockRatio = !S.style.lockRatio;
    saveSoon();
    syncSizeInputs();
  });

  /* =========================================================
   * Colors per costat de les figures
   * ========================================================= */
  const SIDED = new Set(['rectangle', 'diamond', 'polygon']);
  const sidesMap = $('#sides-map');
  const sideSel = new Set();   // costats triats al panell
  let sideSelFor = null;       // element al qual pertanyen
  /** L'element seleccionat, si és una sola figura amb costats rectes. */
  function sideTarget() {
    const sel = editing ? [] : selectedEls();
    return sel.length === 1 && SIDED.has(sel[0].type) ? sel[0] : null;
  }
  const sideCount = (el) => (el.type === 'polygon' ? (el.tile ? MT.norm(el.tile).length : R.clampSides(el.sides)) : 4);
  /** Ajusta la llista de colors per costat a n costats (null: el color del traç de la figura). */
  function fitSideList(list, n) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const c = list && list[i];
      out.push(typeof c === 'string' && (c === 'transparent' || /^#[0-9a-f]{3,8}$/i.test(c)) ? c.toLowerCase() : null);
    }
    return out.some((c) => c != null) ? out : null;
  }
  /** Reordena els colors per costat quan la figura s'inverteix (cada costat va al seu mirall). */
  function mirrorSideList(el, list, horiz) {
    const sides = R.shapeSides(el);
    if (!list || !sides) return list;
    const mids = sides.map(([a, b]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
    const out = new Array(list.length).fill(null);
    mids.forEach((m, i) => {
      const t = horiz ? [el.w - m[0], m[1]] : [m[0], el.h - m[1]];
      let best = 0, bd = Infinity;
      mids.forEach((q, j) => { const d = Math.hypot(q[0] - t[0], q[1] - t[1]); if (d < bd) { bd = d; best = j; } });
      out[best] = list[i];
    });
    return out;
  }
  function sideColor(el, i) {
    const c = el.sideStrokes && el.sideStrokes[i];
    return c == null ? el.stroke : c;
  }
  /** Aplica un color (o 'transparent') als costats triats. */
  function setSideStroke(el, value, doCommit) {
    const n = sideCount(el);
    const list = el.sideStrokes ? el.sideStrokes.slice() : new Array(n).fill(null);
    for (const i of sideSel) if (i < n) list[i] = value === el.stroke ? null : value;
    el.sideStrokes = fitSideList(list, n);
    if (!el.sideStrokes) delete el.sideStrokes;
    if (value !== 'transparent') S.style.lastStroke = value;
    bump(el);
    updateProps();
    requestRender();
    if (doCommit) commit();
  }

  /** Dibuix petit de la figura al panell, amb un costat clicable per a cada costat. */
  function renderSidesMap() {
    const el = sideTarget();
    if (!el) { sideSel.clear(); sideSelFor = null; return; }
    if (sideSelFor !== el.id) { sideSel.clear(); sideSelFor = el.id; }
    const sides = R.shapeSides(el);
    $('#sides-note').textContent = sides
      ? 'Toca un costat (o diversos) i tria\'n el color a «Traç»; el quadre ratllat de «Traç» li treu la línia.'
      : 'Per pintar cada costat, posa les cantonades del rectangle rectes.';
    for (const b of $$('.sides-actions button', propsEl)) b.disabled = !sides;
    $('#sides-reset').disabled = !sides || !el.sideStrokes;
    if (!sides) { sidesMap.innerHTML = ''; return; }
    const VW = 160, VH = 110, PAD = 12;
    const s = Math.min((VW - PAD * 2) / Math.max(el.w, 1), (VH - PAD * 2) / Math.max(el.h, 1));
    const ox = (VW - el.w * s) / 2, oy = (VH - el.h * s) / 2;
    const P = (p) => [Math.round((ox + p[0] * s) * 10) / 10, Math.round((oy + p[1] * s) * 10) / 10];
    const fill = el.fill && el.fill !== 'transparent' ? R.themeColor(el.fill, S.theme) : 'none';
    let svg = '<path d="M' + sides.map(([a]) => P(a).join(' ')).join('L') + 'Z" fill="' + fill + '" fill-opacity=".35" stroke="none"/>';
    sides.forEach(([a, b], i) => {
      const [x1, y1] = P(a), [x2, y2] = P(b);
      const c = sideColor(el, i);
      const xy = 'x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '"';
      if (sideSel.has(i)) svg += '<line class="sd-sel" ' + xy + '/>';
      svg += c === 'transparent'
        ? '<line class="sd-line sd-none" ' + xy + '/>'
        : '<line class="sd-line" ' + xy + ' stroke="' + R.themeColor(c, S.theme) + '"/>';
      svg += '<line class="sd-hit" ' + xy + ' data-side="' + i + '" tabindex="0" role="checkbox" aria-checked="' + sideSel.has(i) + '" aria-label="Costat ' + (i + 1) + '"><title>Costat ' + (i + 1) + '</title></line>';
    });
    sidesMap.innerHTML = svg;
  }
  function toggleSide(i) {
    if (sideSel.has(i)) sideSel.delete(i); else sideSel.add(i);
    updateProps();
    requestRender();
    const again = $('[data-side="' + i + '"]', sidesMap);
    if (again) again.focus({ preventScroll: true });
  }
  sidesMap.addEventListener('click', (e) => {
    const h = e.target.closest('[data-side]');
    if (h) toggleSide(+h.dataset.side);
  });
  sidesMap.addEventListener('keydown', (e) => {
    const h = e.target.closest('[data-side]');
    if (h && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toggleSide(+h.dataset.side); }
  });
  $('#sides-all').addEventListener('click', () => {
    const el = sideTarget();
    if (!el) return;
    for (let i = 0; i < sideCount(el); i++) sideSel.add(i);
    updateProps(); requestRender();
  });
  $('#sides-none').addEventListener('click', () => { sideSel.clear(); updateProps(); requestRender(); });
  $('#sides-reset').addEventListener('click', () => {
    const el = sideTarget();
    if (!el || !el.sideStrokes) return;
    delete el.sideStrokes;
    bump(el);
    commit();
    updateProps();
  });

  /** Al llenç, els costats triats es remarquen. */
  function drawSideHighlights(th) {
    const el = sideSel.size ? sideTarget() : null;
    if (!el || el.id !== sideSelFor) return;
    const sides = R.shapeSides(el);
    if (!sides) return;
    const [cx, cy] = R.elCenter(el);
    const a = el.angle || 0, cs = Math.cos(a), sn = Math.sin(a);
    const W2S = (p) => {
      const x = el.x + p[0], y = el.y + p[1];
      return toScreen(cx + (x - cx) * cs - (y - cy) * sn, cy + (x - cx) * sn + (y - cy) * cs);
    };
    ctx.save();
    ctx.strokeStyle = th.accent;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.45;
    for (const i of sideSel) {
      if (!sides[i]) continue;
      const [p, q] = sides[i].map(W2S);
      ctx.beginPath();
      ctx.moveTo(p[0], p[1]);
      ctx.lineTo(q[0], q[1]);
      ctx.stroke();
    }
    ctx.restore();
  }

  /* =========================================================
   * Versió i novetats
   * ========================================================= */
  function renderChangelog() {
    const box = $('#changelog');
    if (box.childElementCount) return;
    const list = (window.PissarraVersion && window.PissarraVersion.changes) || [];
    for (const c of list) {
      const h = document.createElement('h4');
      h.textContent = 'Versió ' + c.v;
      if (c.v === VERSION) { const t = document.createElement('span'); t.textContent = 'actual'; h.appendChild(t); }
      const ul = document.createElement('ul');
      for (const it of c.items) { const li = document.createElement('li'); li.textContent = it; ul.appendChild(li); }
      box.append(h, ul);
    }
  }
  function openHelp(news) {
    closeMenu();
    renderChangelog();
    const det = $('#whats-new');
    det.open = !!news;
    $('#help-dialog').showModal();
    if (news) det.scrollIntoView({ block: 'nearest' });
  }
  function initVersion() {
    $('#help-version').textContent = VERSION;
    $('#menu-version').textContent = VERSION;
    let prev = null;
    try { prev = localStorage.getItem('pissarra:version'); localStorage.setItem('pissarra:version', VERSION); } catch (_) { /* res */ }
    // Avís d'actualització (no la primera vegada que s'obre)
    if (prev && cmpVersion(VERSION, prev) > 0) {
      setTimeout(() => toast('Pissarra s\'ha actualitzat a la versió ' + VERSION + '. Les novetats són al menú i a l\'Ajuda (?).', 6000), 600);
    }
  }

  /* =========================================================
   * Fusionar siluetes (unió, resta, intersecció, exclusió)
   * ========================================================= */
  const PC = window.polygonClipping;
  const mergeable = (el) => SHAPES.has(el.type) || el.type === 'path' || (el.type === 'freedraw' && !!R.freedrawLoop(el));
  /** Contorn de l'element en coordenades del món, com a multipolígon (amb el gir aplicat). */
  function elPolygon(el) {
    const [cx, cy] = R.elCenter(el);
    const a = el.angle || 0;
    const cs = Math.cos(a), sn = Math.sin(a);
    const rot = (x, y) => (a ? [cx + (x - cx) * cs - (y - cy) * sn, cy + (x - cx) * sn + (y - cy) * cs] : [x, y]);
    const x0 = el.x, y0 = el.y, w = el.w, h = el.h;
    let ring = [];
    if (el.type === 'rectangle') {
      const rad = el.roundness === 'round' ? Math.min(32, Math.min(w, h) * 0.25) : 0;
      if (!rad) ring = [[0, 0], [w, 0], [w, h], [0, h]];
      else {
        const corner = (ccx, ccy, a0) => { for (let i = 0; i <= 8; i++) { const t = a0 + (i / 8) * (Math.PI / 2); ring.push([ccx + Math.cos(t) * rad, ccy + Math.sin(t) * rad]); } };
        corner(w - rad, rad, -Math.PI / 2);
        corner(w - rad, h - rad, 0);
        corner(rad, h - rad, Math.PI / 2);
        corner(rad, rad, Math.PI);
      }
    } else if (el.type === 'ellipse') {
      for (let i = 0; i < 96; i++) { const t = (i / 96) * TAU; ring.push([w / 2 + Math.cos(t) * w / 2, h / 2 + Math.sin(t) * h / 2]); }
    } else if (el.type === 'diamond') {
      ring = [[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]];
    } else if (el.type === 'polygon') {
      ring = R.polygonPoints(el).map((p) => p.slice());
    } else if (el.type === 'freedraw') {
      return [[R.freedrawLoop(el).map((p) => [x0 + p[0], y0 + p[1]])]];
    } else if (el.type === 'path') {
      return (el.polys || []).map((poly) => poly.map((rg) => rg.map((p) => rot(x0 + p[0] * w, y0 + p[1] * h))));
    }
    return [[ring.map((p) => rot(x0 + p[0], y0 + p[1]))]];
  }
  /** Els arcs que apunten a algun dels elements eliminats passen a apuntar al nou. */
  function rebindTo(removed, newId) {
    for (const el of S.elements) {
      for (const k of ['startBinding', 'endBinding']) {
        if (el[k] && removed.has(el[k].elementId)) el[k] = Object.assign({}, el[k], { elementId: newId });
      }
    }
  }
  /** Grups que tenen en comú tots els elements (perquè el resultat continuï dins del grup). */
  function commonGroups(els) {
    let g = els[0].groupIds || [];
    for (const el of els) g = g.filter((id) => (el.groupIds || []).includes(id));
    return g.slice();
  }
  /** Substitueix els elements pel nou, a la posició de l'índex indicat. */
  function replaceElements(old, el, atIndex) {
    const ids = new Set(old.map((o) => o.id));
    let idx = 0;
    for (let i = 0; i < atIndex; i++) if (!ids.has(S.elements[i].id)) idx++;
    S.elements = S.elements.filter((o) => !ids.has(o.id));
    S.elements.splice(idx, 0, el);
    rebindTo(ids, el.id);
  }

  function mergeSelected(op) {
    if (editing) commitText();
    if (!PC) { toast('No s\'ha pogut carregar la biblioteca per fusionar formes'); return; }
    const selIds = S.selected;
    const sel = S.elements.filter((el) => selIds.has(el.id)); // de sota a sobre
    const ok = sel.filter(mergeable);
    if (ok.length < 2) {
      toast('Per fusionar cal seleccionar dues formes o més: rectangles, el·lipses, rombes, formes fusionades o traços de llapis tancats.', 5000);
      return;
    }
    const geoms = ok.map(elPolygon);
    let res;
    try {
      if (op === 'union') res = PC.union(...geoms);
      else if (op === 'intersect') res = PC.intersection(...geoms);
      else if (op === 'exclude') res = PC.xor(...geoms);
      else res = PC.difference(geoms[0], ...geoms.slice(1));
    } catch (err) {
      toast('No s\'han pogut fusionar aquestes formes');
      return;
    }
    let bx1 = Infinity, by1 = Infinity, bx2 = -Infinity, by2 = -Infinity;
    for (const poly of res || []) for (const ring of poly) for (const p of ring) {
      bx1 = Math.min(bx1, p[0]); by1 = Math.min(by1, p[1]); bx2 = Math.max(bx2, p[0]); by2 = Math.max(by2, p[1]);
    }
    const bw = bx2 - bx1, bh = by2 - by1;
    if (!res || !res.length || !(bw > 0.5) || !(bh > 0.5)) {
      toast(op === 'intersect' ? 'Les formes no es toquen: la intersecció és buida' : 'El resultat és buit: no queda cap forma');
      return;
    }
    const polys = res.map((poly) => poly.map((ring) => {
      const r = ring.slice();
      const f = r[0], l = r[r.length - 1];
      if (r.length > 1 && f[0] === l[0] && f[1] === l[1]) r.pop();
      return r.map((p) => [Math.round(((p[0] - bx1) / bw) * 1e5) / 1e5, Math.round(((p[1] - by1) / bh) * 1e5) / 1e5]);
    }));
    // L'estil és el de la forma de més avall (la base, a la resta)
    const base = ok[0];
    const el = newElement('path', round2(bx1), round2(by1), { w: round2(bw), h: round2(bh), polys });
    el.stroke = base.stroke;
    el.fill = base.fill;
    el.fillStyle = base.fillStyle || 'solid';
    el.strokeWidth = base.strokeWidth || 1;
    el.strokeStyle = base.type === 'freedraw' ? 'solid' : base.strokeStyle || 'solid';
    el.roughness = base.type === 'freedraw' ? 0 : base.roughness == null ? 1 : base.roughness;
    el.opacity = base.opacity == null ? 100 : base.opacity;
    if (base.shadow) el.shadow = base.shadow; else delete el.shadow;
    if (base.link) el.link = base.link;
    el.groupIds = commonGroups(ok);
    el.angle = 0;
    replaceElements(ok, el, S.elements.indexOf(base));
    setSelection([el.id]);
    commit();
    const left = sel.length - ok.length;
    const names = { union: 'Formes unides', subtract: 'Forma restada', intersect: 'Intersecció feta', exclude: 'Part comuna exclosa' };
    toast(names[op] + (left ? ' · ' + left + (left === 1 ? ' element no es podia fusionar i s\'ha deixat igual' : ' elements no es podien fusionar i s\'han deixat igual') : ''), left ? 4500 : 2200);
  }

  /* =========================================================
   * Mosaic aperiòdic de monotesel·les (barrets o espectres)
   * ========================================================= */
  // Colors «per tipus»: barrets segons la metapeça (H, T, P, F; els reflectits, H1, en blau fosc)
  // i espectres segons el grup de la substitució (el segon espectre de cada parella Γ, en blau fosc)
  const MOSAIC_COLORS = {
    hat: { H1: '#1c7ed6', H: '#a5d8ff', T: '#ffec99', P: '#d0bfff', F: '#b2f2bb' },
    spectre: { Gamma1: '#74c0fc', Gamma2: '#1c7ed6', Delta: '#a5d8ff', Theta: '#b2f2bb', Lambda: '#ffec99', Xi: '#ffd8a8', Pi: '#ffc9c9', Sigma: '#d0bfff', Phi: '#c3fae8', Psi: '#e9ecef' },
  };
  const MOSAIC_SIZES = { s: 30, m: 100, l: 300 };
  const mosaicOpts = { kind: 'hat', size: 'm', colors: 'type', group: true };
  const mosaicDlg = $('#mosaic-dialog');
  let mosaicCache = null;
  function mosaicTiles() {
    const key = mosaicOpts.kind + ':' + mosaicOpts.size;
    if (!mosaicCache || mosaicCache.key !== key) {
      const tiles = MT.mosaic(mosaicOpts.kind, MOSAIC_SIZES[mosaicOpts.size]);
      mosaicCache = { key, tiles, pls: tiles.map((t) => MT.placement(mosaicOpts.kind, t.M)) };
    }
    return mosaicCache;
  }
  /** Contorn d'una peça col·locada (unitats del contorn). */
  function placedOutline(kind, p) {
    const c = Math.cos(p.angle), s = Math.sin(p.angle);
    return MT.norm(kind).map(([u, v]) => {
      const x = (p.mirror ? 1 - u : u) * p.w - p.w / 2, y = v * p.h - p.h / 2;
      return [p.cx + x * c - y * s, p.cy + x * s + y * c];
    });
  }
  function mosaicColor(label) {
    return mosaicOpts.colors === 'type' ? MOSAIC_COLORS[mosaicOpts.kind][label] || '#a5d8ff' : S.style.fill;
  }
  function drawMosaicPreview() {
    const cv = $('#mosaic-preview');
    const box = cv.parentElement;
    const dpr = window.devicePixelRatio || 1;
    const cw = box.clientWidth, ch = box.clientHeight;
    cv.width = Math.round(cw * dpr);
    cv.height = Math.round(ch * dpr);
    cv.style.width = cw + 'px';
    cv.style.height = ch + 'px';
    const c = cv.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, cw, ch);
    const { tiles, pls } = mosaicTiles();
    const polys = pls.map((p) => placedOutline(mosaicOpts.kind, p));
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    for (const P of polys) for (const [x, y] of P) { x1 = Math.min(x1, x); y1 = Math.min(y1, y); x2 = Math.max(x2, x); y2 = Math.max(y2, y); }
    const s = Math.min((cw - 16) / (x2 - x1), (ch - 16) / (y2 - y1));
    const ox = (cw - (x2 - x1) * s) / 2 - x1 * s, oy = (ch - (y2 - y1) * s) / 2 - y1 * s;
    const strokeC = R.themeColor(S.style.stroke === 'transparent' ? '#1e1e1e' : S.style.stroke, S.theme);
    c.lineJoin = 'round';
    c.lineWidth = Math.max(0.6, Math.min(1.5, s * 0.06));
    polys.forEach((P, i) => {
      c.beginPath();
      P.forEach(([x, y], j) => (j ? c.lineTo(x * s + ox, y * s + oy) : c.moveTo(x * s + ox, y * s + oy)));
      c.closePath();
      const f = mosaicColor(tiles[i].label);
      if (f && f !== 'transparent') { c.fillStyle = R.themeColor(f, S.theme); c.fill(); }
      c.strokeStyle = strokeC;
      c.stroke();
    });
    const nMir = tiles.filter((t) => t.mirrored).length;
    $('#mosaic-info').textContent = mosaicOpts.kind === 'hat'
      ? tiles.length + ' barrets, ' + nMir + ' dels quals reflectits' + (mosaicOpts.colors === 'type' ? ', en blau intens' : '') + '. Sense els reflectits, el barret no pot enrajolar el pla.'
      : tiles.length + ' espectres, tots de la mateixa mà: l\'espectre enrajola el pla de manera aperiòdica sense cap reflexió.';
  }
  function syncMosaicDialog() {
    for (const b of $$('[data-mosaic]', mosaicDlg)) {
      const [k, v] = b.dataset.mosaic.split(':');
      b.classList.toggle('active', String(mosaicOpts[k]) === v);
      b.setAttribute('aria-pressed', String(String(mosaicOpts[k]) === v));
    }
    $('#mosaic-group').checked = mosaicOpts.group;
    drawMosaicPreview();
  }
  function openMosaicDialog() {
    if (editing) commitText();
    closeCtxMenu();
    const sel = selectedEls().find(isTile);
    const k = sel ? sel.tile : S.style.tile;
    mosaicOpts.kind = k === 'spectre' ? 'spectre' : 'hat';
    mosaicDlg.showModal();
    syncMosaicDialog();
  }
  mosaicDlg.addEventListener('click', (e) => {
    const b = e.target.closest('[data-mosaic]');
    if (!b) return;
    const [k, v] = b.dataset.mosaic.split(':');
    mosaicOpts[k] = v;
    syncMosaicDialog();
  });
  $('#mosaic-group').addEventListener('change', (e) => { mosaicOpts.group = e.target.checked; });
  $('#mosaic-insert').addEventListener('click', (e) => {
    e.preventDefault();
    mosaicDlg.close();
    insertMosaic();
  });
  function insertMosaic() {
    const kind = mosaicOpts.kind;
    const { tiles, pls } = mosaicTiles();
    if (!tiles.length) return;
    // Cada peça, uns 52 px d'amplada a la pantalla, sense passar del 85 % de la vista
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    for (const p of pls) for (const [x, y] of placedOutline(kind, p)) { x1 = Math.min(x1, x); y1 = Math.min(y1, y); x2 = Math.max(x2, x); y2 = Math.max(y2, y); }
    const z = S.view.zoom;
    const meanW = pls.reduce((s, p) => s + p.w, 0) / pls.length;
    let k = 52 / z / meanW;
    const fit = Math.min((W * 0.85) / ((x2 - x1) * k * z), (H * 0.75) / ((y2 - y1) * k * z));
    if (fit < 1) k *= fit;
    const [px, py] = viewCenter();
    const ox = px - ((x1 + x2) / 2) * k, oy = py - ((y1 + y2) / 2) * k;
    const gid = mosaicOpts.group ? 'g_' + uid() : null;
    const els = tiles.map((t, i) => {
      const p = pls[i];
      const el = newElement('polygon', 0, 0, { tile: kind });
      el.w = round2(p.w * k);
      el.h = round2(p.h * k);
      el.x = round2(ox + p.cx * k - el.w / 2);
      el.y = round2(oy + p.cy * k - el.h / 2);
      el.angle = normAngle(p.angle);
      if (p.mirror) el.tfx = true;
      if (mosaicOpts.colors === 'type') {
        el.fill = mosaicColor(t.label);
        el.fillStyle = 'solid';
        el.strokeWidth = 1;
        if (el.stroke === 'transparent') el.stroke = '#1e1e1e';
      }
      if (gid) el.groupIds = [gid].concat(el.groupIds || []);
      return el;
    });
    S.elements.push(...els);
    if (S.tool !== 'selection') setTool('selection');
    setSelection(els.map((el) => el.id));
    commit();
    toast(tiles.length + (kind === 'hat' ? ' barrets' : ' espectres') + ' sense forats ni encavalcaments' + (gid ? ', agrupats' : '') + '. Es desfà amb Ctrl+Z.');
  }

  /* =========================================================
   * Convertir la selecció en una imatge
   * ========================================================= */
  async function rasterizeSelected() {
    if (editing) commitText();
    const sel = withFrameChildren(S.elements.filter((el) => S.selected.has(el.id))).filter((el) => el.type !== 'frame' && !el.locked);
    if (!sel.length) { toast('Selecciona el que vulguis convertir en imatge'); return; }
    await R.preloadImages(sel, files);
    const PAD = 2;
    const fr = R.exportFrame(sel, PAD);
    // Es pinta amb els colors del tema clar; en tema fosc la imatge s'adapta com la resta d'elements
    const scale = Math.min(2, 4096 / Math.max(fr.w, fr.h, 1));
    const c = R.renderToCanvas(sel, { theme: 'light', bg: false, scale, files, pad: PAD });
    let url;
    try { url = c.toDataURL('image/png'); } catch (_) { toast('No s\'ha pogut crear la imatge'); return; }
    const fid = 'img_' + uid();
    files[fid] = url;
    const el = newElement('image', round2(fr.b.x - fr.pad), round2(fr.b.y - fr.pad), { w: fr.w, h: fr.h, fileId: fid, themed: true });
    el.groupIds = commonGroups(sel);
    const top = Math.max(...sel.map((s) => S.elements.indexOf(s)));
    replaceElements(sel, el, top + 1);
    setSelection([el.id]);
    commit();
    toast(sel.length === 1 ? 'L\'element s\'ha convertit en imatge' : 'Els ' + sel.length + ' elements s\'han convertit en una imatge');
  }

  /* =========================================================
   * Marcs (diapositives)
   * ========================================================= */
  const FRAME_W = 800, FRAME_H = 450; // marc nou creat amb un clic (16:9)
  const isFrame = (el) => el && el.type === 'frame';
  const framesList = () => S.elements.filter(isFrame);
  /** Elements que pertanyen al marc: els que tenen el centre a dins. */
  function frameChildren(f) {
    const out = [];
    for (const el of S.elements) {
      if (isFrame(el) || el.id === f.id) continue;
      const b = R.getBounds(el);
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      if (cx >= f.x && cx <= f.x + f.w && cy >= f.y && cy <= f.y + f.h) out.push(el);
    }
    return out;
  }
  /** Afegeix el contingut dels marcs de la llista (per moure'ls o exportar-los junts). */
  function withFrameChildren(els) {
    const ids = new Set(els.map((e) => e.id));
    const out = els.slice();
    for (const f of els) {
      if (!isFrame(f)) continue;
      for (const c of frameChildren(f)) if (!ids.has(c.id)) { ids.add(c.id); out.push(c); }
    }
    return out;
  }
  function frameColors() {
    return S.theme === 'dark'
      ? { line: 'rgba(255,255,255,0.32)', label: '#a3a6ae' }
      : { line: 'rgba(0,0,0,0.28)', label: '#6b6f78' };
  }
  /** Vores dels marcs (dins de la transformació del món), per sota de tots els elements. */
  function drawFrames(vx1, vy1, vx2, vy2) {
    const fc = frameColors();
    const z = S.view.zoom;
    ctx.lineWidth = 1 / z;
    ctx.strokeStyle = fc.line;
    for (const f of S.elements) {
      if (!isFrame(f)) continue;
      if (f.x > vx2 || f.y > vy2 || f.x + f.w < vx1 || f.y + f.h < vy1) continue;
      const r = Math.min(8 / z, f.w / 4, f.h / 4);
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(f.x, f.y, f.w, f.h, r) : ctx.rect(f.x, f.y, f.w, f.h);
      ctx.stroke();
    }
  }
  /** Noms dels marcs a sobre de la cantonada (mida fixa a la pantalla). */
  let frameLabels = [];
  function drawFrameLabels() {
    frameLabels = [];
    const fc = frameColors();
    ctx.font = '500 12px ' + R.FONTS.normal;
    ctx.textBaseline = 'bottom';
    ctx.textAlign = 'left';
    for (const f of S.elements) {
      if (!isFrame(f) || f.id === renamingFrameId) continue;
      const [sx, sy] = toScreen(f.x, f.y);
      const maxW = Math.max(30, f.w * S.view.zoom);
      if (sx > W || sy < -20 || sy > H + 20 || sx + maxW < 0) continue;
      let name = f.name || 'Marc';
      while (name.length > 1 && ctx.measureText(name).width > maxW) name = name.slice(0, -2) + '…';
      const w = ctx.measureText(name).width;
      ctx.fillStyle = S.selected.has(f.id) ? R.THEMES[S.theme].accent : fc.label;
      ctx.fillText(name, sx, sy - 5);
      frameLabels.push({ el: f, x1: sx - 2, y1: sy - 22, x2: sx + w + 2, y2: sy - 1 });
    }
  }
  function frameLabelAt(sx, sy) {
    for (let i = frameLabels.length - 1; i >= 0; i--) {
      const l = frameLabels[i];
      if (sx >= l.x1 && sx <= l.x2 && sy >= l.y1 && sy <= l.y2) return l.el;
    }
    return null;
  }

  /* --- Reanomenar un marc (camp sobre el nom) --- */
  const frameNameInput = $('#frame-name');
  let renamingFrameId = null;
  function startRenameFrame(f) {
    if (!f) return;
    if (editing) commitText();
    renamingFrameId = f.id;
    const [sx, sy] = toScreen(f.x, f.y);
    frameNameInput.value = f.name || '';
    frameNameInput.hidden = false;
    frameNameInput.style.left = Math.max(4, sx - 4) + 'px';
    frameNameInput.style.top = Math.max(4, sy - 28) + 'px';
    frameNameInput.style.width = clamp(f.w * S.view.zoom, 140, 320) + 'px';
    frameNameInput.focus();
    frameNameInput.select();
    requestRender();
  }
  function endRenameFrame(save) {
    if (!renamingFrameId) return;
    const f = byId(renamingFrameId);
    renamingFrameId = null;
    frameNameInput.hidden = true;
    const v = frameNameInput.value.trim().slice(0, 80);
    if (save && f && v && v !== f.name) { f.name = v; commit(); }
    requestRender();
  }
  frameNameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); endRenameFrame(true); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); endRenameFrame(false); }
  });
  frameNameInput.addEventListener('blur', () => endRenameFrame(true));

  /* =========================================================
   * Diàleg de la presentació (ordre i noms de les diapositives)
   * ========================================================= */
  const dlgPres = $('#present-dialog');
  const presList = $('#present-list');
  function openPresentDialog() {
    closeMenu();
    closeCtxMenu();
    if (editing) commitText();
    renderPresentList();
    dlgPres.showModal();
  }
  function renderPresentList() {
    const frames = framesList();
    presList.textContent = '';
    $('#present-empty').hidden = frames.length > 0;
    presList.hidden = !frames.length;
    $('#present-start').textContent = frames.length ? 'Comença la presentació' : 'Presenta tot el dibuix';
    $('#present-start').disabled = !S.elements.length;
    frames.forEach((f, i) => {
      const li = document.createElement('li');
      li.className = 'slide-row';
      li.innerHTML =
        '<span class="slide-num"></span>' +
        '<input type="text" maxlength="80" spellcheck="false" aria-label="Nom de la diapositiva">' +
        '<button type="button" class="icon-btn" data-sl="up" title="Puja" aria-label="Puja"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg></button>' +
        '<button type="button" class="icon-btn" data-sl="down" title="Baixa" aria-label="Baixa"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6"/></svg></button>' +
        '<button type="button" class="icon-btn" data-sl="go" title="Mostra-la al llenç" aria-label="Mostra-la al llenç"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg></button>' +
        '<button type="button" class="icon-btn" data-sl="play" title="Presenta des d\'aquí" aria-label="Presenta des d\'aquí"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg></button>';
      li.dataset.id = f.id;
      $('.slide-num', li).textContent = String(i + 1);
      const inp = $('input', li);
      inp.value = f.name || '';
      inp.addEventListener('change', () => {
        const v = inp.value.trim().slice(0, 80);
        if (v && v !== f.name) { f.name = v; commit(); requestRender(); } else inp.value = f.name || '';
      });
      $('[data-sl="up"]', li).disabled = i === 0;
      $('[data-sl="down"]', li).disabled = i === frames.length - 1;
      presList.appendChild(li);
    });
  }
  /** Canvia l'ordre de dues diapositives (intercanvia la posició dels marcs a la llista). */
  function swapFrames(a, b) {
    const ia = S.elements.indexOf(a), ib = S.elements.indexOf(b);
    if (ia < 0 || ib < 0) return;
    S.elements[ia] = b;
    S.elements[ib] = a;
    commit();
  }
  presList.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-sl]');
    if (!btn) return;
    const li = btn.closest('li');
    const frames = framesList();
    const i = frames.findIndex((f) => f.id === li.dataset.id);
    if (i < 0) return;
    const act = btn.dataset.sl;
    if (act === 'up' && i > 0) swapFrames(frames[i], frames[i - 1]);
    else if (act === 'down' && i < frames.length - 1) swapFrames(frames[i], frames[i + 1]);
    else if (act === 'go') { dlgPres.close(); setTool('selection'); setSelection([frames[i].id]); fitToContent([frames[i]]); return; }
    else if (act === 'play') { dlgPres.close(); startPresentation(i); return; }
    renderPresentList();
    const again = $('[data-id="' + frames[i].id + '"] [data-sl="' + act + '"]', presList);
    if (again && !again.disabled) again.focus();
  });
  $('#present-start').addEventListener('click', () => { dlgPres.close(); startPresentation(0); });

  /* =========================================================
   * Mode presentació
   * ========================================================= */
  let pres = null;
  const presBar = $('#pres-controls');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function slideRect(s) {
    if (s.id) {
      const f = byId(s.id);
      if (f) return { x: f.x, y: f.y, w: f.w, h: f.h };
    }
    const b = R.sceneBounds(S.elements.filter((el) => !isFrame(el)).length ? S.elements.filter((el) => !isFrame(el)) : S.elements);
    const pad = Math.max(b.w, b.h) * 0.04 + 20;
    return { x: b.x - pad, y: b.y - pad, w: b.w + pad * 2, h: b.h + pad * 2 };
  }
  function viewFor(r) {
    const z = clamp(Math.min(W / r.w, H / r.h), MIN_ZOOM, MAX_ZOOM);
    return { zoom: z, x: W / 2 - (r.x + r.w / 2) * z, y: H / 2 - (r.y + r.h / 2) * z };
  }

  function startPresentation(from) {
    endCrop();
    if (!S.elements.length) { toast('El llenç és buit: no hi ha res per presentar'); return; }
    if (editing) commitText();
    endRenameFrame(true);
    closeMenu();
    closeCtxMenu();
    if (picker.key) closePicker();
    for (const d of $$('dialog[open]')) d.close();
    const frames = framesList();
    const slides = frames.length ? frames.map((f) => ({ id: f.id })) : [{ id: null }];
    pres = {
      slides, i: 0, anim: null, laser: [], laserOn: false, touch: null, fs: false,
      prevView: Object.assign({}, S.view), prevSel: Array.from(S.selected),
    };
    S.selected = new Set();
    S.editingGroup = null;
    updateProps();
    document.documentElement.classList.add('presenting');
    const fsEl = document.documentElement;
    if (fsEl.requestFullscreen && !document.fullscreenElement) {
      fsEl.requestFullscreen().then(() => { if (pres) pres.fs = true; }).catch(() => { /* sense pantalla completa */ });
    }
    // La mida de la pantalla pot canviar en entrar a pantalla completa
    requestAnimationFrame(() => { resize(); goSlide(clamp(from || 0, 0, slides.length - 1), false); });
    showPresBar();
  }
  function exitPresentation() {
    if (!pres) return;
    const p = pres;
    pres = null;
    if (p.anim) cancelAnimationFrame(p.anim.raf);
    clearTimeout(presBarTimer);
    document.documentElement.classList.remove('presenting');
    presBar.hidden = true;
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
    requestAnimationFrame(() => {
      resize();
      S.view = p.prevView;
      setSelection(p.prevSel.filter((id) => byId(id)));
      afterViewChange();
      updateUI();
    });
  }
  function goSlide(i, animate) {
    if (!pres) return;
    i = clamp(i, 0, pres.slides.length - 1);
    const fromRect = pres.rect || slideRect(pres.slides[pres.i]);
    pres.i = i;
    const toRect = slideRect(pres.slides[i]);
    const target = viewFor(toRect);
    if (pres.anim) cancelAnimationFrame(pres.anim.raf);
    pres.anim = null;
    updatePresBar();
    if (animate === false || reduceMotion.matches) {
      pres.rect = toRect;
      S.view = target;
      afterViewChange();
      return;
    }
    // Viatge de càmera: zoom interpolat en escala logarítmica, centre en línia recta
    const v0 = Object.assign({}, S.view);
    const c0 = [(W / 2 - v0.x) / v0.zoom, (H / 2 - v0.y) / v0.zoom];
    const c1 = [toRect.x + toRect.w / 2, toRect.y + toRect.h / 2];
    const dist = Math.hypot(c1[0] - c0[0], c1[1] - c0[1]) * Math.min(v0.zoom, target.zoom);
    const dur = clamp(380 + dist * 0.25, 380, 900);
    const t0 = performance.now();
    const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const step = (now) => {
      if (!pres) return;
      const t = Math.min(1, (now - t0) / dur);
      const e = ease(t);
      const zz = Math.exp(Math.log(v0.zoom) + (Math.log(target.zoom) - Math.log(v0.zoom)) * e);
      const cx = c0[0] + (c1[0] - c0[0]) * e, cy = c0[1] + (c1[1] - c0[1]) * e;
      S.view = { zoom: zz, x: W / 2 - cx * zz, y: H / 2 - cy * zz };
      pres.rect = {
        x: fromRect.x + (toRect.x - fromRect.x) * e, y: fromRect.y + (toRect.y - fromRect.y) * e,
        w: fromRect.w + (toRect.w - fromRect.w) * e, h: fromRect.h + (toRect.h - fromRect.h) * e,
      };
      pres.maskAlpha = Math.abs(2 * e - 1);
      requestRender();
      if (t < 1) pres.anim.raf = requestAnimationFrame(step);
      else { pres.anim = null; pres.rect = toRect; pres.maskAlpha = 1; afterViewChange(); }
    };
    pres.anim = { raf: requestAnimationFrame(step) };
  }
  const nextSlide = () => { if (pres && pres.i < pres.slides.length - 1) goSlide(pres.i + 1); };
  const prevSlide = () => { if (pres && pres.i > 0) goSlide(pres.i - 1); };

  /** Amaga el que queda fora de la diapositiva (amb el color del llenç). */
  function drawPresMask() {
    if (!pres || !pres.rect) return;
    const r = pres.rect;
    const [x1, y1] = toScreen(r.x, r.y);
    const [x2, y2] = toScreen(r.x + r.w, r.y + r.h);
    ctx.save();
    ctx.globalAlpha = pres.anim ? pres.maskAlpha : 1;
    ctx.fillStyle = R.canvasBg(S.theme, S.background);
    ctx.beginPath();
    ctx.rect(-2, -2, W + 4, H + 4);
    ctx.rect(x1, y1, x2 - x1, y2 - y1);
    ctx.fill('evenodd');
    ctx.restore();
  }

  /* --- Punter làser: arrossegant amb el ratolí o el llapis --- */
  const LASER_LIFE = 900;
  function drawLaser() {
    if (!pres || !pres.laser.length) return;
    const now = performance.now();
    pres.laser = pres.laser.filter((p) => now - p.t < LASER_LIFE);
    const pts = pres.laser;
    if (!pts.length) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(255,40,40,0.8)';
    ctx.shadowBlur = 10;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      if (b.gap) continue;
      const life = 1 - (now - b.t) / LASER_LIFE;
      ctx.globalAlpha = Math.max(0, life);
      ctx.strokeStyle = '#ff3b30';
      ctx.lineWidth = 2 + 4 * life;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    const last = pts[pts.length - 1];
    if (pres.laserOn) {
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#ff3b30';
      ctx.beginPath();
      ctx.arc(last.x, last.y, 5, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    requestRender(); // la cua s'esvaeix
  }

  function presPointerDown(e, sx, sy) {
    showPresBar();
    const badge = linkBadgeAt(sx, sy);
    if (badge && e.button === 0) { openLink(badge.el.link); return; }
    if (e.pointerType === 'touch') { pres.touch = { x: sx, y: sy, t: performance.now() }; return; }
    if (e.button !== 0) return;
    pres.laserOn = true;
    pres.laser.push({ x: sx, y: sy, t: performance.now(), gap: true });
    requestRender();
  }
  function presPointerMove(e, sx, sy) {
    if (e.pointerType === 'mouse' || pres.laserOn) showPresBar();
    if (pres.laserOn) { pres.laser.push({ x: sx, y: sy, t: performance.now() }); requestRender(); }
    else setCursor(linkBadgeAt(sx, sy) ? 'pointer' : 'default');
  }
  function presPointerUp(e, sx, sy) {
    pres.laserOn = false;
    const t = pres.touch;
    pres.touch = null;
    if (!t) return;
    // Lliscar el dit cap als costats canvia de diapositiva
    const dx = sx - t.x, dy = sy - t.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.3 && performance.now() - t.t < 700) {
      if (dx < 0) nextSlide(); else prevSlide();
    }
  }
  function presKey(e) {
    const k = e.key;
    if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter', 'n', 'N'].includes(k)) { e.preventDefault(); nextSlide(); }
    else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace', 'p', 'P'].includes(k)) { e.preventDefault(); prevSlide(); }
    else if (k === 'Home') { e.preventDefault(); goSlide(0); }
    else if (k === 'End') { e.preventDefault(); goSlide(pres.slides.length - 1); }
    else if (k === 'Escape') { e.preventDefault(); exitPresentation(); }
    else if (k === 'f' || k === 'F') { e.preventDefault(); togglePresFullscreen(); }
    else if (e.ctrlKey || e.metaKey) { /* deixa passar Ctrl+R, etc. */ }
    else e.preventDefault();
  }
  function togglePresFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else if (document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().then(() => { if (pres) pres.fs = true; }).catch(() => toast('El navegador no deixa posar la pantalla completa aquí'));
    }
  }
  document.addEventListener('fullscreenchange', () => {
    $('#pres-fs').setAttribute('aria-pressed', String(!!document.fullscreenElement));
    // Si se surt de la pantalla completa (Esc del navegador), també s'acaba la presentació
    if (pres && pres.fs && !document.fullscreenElement) exitPresentation();
  });

  /* --- Controls de la presentació (s'amaguen sols) --- */
  let presBarTimer = 0;
  function updatePresBar() {
    if (!pres) return;
    const s = pres.slides[pres.i];
    const f = s.id ? byId(s.id) : null;
    $('#pres-count').textContent = (pres.i + 1) + ' / ' + pres.slides.length;
    $('#pres-name').textContent = f ? f.name || '' : 'Tot el dibuix';
    $('#pres-prev').disabled = pres.i === 0;
    $('#pres-next').disabled = pres.i === pres.slides.length - 1;
  }
  function showPresBar() {
    if (!pres) return;
    presBar.hidden = false;
    presBar.classList.add('show');
    clearTimeout(presBarTimer);
    presBarTimer = setTimeout(() => {
      if (pres && !presBar.matches(':hover') && !presBar.contains(document.activeElement)) presBar.classList.remove('show');
    }, 2600);
  }
  $('#pres-prev').addEventListener('click', prevSlide);
  $('#pres-next').addEventListener('click', nextSlide);
  $('#pres-exit').addEventListener('click', exitPresentation);
  $('#pres-fs').addEventListener('click', togglePresFullscreen);
  presBar.addEventListener('pointerenter', showPresBar);

  /* =========================================================
   * Mode zen
   * ========================================================= */
  function applyZen() {
    document.documentElement.classList.toggle('zen', !!S.zen);
    $('#zen-exit').hidden = !S.zen;
  }
  function toggleZen() {
    S.zen = !S.zen;
    applyZen();
    updateUI();
    updateProps();
    saveSoon();
    toast(S.zen ? 'Mode zen: Alt+Z per sortir-ne' : 'Mode zen desactivat');
    requestRender();
  }
  $('#zen-exit').addEventListener('click', toggleZen);

  /* =========================================================
   * Minimapa
   * ========================================================= */
  const mmEl = $('#minimap');
  const mmCanvas = $('#minimap-canvas');
  const mmCtx = mmCanvas.getContext('2d');
  let mmMap = null;   // món → minimapa: m = (w - o) * s
  let mmDrag = null;
  /** Sense preferència: visible a l'ordinador i la tauleta, amagat al mòbil. */
  const minimapOn = () => (S.minimap != null ? S.minimap : !mqPhone.matches);
  function toggleMinimap() {
    S.minimap = !minimapOn();
    updateUI();
    saveSoon();
    requestRender();
  }

  function minimapMapping(cw, ch) {
    const sb = R.sceneBounds(S.elements);
    const [vx1, vy1] = toWorld(0, 0);
    const [vx2, vy2] = toWorld(W, H);
    // Hi cap tot el dibuix i la zona visible
    const x1 = Math.min(sb.x, vx1), y1 = Math.min(sb.y, vy1);
    const x2 = Math.max(sb.x + sb.w, vx2), y2 = Math.max(sb.y + sb.h, vy2);
    const pad = 8;
    const w = Math.max(x2 - x1, 1), h = Math.max(y2 - y1, 1);
    const s = Math.min((cw - pad * 2) / w, (ch - pad * 2) / h);
    return { s, ox: x1 - (cw / s - w) / 2, oy: y1 - (ch / s - h) / 2 };
  }

  /** Dibuix simplificat: es veu bé encara que l'escala sigui molt petita. */
  function drawMiniElement(c, el, m) {
    const s = m.s;
    if (el.type === 'frame') {
      c.globalAlpha = 1;
      c.setLineDash([3, 2]);
      c.strokeStyle = frameColors().line;
      c.lineWidth = 1;
      c.strokeRect((el.x - m.ox) * s, (el.y - m.oy) * s, el.w * s, el.h * s);
      c.setLineDash([]);
      return;
    }
    const hasFill = el.fill && el.fill !== 'transparent' && FILLED.has(el.type);
    const color = R.themeColor(hasFill ? el.fill : el.stroke !== 'transparent' ? el.stroke : el.fill, S.theme) || '#888';
    c.globalAlpha = Math.max(0.25, (el.opacity == null ? 100 : el.opacity) / 100);
    if (el.type === 'freedraw' && hasFill) {
      const loop = R.freedrawLoop(el);
      if (loop) {
        c.beginPath();
        loop.forEach((p, i) => { const x = (el.x + p[0] - m.ox) * s, y = (el.y + p[1] - m.oy) * s; if (i) c.lineTo(x, y); else c.moveTo(x, y); });
        c.closePath();
        c.fillStyle = color;
        const ga = c.globalAlpha;
        c.globalAlpha = ga * 0.75;
        c.fill();
        c.globalAlpha = ga;
      }
    }
    if (LINEAR.has(el.type) || el.type === 'freedraw') {
      const pts = el.type === 'freedraw' ? el.points : R.linearSamples(el);
      c.beginPath();
      pts.forEach((p, i) => {
        const x = (el.x + p[0] - m.ox) * s, y = (el.y + p[1] - m.oy) * s;
        if (i) c.lineTo(x, y); else c.moveTo(x, y);
      });
      c.strokeStyle = R.themeColor(el.stroke, S.theme);
      c.lineWidth = el.type === 'freedraw' ? 1.3 : 1;
      c.stroke();
      return;
    }
    const w = Math.max(el.w * s, 1.5), h = Math.max(el.h * s, 1.5);
    const cx = (el.x + el.w / 2 - m.ox) * s, cy = (el.y + el.h / 2 - m.oy) * s;
    c.save();
    c.translate(cx, cy);
    if (el.angle) c.rotate(el.angle);
    c.beginPath();
    if (el.type === 'ellipse') c.ellipse(0, 0, w / 2, h / 2, 0, 0, TAU);
    else if (el.type === 'polygon') {
      R.polygonPoints(el).forEach((p, i) => { const x = p[0] * s - w / 2, y = p[1] * s - h / 2; if (i) c.lineTo(x, y); else c.moveTo(x, y); });
      c.closePath();
    } else if (el.type === 'path') {
      for (const rg of R.pathRings(el)) {
        rg.forEach((p, i) => { const x = p[0] * s - w / 2, y = p[1] * s - h / 2; if (i) c.lineTo(x, y); else c.moveTo(x, y); });
        c.closePath();
      }
    } else if (el.type === 'diamond') { c.moveTo(0, -h / 2); c.lineTo(w / 2, 0); c.lineTo(0, h / 2); c.lineTo(-w / 2, 0); c.closePath(); }
    else c.rect(-w / 2, -h / 2, w, h);
    if (el.type === 'note') {
      c.fillStyle = R.themeColor(el.fill || R.NOTE_FILL, S.theme);
      c.fill();
    } else if (el.type === 'image') {
      c.fillStyle = S.theme === 'dark' ? '#4a4b55' : '#c9c9d3';
      c.fill();
    } else if (el.type === 'text') {
      // Les línies de text, com a franges
      c.fillStyle = color;
      c.globalAlpha *= 0.55;
      c.fill();
    } else {
      if (hasFill) { c.fillStyle = color; c.globalAlpha *= 0.75; c.fill('evenodd'); c.globalAlpha /= 0.75; }
      if (el.stroke !== 'transparent') {
        c.strokeStyle = R.themeColor(el.stroke, S.theme);
        c.lineWidth = 1;
        c.stroke();
      }
    }
    c.restore();
  }

  function renderMinimap() {
    const on = minimapOn() && S.elements.length > 0;
    if (mmEl.hidden === on) mmEl.hidden = !on;
    if (!on) { mmMap = null; return; }
    const cw = mmEl.clientWidth, ch = mmEl.clientHeight;
    if (!cw || !ch) return;
    const pw = Math.round(cw * DPR), ph = Math.round(ch * DPR);
    if (mmCanvas.width !== pw || mmCanvas.height !== ph) { mmCanvas.width = pw; mmCanvas.height = ph; }
    // Mentre s'arrossega, l'escala no canvia (si no, el punt sota el dit es mouria)
    const m = mmDrag ? mmDrag.map : minimapMapping(cw, ch);
    mmMap = m;
    const c = mmCtx;
    c.setTransform(DPR, 0, 0, DPR, 0, 0);
    c.globalAlpha = 1;
    c.fillStyle = R.canvasBg(S.theme, S.background);
    c.fillRect(0, 0, cw, ch);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    for (const el of S.elements) drawMiniElement(c, el, m);
    c.globalAlpha = 1;
    // Zona visible: la resta s'enfosqueix una mica
    const [vx1, vy1] = toWorld(0, 0);
    const [vx2, vy2] = toWorld(W, H);
    const rx = (vx1 - m.ox) * m.s, ry = (vy1 - m.oy) * m.s;
    const rw = (vx2 - vx1) * m.s, rh = (vy2 - vy1) * m.s;
    c.beginPath();
    c.rect(0, 0, cw, ch);
    c.rect(rx, ry, rw, rh);
    c.fillStyle = S.theme === 'dark' ? 'rgba(0,0,0,0.45)' : 'rgba(30,30,60,0.10)';
    c.fill('evenodd');
    c.strokeStyle = R.THEMES[S.theme].accent;
    c.lineWidth = 1.5;
    c.strokeRect(rx, ry, rw, rh);
  }

  function mmToWorld(e, m) {
    const r = mmCanvas.getBoundingClientRect();
    return [(e.clientX - r.left) / m.s + m.ox, (e.clientY - r.top) / m.s + m.oy];
  }
  function centerViewOn(wx, wy) {
    S.view.x = W / 2 - wx * S.view.zoom;
    S.view.y = H / 2 - wy * S.view.zoom;
    afterViewChange();
  }
  mmCanvas.addEventListener('pointerdown', (e) => {
    if (!mmMap || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    closeMenu();
    closeCtxMenu();
    try { mmCanvas.setPointerCapture(e.pointerId); } catch (_) { /* res */ }
    const m = mmMap;
    const [wx, wy] = mmToWorld(e, m);
    const [cx, cy] = viewCenter();
    const [vx1, vy1] = toWorld(0, 0);
    const [vx2, vy2] = toWorld(W, H);
    // Dins del requadre visible s'arrossega sense saltar; fora, s'hi centra
    const inside = wx >= vx1 && wx <= vx2 && wy >= vy1 && wy <= vy2;
    mmDrag = { id: e.pointerId, map: m, dx: inside ? wx - cx : 0, dy: inside ? wy - cy : 0 };
    mmEl.classList.add('dragging');
    if (!inside) centerViewOn(wx, wy);
  });
  mmCanvas.addEventListener('pointermove', (e) => {
    if (!mmDrag || e.pointerId !== mmDrag.id) return;
    const [wx, wy] = mmToWorld(e, mmDrag.map);
    centerViewOn(wx - mmDrag.dx, wy - mmDrag.dy);
  });
  const endMmDrag = (e) => {
    if (!mmDrag || e.pointerId !== mmDrag.id) return;
    mmDrag = null;
    mmEl.classList.remove('dragging');
    requestRender();
  };
  mmCanvas.addEventListener('pointerup', endMmDrag);
  mmCanvas.addEventListener('pointercancel', endMmDrag);
  mmCanvas.addEventListener('dblclick', (e) => { e.preventDefault(); fitToContent(); });
  mmCanvas.addEventListener('wheel', (e) => { e.preventDefault(); zoomStep(e.deltaY < 0 ? 1 : -1); }, { passive: false });
  mmCanvas.addEventListener('contextmenu', (e) => e.preventDefault());


  /* =========================================================
   * Menú contextual (botó dret o toc llarg)
   * ========================================================= */
  const ctxEl = $('#ctx-menu');
  let ctxOpen = false;
  let ctxWorld = null;        // punt del llenç on s'ha obert (per enganxar-hi)
  let memClip = null;         // còpia interna, per si el navegador no deixa llegir el porta-retalls
  let ctxPasteAt = null;

  const svgI = (d) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>';
  const CTX_ICONS = {
    cut: svgI('<circle cx="6" cy="6.5" r="2.5"/><circle cx="6" cy="17.5" r="2.5"/><path d="M8.2 7.8 20 17M8.2 16.2 20 7"/>'),
    copy: svgI('<rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2"/><path d="M15.5 8.5v-2a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/>'),
    paste: svgI('<path d="M9 4.5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-12a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="3.5" rx="1"/>'),
    svg: svgI('<path d="M7.5 5 3 12l4.5 7M16.5 5 21 12l-4.5 7M13.5 4l-3 16"/>'),
    all: svgI('<rect x="4" y="4" width="16" height="16" rx="2" stroke-dasharray="3 2.6"/>'),
    array: svgI('<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>'),
    crop: svgI('<path d="M7 3v14h14"/><path d="M3 7h14v14"/>'),
    fillImage: svgI('<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="M20.5 15.5l-4.5-4.5-8.5 8.5"/>'),
    lock: svgI('<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>'),
    unlock: svgI('<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 7.6-1.7"/>'),
  };
  /* --- Bloquejar elements (no es poden seleccionar, moure, esborrar ni pintar) --- */
  /** El grup (o l'element) bloquejat al qual pertany: es desbloqueja sencer. */
  function lockUnitIds(el) {
    const gs = groupsOf(el);
    if (!gs.length) return [el.id];
    const g = gs[gs.length - 1];
    return S.elements.filter((e) => e.locked && groupsOf(e).includes(g)).map((e) => e.id);
  }
  function lockSelected() {
    if (editing) commitText();
    closeCtxMenu();
    const sel = selectedEls();
    if (!sel.length) return;
    for (const el of sel) { el.locked = true; bump(el); }
    S.editingGroup = null;
    setSelection([]);
    commit();
    toast(sel.length === 1
      ? 'Element bloquejat: ja no es pot moure ni seleccionar. Per desbloquejar-lo, clic dret (o toc llarg) a sobre.'
      : sel.length + ' elements bloquejats: ja no es poden moure ni seleccionar. Per desbloquejar-los, clic dret (o toc llarg) a sobre.', 4500);
  }
  function unlockIds(ids) {
    const els = ids.map(byId).filter((el) => el && el.locked);
    if (!els.length) return;
    for (const el of els) { delete el.locked; bump(el); }
    if (S.tool !== 'selection') setTool('selection');
    S.editingGroup = null;
    setSelection(expandToUnits(els.map((el) => el.id)));
    commit();
  }
  function unlockAll() {
    if (editing) commitText();
    closeCtxMenu();
    const els = S.elements.filter((el) => el.locked);
    if (!els.length) { toast('No hi ha cap element bloquejat'); return; }
    unlockIds(els.map((el) => el.id));
    toast(els.length === 1 ? 'S\'ha desbloquejat 1 element' : 'S\'han desbloquejat ' + els.length + ' elements');
  }

  /** Reaprofita la icona d'un botó que ja existeix a la pàgina. */
  const iconOf = (sel) => { const s = document.querySelector(sel + ' svg'); return s ? s.outerHTML : ''; };

  function ctxItems(onEl) {
    if (!onEl || onEl === 'locked') {
      const empty = !S.elements.length;
      const nLocked = S.elements.filter((el) => el.locked).length;
      const head = [];
      if (onEl === 'locked') head.push({ id: 'unlock', label: 'Desbloqueja', kbd: 'Ctrl+Maj+L', icon: CTX_ICONS.unlock });
      if (nLocked && (onEl !== 'locked' || nLocked > ctxLockedIds.length)) head.push({ id: 'unlock-all', label: 'Desbloqueja-ho tot', icon: CTX_ICONS.unlock });
      if (head.length) head.push('-');
      return head.concat([
        { id: 'paste', label: 'Enganxa', kbd: 'Ctrl+V', icon: CTX_ICONS.paste },
        { id: 'select-all', label: 'Selecciona-ho tot', kbd: 'Ctrl+A', icon: CTX_ICONS.all, disabled: empty },
        { id: 'fit', label: 'Ajusta a la pantalla', kbd: 'Maj+1', icon: iconOf('#menu [data-action="fit"]'), disabled: empty },
        '-',
        { id: 'undo', label: 'Desfés', kbd: 'Ctrl+Z', icon: iconOf('#undo-btn'), disabled: $('#undo-btn').disabled },
        { id: 'redo', label: 'Refés', kbd: 'Ctrl+Maj+Z', icon: iconOf('#redo-btn'), disabled: $('#redo-btn').disabled },
        '-',
        { id: 'copy-png', label: 'Copia el dibuix com a PNG', kbd: 'Alt+Maj+C', icon: iconOf('#menu [data-action="export"]'), disabled: empty },
        { id: 'export', label: 'Exporta la imatge…', kbd: 'Ctrl+Maj+E', icon: iconOf('#props [data-action="export-selection"]'), disabled: empty },
        '-',
        { id: 'grid', label: 'Quadrícula', kbd: 'G', icon: iconOf('#menu [data-action="grid"]'), checked: !!S.grid },
        { id: 'minimap', label: 'Minimapa', kbd: 'M', icon: iconOf('#menu [data-action="minimap"]'), checked: minimapOn() },
        { id: 'zen', label: 'Mode zen', kbd: 'Alt+Z', icon: iconOf('#menu [data-action="zen"]'), checked: !!S.zen },
        '-',
        { id: 'present', label: 'Presenta', kbd: 'Alt+Maj+P', icon: iconOf('#menu [data-action="present"]'), disabled: empty },
      ]);
    }
    const units = selectionUnits();
    const sel = selectedEls();
    const items = [];
    if (sel.length === 1 && sel[0].type === 'frame') {
      items.push(
        { id: 'rename-frame', label: 'Reanomena el marc', kbd: 'Retorn', icon: iconOf('#toolbar [data-tool="text"]') },
        { id: 'present-from', label: 'Presenta des d\'aquest marc', icon: iconOf('#menu [data-action="present"]') },
        '-',
      );
    }
    if (sel.length && !sel.some((el) => el.type === 'frame' || el.locked)) {
      const img = sel.length === 1 && sel[0].type === 'image' ? sel[0] : null;
      items.push({ id: 'array', label: 'Mosaic…', icon: CTX_ICONS.array });
      items.push({ id: 'crop', label: img ? 'Retalla' : 'Retalla (com a imatge)', kbd: img ? 'Retorn' : '', icon: CTX_ICONS.crop });
      if (img && img.crop) items.push({ id: 'crop-reset', label: 'Restableix el retall', icon: CTX_ICONS.crop });
    }
    if (sel.some((el) => FILL_IMG.has(el.type))) {
      const has = sel.some((el) => el.fillImage);
      items.push({ id: 'fill-image', label: has ? 'Canvia la imatge de fons…' : 'Imatge de fons…', icon: CTX_ICONS.fillImage });
      if (has) items.push({ id: 'fill-image-remove', label: 'Treu la imatge de fons', icon: CTX_ICONS.fillImage });
      items.push('-');
    }
    if (sel.length === 1 && (sel[0].type === 'note' || sel[0].type === 'text')) {
      items.push({ id: 'edit-note', label: 'Edita el text', kbd: 'Retorn', icon: iconOf('#toolbar [data-tool="text"]') }, '-');
    }
    items.push(
      { id: 'cut', label: 'Retalla', kbd: 'Ctrl+X', icon: CTX_ICONS.cut },
      { id: 'copy', label: 'Copia', kbd: 'Ctrl+C', icon: CTX_ICONS.copy },
      { id: 'paste', label: 'Enganxa', kbd: 'Ctrl+V', icon: CTX_ICONS.paste },
      '-',
      { id: 'copy-png', label: 'Copia com a PNG', kbd: 'Alt+Maj+C', icon: iconOf('#menu [data-action="export"]') },
      { id: 'export-png', label: 'Exporta a PNG', icon: iconOf('#props [data-action="export-selection"]') },
      { id: 'export-svg', label: 'Exporta a SVG', icon: CTX_ICONS.svg },
      '-',
    );
    if (sel.length === 1) {
      const li = iconOf('#props [data-action="link"]');
      if (sel[0].link) {
        items.push(
          { id: 'open-link', label: 'Obre l\'enllaç', icon: li },
          { id: 'link', label: 'Edita l\'enllaç…', kbd: 'Ctrl+K', icon: iconOf('#lb-edit') },
          { id: 'remove-link', label: 'Treu l\'enllaç', icon: iconOf('#lb-remove') },
          '-',
        );
      } else items.push({ id: 'link', label: 'Afegeix un enllaç…', kbd: 'Ctrl+K', icon: li }, '-');
    }
    if (units.length > 1) items.push({ id: 'group', label: 'Agrupa', kbd: 'Ctrl+G', icon: iconOf('#props [data-action="group"]') });
    if (sel.some((el) => targetGroup(el))) items.push({ id: 'ungroup', label: 'Desagrupa', kbd: 'Ctrl+Maj+G', icon: iconOf('#props [data-action="ungroup"]') });
    items.push({ row: 'Capes', buttons: ['back', 'backward', 'forward', 'front'] });
    const shNow = sel.every((el) => (el.shadow || 0) === (sel[0].shadow || 0)) ? sel[0].shadow || 0 : -1;
    items.push({ row: 'Ombra', values: [0, 1, 2], current: shNow });
    if (units.length > 1) items.push({ row: 'Alinea', buttons: ['align-left', 'align-center', 'align-right', 'align-top', 'align-middle', 'align-bottom'] });
    if (units.length > 1) items.push({ row: units.length > 2 ? 'Distribueix · Ajunta' : 'Ajunta', buttons: (units.length > 2 ? ['distribute-h', 'distribute-v'] : []).concat(['pack-h', 'pack-v', 'pack-shape-h', 'pack-shape-v']) });
    if (sel.filter(mergeable).length > 1) items.push({ row: 'Fusiona', buttons: ['merge-union', 'merge-subtract', 'merge-intersect', 'merge-exclude'] });
    items.push(
      { id: 'flip-h', label: 'Inverteix horitzontalment', kbd: 'Maj+H', icon: iconOf('#props [data-action="flip-h"]') },
      { id: 'flip-v', label: 'Inverteix verticalment', kbd: 'Maj+V', icon: iconOf('#props [data-action="flip-v"]') },
      { id: 'fit-sel', label: 'Ajusta a la pantalla', icon: iconOf('#menu [data-action="fit"]') },
      '-',
      { id: 'rasterize', label: 'Converteix en imatge', icon: iconOf('#props [data-action="rasterize"]') },
      { id: 'lib-add', label: 'Afegeix a la llibreria…', icon: iconOf('#props [data-action="lib-add"]') },
      { id: 'lock', label: 'Bloqueja', kbd: 'Ctrl+Maj+L', icon: CTX_ICONS.lock },
      { id: 'duplicate', label: 'Duplica', kbd: 'Ctrl+D', icon: iconOf('#props [data-action="duplicate"]') },
      { id: 'delete', label: 'Elimina', kbd: 'Supr', icon: iconOf('#props [data-action="delete"]'), danger: true },
    );
    return items;
  }

  function renderCtx(items) {
    ctxEl.textContent = '';
    for (const it of items) {
      if (it === '-') { ctxEl.appendChild(document.createElement('hr')); continue; }
      if (it.row) {
        const row = document.createElement('div');
        row.className = 'ctx-row';
        row.setAttribute('role', 'group');
        row.setAttribute('aria-label', it.row);
        const lab = document.createElement('span');
        lab.textContent = it.row;
        row.appendChild(lab);
        const box = document.createElement('div');
        box.className = 'ctx-icons';
        if (it.values) {
          for (const v of it.values) {
            const src = $('#props [data-key="shadow"] [data-value="' + v + '"]');
            const b = document.createElement('button');
            b.type = 'button';
            b.setAttribute('role', 'menuitemradio');
            b.setAttribute('aria-checked', String(v === it.current));
            b.dataset.ctx = 'shadow-' + v;
            b.title = src ? src.title : '';
            b.setAttribute('aria-label', b.title);
            b.innerHTML = src ? src.innerHTML : '';
            box.appendChild(b);
          }
        }
        for (const a of it.buttons || []) {
          const src = $('#props [data-action="' + a + '"]');
          const b = document.createElement('button');
          b.type = 'button';
          b.setAttribute('role', 'menuitem');
          b.dataset.ctx = a;
          b.title = src ? src.title : a;
          b.setAttribute('aria-label', b.title.split(' — ')[0]);
          b.innerHTML = src ? src.innerHTML : '';
          box.appendChild(b);
        }
        row.appendChild(box);
        ctxEl.appendChild(row);
        continue;
      }
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.ctx = it.id;
      b.disabled = !!it.disabled;
      if (it.danger) b.className = 'danger';
      if (it.checked != null) { b.setAttribute('role', 'menuitemcheckbox'); b.setAttribute('aria-checked', String(it.checked)); }
      else b.setAttribute('role', 'menuitem');
      b.innerHTML = (it.icon || svgI('')) + '<span></span>' + (it.kbd ? '<kbd></kbd>' : '');
      b.querySelector('span').textContent = it.label;
      if (it.kbd) b.querySelector('kbd').textContent = it.kbd;
      ctxEl.appendChild(b);
    }
  }

  /** Obre el menú a la posició de pantalla (clientX, clientY). */
  function openCtxMenu(cx, cy, onEl, fromKeyboard) {
    closeMenu();
    if (picker.key) closePicker();
    renderCtx(ctxItems(onEl));
    ctxEl.hidden = false;
    ctxOpen = true;
    ctxEl.style.left = '0px';
    ctxEl.style.top = '0px';
    const m = 8;
    const vw = window.innerWidth, vh = window.innerHeight;
    ctxEl.style.maxHeight = (vh - m * 2) + 'px';
    const w = ctxEl.offsetWidth, h = ctxEl.offsetHeight;
    let x = cx + 2, y = cy + 2;
    if (x + w > vw - m) x = Math.max(m, cx - w - 2);
    if (x + w > vw - m) x = Math.max(m, vw - w - m);
    if (y + h > vh - m) y = Math.max(m, Math.min(cy - h - 2, vh - h - m));
    ctxEl.style.left = Math.round(x) + 'px';
    ctxEl.style.top = Math.round(y) + 'px';
    const first = $('button:not(:disabled)', ctxEl);
    if (fromKeyboard && first) first.focus({ preventScroll: true });
    else ctxEl.focus({ preventScroll: true });
  }
  function closeCtxMenu() {
    if (!ctxOpen) return;
    ctxOpen = false;
    ctxEl.hidden = true;
    if (ctxEl.contains(document.activeElement)) document.activeElement.blur();
  }

  /**
   * Obre el menú des d'un punt del llenç: sobre un element el selecciona (si no ho estava)
   * i mostra les accions de la selecció; en un lloc buit, les del llenç.
   */
  function ctxAtPoint(clientX, clientY) {
    clearLongPress();
    if (editing) commitText();
    cancelDrag();
    const r = canvas.getBoundingClientRect();
    const [wx, wy] = toWorld(clientX - r.left, clientY - r.top);
    ctxWorld = [wx, wy];
    const hit = hitTest(wx, wy);
    const lk = hit ? null : hitTest(wx, wy, true);
    ctxLockedIds = lk ? lockUnitIds(lk) : [];
    let onEl = false;
    if (lk && !(S.selected.size && inBox(wx, wy, selectionBounds(), 6 / S.view.zoom))) {
      // Element bloquejat: no se selecciona, però el menú permet desbloquejar-lo
      if (S.selected.size) { S.editingGroup = null; setSelection([]); }
      lockHoverId = lk.id;
      requestRender();
      openCtxMenu(clientX, clientY, 'locked', false);
      return;
    }
    if (hit) {
      if (S.editingGroup && !groupsOf(hit).includes(S.editingGroup)) S.editingGroup = null;
      if (S.tool !== 'selection') setTool('selection');
      if (!S.selected.has(hit.id)) setSelection(unitIdsFor(hit));
      onEl = true;
    } else if (S.selected.size && inBox(wx, wy, selectionBounds(), 6 / S.view.zoom)) {
      onEl = true;
    } else if (S.selected.size) {
      S.editingGroup = null;
      setSelection([]);
    }
    requestRender();
    openCtxMenu(clientX, clientY, onEl, false);
  }

  /** Tecla de menú o Maj+F10: s'obre al centre de la selecció (o de la pantalla). */
  function ctxFromKeyboard() {
    if (editing) commitText();
    const r = canvas.getBoundingClientRect();
    let sx = W / 2, sy = H / 2;
    if (S.selected.size) {
      const b = selectionBounds();
      sx = clamp(b.x * S.view.zoom + S.view.x + b.w * S.view.zoom / 2, 0, W);
      sy = clamp(b.y * S.view.zoom + S.view.y + b.h * S.view.zoom / 2, 0, H);
    }
    ctxWorld = toWorld(sx, sy);
    openCtxMenu(r.left + sx, r.top + sy, S.selected.size > 0, true);
  }

  canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    if (pres) return;
    if (ctxOpen && lastPointerType !== 'mouse') return; // ja obert amb el toc llarg
    ctxAtPoint(e.clientX, e.clientY);
  });
  document.addEventListener('contextmenu', (e) => { if (ctxEl.contains(e.target)) e.preventDefault(); });

  /* --- Toc llarg (pantalles tàctils i llapis) --- */
  let lpTimer = 0;
  let lpStart = null;
  const LONG_PRESS_MS = 520;
  function clearLongPress() { clearTimeout(lpTimer); lpTimer = 0; lpStart = null; }
  function armLongPress(e) {
    clearLongPress();
    if (e.pointerType === 'mouse' || !['selection', 'hand'].includes(S.tool)) return;
    lpStart = { x: e.clientX, y: e.clientY, id: e.pointerId };
    lpTimer = setTimeout(() => {
      const p = lpStart;
      lpTimer = 0;
      if (!p || pointers.size !== 1 || ctxOpen) return;
      if (drag && drag.type === 'move' && drag.moved) return;
      ctxAtPoint(p.x, p.y);
      lpStart = null;
    }, LONG_PRESS_MS);
  }
  function moveLongPress(e) {
    if (lpStart && (e.pointerId !== lpStart.id || Math.hypot(e.clientX - lpStart.x, e.clientY - lpStart.y) > 10)) clearLongPress();
  }

  /* --- Accions del menú --- */
  async function ctxCopy(cut) {
    const sel = selectedEls();
    if (!sel.length) return;
    const payload = clipboardPayload(sel);
    memClip = payload;
    try { await navigator.clipboard.writeText(payload); } catch (_) {
      // Sense permís: queda a la còpia interna i es pot enganxar igualment des de la pissarra
    }
    if (cut) deleteSelected();
  }
  async function ctxPaste(at) {
    ctxPasteAt = at;
    try {
      let done = false;
      try {
        if (navigator.clipboard && navigator.clipboard.read) {
          const items = await navigator.clipboard.read();
          for (const it of items) {
            const imgType = it.types.find((t) => t.indexOf('image/') === 0);
            if (imgType) {
              const blob = await it.getType(imgType);
              await insertImageFile(new File([blob], 'enganxat', { type: imgType }), at);
              done = true;
              break;
            }
            if (it.types.includes('text/plain')) {
              const txt = await (await it.getType('text/plain')).text();
              if (txt) { pasteText(txt); done = true; break; }
            }
          }
        } else if (navigator.clipboard && navigator.clipboard.readText) {
          const txt = await navigator.clipboard.readText();
          if (txt) { pasteText(txt); done = true; }
        }
      } catch (_) { /* el navegador no deixa llegir el porta-retalls */ }
      if (!done && memClip) { pasteText(memClip); done = true; }
      if (!done) toast('El navegador no deixa enganxar des del menú: fes servir Ctrl+V', 4000);
    } finally {
      ctxPasteAt = null;
    }
  }
  function quickExportOpts(scale) {
    const bgi = S.bgImage && expBg.checked && expBgImg.checked ? S.bgImage : null;
    return { theme: S.theme, bg: expBg.checked, bgColor: S.background, bgImage: bgi, scale, files };
  }
  /** Exporta directament la selecció (o tot) a PNG o SVG, amb les opcions de l'última exportació. */
  async function quickExport(fmt) {
    if (editing) commitText();
    const selOnly = S.selected.size > 0;
    const els = selOnly ? withFrameChildren(selectedEls()) : S.elements;
    if (!els.length) { toast('El llenç és buit: no hi ha res per exportar'); return; }
    const name = exportFileName(fmt, selOnly);
    if (fmt === 'svg') {
      download(new Blob([R.toSVG(els, quickExportOpts(1))], { type: 'image/svg+xml' }), name);
      return;
    }
    const opts = quickExportOpts(expScale);
    await R.preloadImages(opts.bgImage ? els.concat([{ type: 'image', fileId: opts.bgImage.fileId }]) : els, files);
    R.renderToCanvas(els, opts).toBlob((blob) => { if (blob) download(blob, name); }, 'image/png');
  }

  function runCtx(a) {
    const at = ctxWorld;
    closeCtxMenu();
    switch (a) {
      case 'cut': ctxCopy(true); break;
      case 'copy': ctxCopy(false); break;
      case 'paste': ctxPaste(at); break;
      case 'copy-png': copyAsPng(); break;
      case 'export-png': quickExport('png'); break;
      case 'export-svg': quickExport('svg'); break;
      case 'fit-sel': fitToContent(selectedEls()); break;
      case 'select-all': setTool('selection'); S.editingGroup = null; setSelection(S.elements.map((el) => el.id)); break;
      case 'unlock': unlockIds(ctxLockedIds); break;
      case 'fill-image': pickFillImage(); break;
      case 'fill-image-remove': removeFillImage(); break;
      case 'crop': cropSelected(); break;
      case 'crop-reset': resetCropSelected(); break;
      case 'array': openArrayDialog(); break;
      case 'edit-note': { const n = selectedEls(); if (n.length === 1) startEditText(n[0], false); break; }
      case 'open-link': { const n = selectedEls(); if (n.length === 1) openLink(n[0].link); break; }
      case 'remove-link': removeLink(linkTarget()); break;
      case 'rename-frame': { const n = selectedEls(); if (n.length === 1) startRenameFrame(n[0]); break; }
      case 'present-from': { const n = selectedEls(); const i = framesList().indexOf(n[0]); startPresentation(Math.max(0, i)); break; }
      default:
        if (a.indexOf('shadow-') === 0) setProp('shadow', +a.slice(7));
        else runAction(a);
    }
  }
  ctxEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ctx]');
    if (!b || b.disabled) return;
    runCtx(b.dataset.ctx);
  });
  ctxEl.addEventListener('keydown', (e) => {
    const btns = $$('button:not(:disabled)', ctxEl);
    const i = btns.indexOf(document.activeElement);
    let next = null;
    if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); closeCtxMenu(); }
    else if (e.key === 'ArrowDown') next = btns[(i + 1) % btns.length];
    else if (e.key === 'ArrowUp') next = btns[(i - 1 + btns.length) % btns.length];
    else if (e.key === 'ArrowRight' && i >= 0 && btns[i].closest('.ctx-icons')) next = btns[i + 1];
    else if (e.key === 'ArrowLeft' && i >= 0 && btns[i].closest('.ctx-icons')) next = btns[i - 1];
    else if (e.key === 'Home') next = btns[0];
    else if (e.key === 'End') next = btns[btns.length - 1];
    else if (e.key === 'Enter' || e.key === ' ') return; // el botó fa clic sol
    else { closeCtxMenu(); return; } // qualsevol altra tecla: tanca i segueix (dreceres)
    e.stopPropagation();
    if (next) { e.preventDefault(); next.focus(); }
  });
  document.addEventListener('pointerdown', (e) => { if (ctxOpen && !ctxEl.contains(e.target)) closeCtxMenu(); }, true);
  window.addEventListener('resize', closeCtxMenu);
  window.addEventListener('blur', closeCtxMenu);
  canvas.addEventListener('wheel', closeCtxMenu, { passive: true });

  /** Escala uniforme d'un element al voltant del punt (ox, oy); el gruix del traç no canvia. */
  function scaleElement(el, s, ox, oy) {
    const map = (x, y) => [ox + (x - ox) * s, oy + (y - oy) * s];
    if (LINEAR.has(el.type) || el.type === 'freedraw') {
      [el.x, el.y] = map(el.x, el.y);
      el.points = el.points.map((p) => [round2(p[0] * s), round2(p[1] * s)]);
    } else {
      const [ncx, ncy] = map(el.x + el.w / 2, el.y + el.h / 2);
      if (el.type === 'text') {
        el.fontSize = clamp(round2(el.fontSize * s), 4, 1000);
        measureTextEl(el);
      } else {
        el.w *= s;
        el.h *= s;
        if (el.type === 'note') el.fontSize = clamp(round2(el.fontSize * s), 4, 1000);
      }
      el.x = ncx - el.w / 2;
      el.y = ncy - el.h / 2;
    }
    bump(el);
  }

  /**
   * Enganxa elements. Amb srcZoom (venen d'una altra pissarra), s'escalen perquè a la pantalla
   * es vegin de la mateixa mida que a l'origen, tenint en compte el zoom d'aquí; i si no hi
   * caben, es redueixen fins que hi caben.
   */
  function pasteElements(list, fileMap, srcZoom) {
    Object.assign(files, sanitizeFiles(fileMap));
    const els = list.filter(isValidElement).map(normalizeElement);
    if (!els.length) return;
    S.editingGroup = null;
    remapGroups(els, false);
    if (srcZoom) {
      const b0 = R.sceneBounds(els);
      const z = S.view.zoom;
      let s = srcZoom / z;
      const fit = Math.min((W * 0.9) / Math.max(b0.w * s * z, 1), (H * 0.8) / Math.max(b0.h * s * z, 1));
      if (fit < 1) s *= fit;
      s = clamp(s, 0.02, 50);
      if (Math.abs(s - 1) > 0.01) {
        const ox = b0.x + b0.w / 2, oy = b0.y + b0.h / 2;
        for (const el of els) scaleElement(el, s, ox, oy);
      }
    }
    const b = R.sceneBounds(els);
    const [px, py] = pastePoint();
    const dx = snapV(px - (b.x + b.w / 2)), dy = snapV(py - (b.y + b.h / 2));
    const idMap = new Map();
    for (const el of els) {
      const nid = uid();
      idMap.set(el.id, nid);
      el.id = nid;
      el.x += dx;
      el.y += dy;
      delete el.locked;
    }
    remapBindings(els, idMap);
    S.elements.push(...els);
    setTool('selection');
    setSelection(els.map((e) => e.id));
    commit();
    return els.length;
  }

  /* =========================================================
   * Imatges
   * ========================================================= */
  const fileImage = $('#file-image');
  function openImagePicker() {
    closeMenu();
    fileImage.value = '';
    fileImage.click();
  }
  fileImage.addEventListener('change', () => {
    const f = fileImage.files && fileImage.files[0];
    if (f) insertImageFile(f, null);
  });

  const readAsDataURL = (file) => new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(file);
  });
  const loadImage = (src) => new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = src;
  });

  async function insertImageFile(file, at) {
    try {
      let url = await readAsDataURL(file);
      const img = await loadImage(url);
      let w = img.naturalWidth || 320, h = img.naturalHeight || 240;
      const MAX = 1600;
      const keepAsIs = file.type === 'image/svg+xml' || file.type === 'image/gif';
      if (!keepAsIs && Math.max(w, h) > MAX) {
        const s = MAX / Math.max(w, h);
        const c = document.createElement('canvas');
        c.width = Math.round(w * s);
        c.height = Math.round(h * s);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        url = c.toDataURL(file.type === 'image/png' || file.type === 'image/webp' ? 'image/png' : 'image/jpeg', 0.9);
        w = c.width;
        h = c.height;
      }
      const fid = 'img_' + uid();
      files[fid] = url;
      const [cx, cy] = at || viewCenter();
      const s = Math.min(1, (W * 0.6) / S.view.zoom / w, (H * 0.6) / S.view.zoom / h);
      const ew = w * s, eh = h * s;
      const el = newElement('image', round2(cx - ew / 2), round2(cy - eh / 2), { w: ew, h: eh, fileId: fid });
      S.elements.push(el);
      setTool('selection');
      setSelection([el.id]);
      commit();
    } catch (err) {
      toast('No s\'ha pogut carregar la imatge');
    }
  }

  /* --- Arrossegar i deixar anar --- */
  app.addEventListener('dragover', (e) => { e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'; });
  app.addEventListener('drop', (e) => {
    e.preventDefault();
    const dt = e.dataTransfer;
    const libId = dt && Array.from(dt.types || []).includes('application/x-pissarra-lib') ? dt.getData('application/x-pissarra-lib') : '';
    if (libId) {
      if (libEl.contains(e.target)) return;
      insertLibraryItem(libItem(libId), toWorld(...evPos(e)));
      return;
    }
    const f = dt && dt.files && dt.files[0];
    if (!f) return;
    const p = toWorld(...evPos(e));
    if (f.type.indexOf('image/') === 0) insertImageFile(f, p);
    else if (/\.(pissarralib|excalidrawlib)$/i.test(f.name)) importLibraryFile(f);
    else if (/\.(json|pissarra|excalidraw)$/i.test(f.name) || f.type === 'application/json') loadFromFile(f);
    else toast('Format de fitxer no compatible');
  });

  /* =========================================================
   * Fitxers: desar, obrir i importar d'Excalidraw
   * ========================================================= */
  function download(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  function stamp() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes());
  }

  /**
   * Nom de fitxer vàlid a tots els sistemes: sense l'extensió, sense els caràcters
   * prohibits (\ / : * ? " < > |) ni de control, i sense espais o punts al final.
   */
  function cleanFileName(v) {
    return String(v || '')
      .replace(/\.json$/i, '')
      .replace(/[\u0000-\u001f\u007f<>:"/\\|?*]+/g, '-')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/-{2,}/g, '-')
      .replace(/^[-. ]+|[-. ]+$/g, '')
      .slice(0, 120);
  }
  function updateDocTitle() {
    document.title = S.fileName ? S.fileName + ' — Pissarra' : 'Pissarra';
  }
  function setFileName(name) {
    S.fileName = cleanFileName(name) || null;
    updateDocTitle();
    saveSoon();
  }

  function saveToFile(name) {
    closeMenu();
    if (editing) commitText();
    name = cleanFileName(name) || 'pissarra-' + stamp();
    const data = {
      type: 'pissarra', version: 1, source: 'Pissarra', app: VERSION,
      elements: serialize(S.elements), files: sceneFiles(),
      appState: { background: S.background, bgImage: S.bgImage },
    };
    download(new Blob([JSON.stringify(data)], { type: 'application/json' }), name + '.json');
    setFileName(name);
    toast('S\'ha desat «' + name + '.json»');
  }

  /** Només s'accepten imatges incrustades (data:image/…) dels fitxers i enllaços externs. */
  function sanitizeFiles(f) {
    const out = {};
    if (f && typeof f === 'object') {
      for (const k in f) {
        if (typeof f[k] === 'string' && /^data:image\/(png|jpeg|gif|webp|svg\+xml|bmp|avif);/i.test(f[k])) out[k] = f[k];
      }
    }
    return out;
  }

  /* =========================================================
   * Enllaç per compartir
   * El dibuix es comprimeix i va dins del mateix enllaç, després de
   * «#dibuix=». No passa per cap servidor: el fragment (#…) no s'envia.
   * ========================================================= */
  const SHARE_PREFIX = '#dibuix=';
  const SHARE_MAX = 2000000; // límit pràctic de llargada d'un URL als navegadors
  const SHARE_LONG = 8000; // a partir d'aquí, algunes aplicacions poden tallar l'enllaç

  function bytesToB64url(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function b64urlToBytes(s) {
    s = s.replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    const bin = atob(s);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  async function pipeBytes(bytes, stream) {
    return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
  }
  /** Codifica l'escena: «1» (versió) + format de compressió (r, d o n) + «.» + dades en base64url. */
  async function encodeScene(obj) {
    const raw = new TextEncoder().encode(JSON.stringify(obj));
    if (window.CompressionStream) {
      for (const [tag, fmt] of [['r', 'deflate-raw'], ['d', 'deflate']]) {
        try { return '1' + tag + '.' + bytesToB64url(await pipeBytes(raw, new CompressionStream(fmt))); } catch (e) { /* prova el següent */ }
      }
    }
    return '1n.' + bytesToB64url(raw);
  }
  async function decodeScene(str) {
    const m = /^1([rdn])\.([A-Za-z0-9_-]+)$/.exec(str.trim());
    if (!m) throw new Error('format');
    let bytes = b64urlToBytes(m[2]);
    if (m[1] !== 'n') bytes = await pipeBytes(bytes, new DecompressionStream(m[1] === 'r' ? 'deflate-raw' : 'deflate'));
    return JSON.parse(new TextDecoder().decode(bytes));
  }
  const fmtSize = (n) => (n < 1000 ? n + ' caràcters' : (n / 1000).toLocaleString('ca', { maximumFractionDigits: 1 }) + ' mil caràcters');

  const dlgSave = $('#save-dialog');
  const shareImages = $('#share-images');
  const shareCreate = $('#share-create');
  const shareUrl = $('#share-url');
  const shareCopy = $('#share-copy');
  const hasImages = () => !!S.bgImage || S.elements.some((e) => (e.type === 'image' && files[e.fileId]) || (e.fillImage && files[e.fillImage.fileId]));

  function shareInfo(msg, warn) {
    const p = $('#share-info');
    p.textContent = msg || '';
    p.hidden = !msg;
    p.classList.toggle('warn', !!warn);
  }
  function resetShare() {
    $('#share-result').hidden = true;
    shareCreate.hidden = false;
    shareUrl.value = '';
    shareInfo('');
  }
  function openSaveDialog() {
    closeMenu();
    if (editing) commitText();
    const imgs = hasImages();
    $('#share-images-row').hidden = !imgs;
    const imgSize = Object.values(sceneFiles()).reduce((a, s) => a + s.length, 0);
    shareImages.checked = imgs && imgSize < 150000;
    $('#share-local-note').hidden = location.protocol !== 'file:';
    $('#share-native').hidden = !navigator.share;
    resetShare();
    $('#save-new-note').hidden = !pendingNew;
    saveName.value = S.fileName || 'pissarra-' + stamp();
    syncSaveName();
    dlgSave.showModal();
    // Amb teclat i ratolí, el nom queda seleccionat per escriure'n un de nou directament
    if (!touchy()) { saveName.focus(); saveName.select(); }
  }
  const saveName = $('#save-name');
  const saveHint = $('#save-name-hint');
  function syncSaveName() {
    const raw = saveName.value.trim().replace(/\.json$/i, '');
    const clean = cleanFileName(saveName.value);
    if (!clean) {
      saveHint.textContent = raw ? 'Aquest nom no és vàlid: escriu-ne un altre.' : 'Escriu un nom per al fitxer.';
      saveHint.classList.add('warn');
    } else if (clean !== raw) {
      saveHint.textContent = 'Es desarà com a «' + clean + '.json» (alguns caràcters no es poden fer servir en noms de fitxer).';
      saveHint.classList.add('warn');
    } else {
      saveHint.textContent = 'Es desarà a la carpeta de baixades (o on et pregunti el navegador).';
      saveHint.classList.remove('warn');
    }
    $('#save-file-btn').disabled = !clean;
  }
  function saveFromDialog() {
    const name = cleanFileName(saveName.value);
    if (!name) { syncSaveName(); saveName.focus(); return; }
    const thenNew = pendingNew;
    pendingNew = false;
    dlgSave.close();
    saveToFile(name);
    if (thenNew) setTimeout(() => { newBoard(); toast('S\'ha desat «' + name + '.json» i has començat una pissarra nova', 4000); }, 300);
  }
  // Si es tanca «Desa a…» sense desar el fitxer, no es comença la pissarra nova
  dlgSave.addEventListener('close', () => {
    if (pendingNew) { pendingNew = false; toast('No s\'ha desat: continues a la pissarra actual'); }
  });
  saveName.addEventListener('input', syncSaveName);
  saveName.addEventListener('keydown', (e) => {
    // Retorn desa (el formulari del diàleg, si no, el tancaria sense desar)
    if (e.key === 'Enter') { e.preventDefault(); saveFromDialog(); }
  });
  shareImages.addEventListener('change', resetShare);
  $('#save-file-btn').addEventListener('click', saveFromDialog);

  shareCreate.addEventListener('click', async () => {
    if (!S.elements.length) { shareInfo('El llenç és buit: dibuixa alguna cosa abans de compartir-lo.', true); return; }
    shareCreate.disabled = true;
    shareCreate.textContent = 'Creant l\'enllaç…';
    try {
      const withImages = shareImages.checked;
      const code = await encodeScene({
        type: 'pissarra', version: 1, app: VERSION,
        elements: serialize(S.elements),
        files: withImages ? sceneFiles() : {},
        appState: { background: S.background, bgImage: withImages ? S.bgImage : null },
      });
      const url = location.href.split('#')[0] + SHARE_PREFIX + code;
      if (url.length > SHARE_MAX) {
        shareInfo('El dibuix és massa gran per caber en un enllaç. ' +
          (withImages ? 'Prova-ho sense les imatges o desa\'l a un fitxer.' : 'Desa\'l a un fitxer i comparteix el fitxer.'), true);
        return;
      }
      shareUrl.value = url;
      $('#share-result').hidden = false;
      shareCreate.hidden = true;
      let msg = 'Llargada de l\'enllaç: ' + fmtSize(url.length) + '.';
      const long = url.length > SHARE_LONG;
      if (long) msg += ' És un enllaç llarg: algunes aplicacions de missatgeria el poden tallar. Si passa, comparteix el fitxer.';
      if (hasImages() && !withImages) msg += ' Les imatges no hi van incloses: les del dibuix es veuran com a requadres buits i no hi haurà imatge de fons.';
      shareInfo(msg, long);
      shareUrl.focus();
      shareUrl.select();
    } catch (err) {
      shareInfo('Aquest navegador no ha pogut crear l\'enllaç. Desa el dibuix a un fitxer.', true);
    } finally {
      shareCreate.disabled = false;
      shareCreate.textContent = 'Crea l\'enllaç';
    }
  });

  let copyTimer = 0;
  shareCopy.addEventListener('click', async () => {
    let ok = false;
    try {
      await navigator.clipboard.writeText(shareUrl.value);
      ok = true;
    } catch (e) {
      shareUrl.focus();
      shareUrl.select();
      try { ok = document.execCommand('copy'); } catch (_) { ok = false; }
    }
    shareCopy.textContent = ok ? 'Copiat ✓' : 'Copia\'l amb Ctrl+C';
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => { shareCopy.textContent = 'Copia'; }, 2200);
  });
  $('#share-native').addEventListener('click', () => {
    if (navigator.share) navigator.share({ title: 'Pissarra', url: shareUrl.value }).catch(() => {});
  });

  /** Obre el dibuix que porta l'enllaç (si n'hi ha) i treu les dades de la barra d'adreces. */
  let openingShared = false;
  async function openSharedFromHash() {
    if (openingShared || location.hash.indexOf(SHARE_PREFIX) !== 0) return;
    openingShared = true;
    const code = location.hash.slice(SHARE_PREFIX.length);
    const clearHash = () => {
      // window.history: dins d'aquest fitxer, «history» és l'historial de desfer
      try { window.history.replaceState(null, '', location.href.split('#')[0]); } catch (e) { /* res */ }
    };
    try {
      const d = await decodeScene(code);
      if (!d || d.type !== 'pissarra' || !Array.isArray(d.elements)) throw new Error('format');
      const els = d.elements.filter(isValidElement).map(normalizeElement);
      const same = JSON.stringify(serialize(els)) === JSON.stringify(serialize(S.elements));
      if (S.elements.length && !same) {
        const ok = await confirmDialog('Obrir el dibuix compartit substituirà el que tens ara en aquest navegador. Ho podràs desfer amb Ctrl+Z.', 'Obre\'l');
        if (!ok) return;
      }
      if (editing) commitText();
      Object.assign(files, sanitizeFiles(d.files));
      S.elements = els;
      S.selected.clear();
      S.editingGroup = null;
      setBackground(validBg(d.appState && d.appState.background));
      setBgImage(d.appState && d.appState.bgImage);
      commit();
      fitToContent();
      setFileName(null);
      const vnote = newerVersionNote(d.app, d.elements.length - els.length);
      toast('S\'ha obert el dibuix compartit' + (vnote ? '. ' + vnote : ''), vnote ? 7000 : undefined);
    } catch (err) {
      toast('No s\'ha pogut obrir l\'enllaç: pot ser que estigui incomplet o que el navegador no sigui compatible.', 5000);
    } finally {
      clearHash();
      openingShared = false;
    }
  }
  window.addEventListener('hashchange', openSharedFromHash);

  const fileOpen = $('#file-open');
  function openFilePicker() {
    closeMenu();
    fileOpen.value = '';
    fileOpen.click();
  }
  fileOpen.addEventListener('change', () => {
    const f = fileOpen.files && fileOpen.files[0];
    if (f) loadFromFile(f);
  });

  async function loadFromFile(file) {
    try {
      const d = JSON.parse(await file.text());
      let res;
      if (d && d.type === 'pissarra') {
        res = {
          app: d.app,
          elements: d.elements || [], files: d.files || {},
          background: validBg(d.appState && d.appState.background),
          bgImage: d.appState && d.appState.bgImage,
        };
      }
      else if (d && d.type === 'excalidraw') res = fromExcalidraw(d);
      else if (d && (d.type === 'pissarra-library' || d.type === 'excalidrawlib')) { await importLibraryFile(file); return; }
      else throw new Error('format');
      if (editing) commitText();
      Object.assign(files, sanitizeFiles(res.files));
      S.elements = res.elements.filter(isValidElement).map(normalizeElement);
      S.selected.clear();
      setBackground(res.background || null);
      setBgImage(res.bgImage || null);
      commit();
      fitToContent();
      setFileName(String(file.name || '').replace(/\.(json|pissarra|excalidraw)$/i, ''));
      const vnote = newerVersionNote(res.app, (res.elements || []).length - S.elements.length);
      toast('S\'ha obert «' + file.name + '»' + (vnote ? '. ' + vnote : ''), vnote ? 7000 : undefined);
    } catch (err) {
      toast('No s\'ha pogut obrir el fitxer: el format no es reconeix');
    }
  }

  /** Importació bàsica de dibuixos d'Excalidraw (sense grups, vincles ni marcs). */
  function fromExcalidraw(data) {
    const out = [];
    const fileMap = {};
    const srcFiles = data.files || {};
    const exIds = new Map(); // id de l'Excalidraw → id nou
    const pendingBinds = [];
    const color = (c, def) => (c === 'transparent' || /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c || '') ? c : def);
    const fontMap = { 1: 'hand', 2: 'normal', 3: 'code', 5: 'hand', 6: 'normal', 7: 'normal', 8: 'code' };
    for (const x of data.elements || []) {
      if (!x || x.isDeleted) continue;
      const base = {
        id: uid(), x: +x.x || 0, y: +x.y || 0, w: Math.abs(+x.width || 0), h: Math.abs(+x.height || 0),
        seed: (x.seed | 0) || randSeed(), version: 1,
        stroke: color(x.strokeColor, '#1e1e1e'),
        fill: color(x.backgroundColor, 'transparent'),
        fillStyle: ['hachure', 'cross-hatch', 'solid'].includes(x.fillStyle) ? x.fillStyle : 'hachure',
        strokeWidth: clampSW(x.strokeWidth || 2),
        strokeStyle: ['solid', 'dashed', 'dotted'].includes(x.strokeStyle) ? x.strokeStyle : 'solid',
        roughness: clampRough(x.roughness == null ? 1 : x.roughness),
        opacity: x.opacity == null ? 100 : clamp(+x.opacity, 0, 100),
        roundness: x.roundness ? 'round' : 'sharp',
        angle: +x.angle || 0,
        groupIds: Array.isArray(x.groupIds) ? x.groupIds.map(String) : [],
      };
      if (x.locked) base.locked = true;
      if (x.id) exIds.set(x.id, base.id);
      if (x.startBinding && x.startBinding.elementId) pendingBinds.push([base, 'startBinding', x.startBinding.elementId]);
      if (x.endBinding && x.endBinding.elementId) pendingBinds.push([base, 'endBinding', x.endBinding.elementId]);
      switch (x.type) {
        case 'rectangle':
        case 'ellipse':
        case 'diamond':
          out.push(Object.assign(base, { type: x.type }));
          break;
        case 'line':
        case 'arrow': {
          const s = !!x.startArrowhead, e = !!x.endArrowhead;
          out.push(Object.assign(base, {
            type: x.type,
            points: (x.points || [[0, 0], [base.w, base.h]]).map((p) => [+p[0], +p[1]]),
            arrowheads: s && e ? 'both' : e ? 'end' : s ? 'start' : 'none',
            arrowType: x.elbowed ? 'elbow' : 'straight',
          }));
          break;
        }
        case 'freedraw':
          out.push(Object.assign(base, { type: 'freedraw', points: (x.points || [[0, 0]]).map((p) => [+p[0], +p[1]]) }));
          break;
        case 'text':
          out.push(Object.assign(base, {
            type: 'text',
            text: String(x.originalText != null ? x.originalText : x.text || ''),
            fontSize: +x.fontSize || 20,
            fontFamily: fontMap[x.fontFamily] || 'hand',
            textAlign: ['left', 'center', 'right'].includes(x.textAlign) ? x.textAlign : 'left',
          }));
          break;
        case 'image': {
          const f = srcFiles[x.fileId];
          if (f && f.dataURL) {
            const fid = 'img_' + uid();
            fileMap[fid] = f.dataURL;
            const sc = Array.isArray(x.scale) ? x.scale : [1, 1];
            out.push(Object.assign(base, { type: 'image', fileId: fid, flipX: sc[0] < 0, flipY: sc[1] < 0 }));
          }
          break;
        }
      }
    }
    for (const [el, k, exId] of pendingBinds) {
      if (exIds.has(exId)) el[k] = { id: exIds.get(exId), fx: 0.5, fy: 0.5 };
    }
    // El blanc és el fons per defecte de l'Excalidraw: es manté el fons del tema
    const vb = validBg(data.appState && data.appState.viewBackgroundColor);
    return { elements: out, files: fileMap, background: vb && vb !== '#ffffff' ? vb : null };
  }

  /* =========================================================
   * Exportació d'imatges
   * ========================================================= */
  const dlgExport = $('#export-dialog');
  const expBg = $('#exp-bg');
  const expDark = $('#exp-dark');
  const expSel = $('#exp-sel');
  const expBgImg = $('#exp-bgimg');
  let expScale = 2;

  const exportEls = () => (expSel.checked && S.selected.size ? withFrameChildren(selectedEls()) : S.elements);
  /** La imatge de fons s'exporta només si n'hi ha, si es vol i si s'exporta amb fons. */
  const exportBgImage = () => (S.bgImage && expBg.checked && expBgImg.checked ? S.bgImage : null);
  const exportOpts = (scale) => ({
    theme: expDark.checked ? 'dark' : 'light', bg: expBg.checked, bgColor: S.background,
    bgImage: exportBgImage(), scale, files,
  });
  /** Elements a carregar abans d'exportar (inclou la imatge de fons si s'exporta). */
  const exportPreload = (els) => {
    const bgi = exportBgImage();
    return R.preloadImages(bgi ? els.concat([{ type: 'image', fileId: bgi.fileId }]) : els, files);
  };
  function syncExportBgImg() {
    $('#exp-bgimg-row').hidden = !S.bgImage;
    expBgImg.disabled = !expBg.checked;
  }

  /** Descripció curta de la selecció: «l'element», «el grup (3 elements)» o «4 elements». */
  function selectionLabel() {
    const units = selectionUnits();
    const n = S.selected.size;
    if (units.length === 1 && n === 1) return 'l\'element';
    if (units.length === 1) return 'el grup (' + n + ' elements)';
    return n + ' elements';
  }
  /** Nom del fitxer exportat: el text si és un sol text, «seleccio» si és una selecció. */
  function exportFileName(ext, selOnly = expSel.checked && S.selected.size > 0) {
    let base = 'pissarra';
    if (selOnly) {
      const sel = selectedEls();
      const txt = sel.length === 1 && (sel[0].type === 'text' || sel[0].type === 'note') ? sel[0].text : '';
      const slug = txt.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
        .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
      base += '-' + (slug || 'seleccio');
    }
    return base + '-' + stamp() + '.' + ext;
  }
  function syncExportTitle() {
    const selOnly = expSel.checked && S.selected.size > 0;
    $('#export-title').textContent = selOnly ? 'Exporta la selecció' : 'Exporta la imatge';
    $('#exp-sel-label').textContent = S.selected.size ? 'Només la selecció: ' + selectionLabel() : 'Només la selecció';
  }

  function openExport() {
    closeMenu();
    if (editing) commitText();
    if (!S.elements.length) { toast('El llenç és buit: no hi ha res per exportar'); return; }
    expDark.checked = S.theme === 'dark';
    expSel.disabled = !S.selected.size;
    expSel.checked = S.selected.size > 0;
    syncExportBgImg();
    syncExportTitle();
    dlgExport.showModal();
    updateExportPreview();
  }
  async function updateExportPreview() {
    const els = exportEls();
    await exportPreload(els);
    const src = R.renderToCanvas(els, exportOpts(1));
    const box = $('#export-preview-box');
    const pv = $('#export-preview');
    const maxW = box.clientWidth - 16, maxH = box.clientHeight - 16;
    const s = Math.min(1, maxW / src.width, maxH / src.height);
    const dpr = window.devicePixelRatio || 1;
    pv.width = Math.max(1, Math.round(src.width * s * dpr));
    pv.height = Math.max(1, Math.round(src.height * s * dpr));
    pv.style.width = Math.round(src.width * s) + 'px';
    pv.style.height = Math.round(src.height * s) + 'px';
    const c = pv.getContext('2d');
    c.clearRect(0, 0, pv.width, pv.height);
    c.drawImage(src, 0, 0, pv.width, pv.height);
  }
  expBg.addEventListener('change', syncExportBgImg);
  expSel.addEventListener('change', syncExportTitle);
  [expBg, expDark, expSel, expBgImg].forEach((i) => i.addEventListener('change', updateExportPreview));
  $('#exp-scale').addEventListener('click', (e) => {
    const b = e.target.closest('[data-scale]');
    if (!b) return;
    expScale = +b.dataset.scale;
    for (const x of $$('[data-scale]')) x.classList.toggle('active', x === b);
  });
  $('#exp-png').addEventListener('click', async () => {
    const els = exportEls();
    await exportPreload(els);
    R.renderToCanvas(els, exportOpts(expScale)).toBlob((blob) => {
      if (blob) download(blob, exportFileName('png'));
    }, 'image/png');
  });
  $('#exp-svg').addEventListener('click', () => {
    const svg = R.toSVG(exportEls(), exportOpts(1));
    download(new Blob([svg], { type: 'image/svg+xml' }), exportFileName('svg'));
  });
  async function copyCanvasPng(c) {
    const blob = new Promise((res) => c.toBlob(res, 'image/png'));
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
  }
  let expCopyTimer = 0;
  $('#exp-copy').addEventListener('click', async () => {
    const btn = $('#exp-copy');
    try {
      const els = exportEls();
      await exportPreload(els);
      await copyCanvasPng(R.renderToCanvas(els, exportOpts(expScale)));
      btn.textContent = 'Copiada ✓';
    } catch (err) {
      btn.textContent = 'No es pot copiar: fes servir PNG';
    }
    clearTimeout(expCopyTimer);
    expCopyTimer = setTimeout(() => { btn.textContent = 'Copia'; }, 2500);
  });

  /** Alt+Maj+C: copia la selecció (o tot el dibuix) com a PNG, amb les opcions d'exportació actuals. */
  async function copyAsPng() {
    if (editing) commitText();
    const els = S.selected.size ? withFrameChildren(selectedEls()) : S.elements;
    if (!els.length) { toast('El llenç és buit: no hi ha res per copiar'); return; }
    const opts = quickExportOpts(2);
    try {
      await R.preloadImages(opts.bgImage ? els.concat([{ type: 'image', fileId: opts.bgImage.fileId }]) : els, files);
      await copyCanvasPng(R.renderToCanvas(els, opts));
      toast(S.selected.size ? 'S\'ha copiat ' + selectionLabel() + ' com a imatge' : 'S\'ha copiat el dibuix com a imatge');
    } catch (err) {
      toast('El navegador no permet copiar imatges aquí. Fes servir «Exporta la imatge…».', 4000);
    }
  }

  /* =========================================================
   * Inici
   * ========================================================= */
  function init() {
    loadSaved();
    loadFilesFromDB(loadedLegacyFiles);
    updateDocTitle();
    applyToolbarPos();
    applyZen();
    initVersion();
    S.elements = S.elements.map(normalizeElement);
    applyTheme();
    resize();
    history.stack = [snapshot()];
    history.index = 0;
    setTool('selection');
    updateUI();

    if (window.ResizeObserver) new ResizeObserver(resize).observe(app);
    else window.addEventListener('resize', resize);

    // Quan la lletra "a mà" acaba de carregar, cal tornar a mesurar els textos
    if (document.fonts && document.fonts.load) {
      Promise.all([document.fonts.load('20px "Caveat"'), document.fonts.ready])
        .catch(() => {})
        .then(() => {
          R.clearMetrics();
          for (const el of S.elements) {
            if (el.type === 'text') measureTextEl(el);
            else if (el.type === 'note') { bump(el); fitNote(el); }
          }
          if (editing) positionEditor();
          requestRender();
        });
    }
    window.addEventListener('beforeunload', () => { clearTimeout(saveTimer); saveNow(); });
    openSharedFromHash();
    document.addEventListener('visibilitychange', () => { if (document.hidden) { clearTimeout(saveTimer); saveNow(); } });
  }

  // Petita API per depurar des de la consola
  window.Pissarra = {
    get state() { return S; },
    undo, redo, fitToContent, toSVG: (opts) => R.toSVG(S.elements, Object.assign({ files }, opts || {})),
    select: (ids) => { setTool('selection'); setSelection(ids); },
  };

  init();
})();
