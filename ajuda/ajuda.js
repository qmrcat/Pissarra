/* Pissarra — guia d'ús: tema, índex, cerca, tecles de Mac i registre de canvis. */
(function () {
  'use strict';

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const root = document.documentElement;
  const SVGNS = 'http://www.w3.org/2000/svg';

  const store = {
    get(k, session) {
      try { return (session ? sessionStorage : localStorage).getItem(k); } catch (e) { return null; }
    },
    set(k, v, session) {
      try { (session ? sessionStorage : localStorage).setItem(k, v); } catch (e) { /* sense emmagatzematge */ }
    },
  };

  /* ---------- Tema ---------- */
  function syncThemeMeta() {
    const dark = root.getAttribute('data-theme') !== 'light';
    const meta = $('meta[name="theme-color"]');
    if (meta) meta.content = dark ? '#121316' : '#ffffff';
    const btn = $('#theme-btn');
    if (btn) {
      const t = dark ? 'Canvia a tema clar' : 'Canvia a tema fosc';
      btn.title = t;
      btn.setAttribute('aria-label', t);
    }
  }
  $('#theme-btn').addEventListener('click', () => {
    const next = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
    root.setAttribute('data-theme', next);
    store.set('pissarra:ajuda-tema', next, true);
    syncThemeMeta();
  });
  syncThemeMeta();

  /* ---------- Versió i registre de canvis ---------- */
  const PV = window.PissarraVersion || null;
  $$('.js-version').forEach((el) => { el.textContent = PV ? PV.version : '?'; });

  function clEntry(c, latest) {
    const box = document.createElement('div');
    box.className = 'cl-entry';
    const h = document.createElement('h4');
    h.textContent = 'Versió ' + c.v;
    if (latest) {
      const tag = document.createElement('span');
      tag.className = 'tag';
      tag.textContent = 'actual';
      h.appendChild(tag);
    }
    const ul = document.createElement('ul');
    (c.items || []).forEach((t) => {
      const li = document.createElement('li');
      li.textContent = t;
      ul.appendChild(li);
    });
    box.append(h, ul);
    return box;
  }
  if (PV && Array.isArray(PV.changes) && PV.changes.length) {
    $('#changelog-latest').appendChild(clEntry(PV.changes[0], true));
    const rest = PV.changes.slice(1);
    if (rest.length) rest.forEach((c) => $('#changelog-more').appendChild(clEntry(c, false)));
    else $('#changelog-more-wrap').hidden = true;
  } else {
    $('#changelog-more-wrap').hidden = true;
    const p = document.createElement('p');
    p.textContent = 'No s\'ha pogut carregar el registre de canvis (falta el fitxer js/version.js).';
    $('#changelog-latest').appendChild(p);
  }

  /* ---------- Dibuixos «a mà» amb el mateix generador que la pissarra ---------- */
  const SK = window.PissarraSketch;
  function svgEl(tag, attrs) {
    const el = document.createElementNS(SVGNS, tag);
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    return el;
  }

  function drawScribbles() {
    $$('.chapter-head').forEach((head, i) => {
      const svg = svgEl('svg', { class: 'scribble', viewBox: '0 0 180 12', 'aria-hidden': 'true' });
      let d = 'M2 6 L176 6';
      if (SK) d = SK.line(2, 6, 176, 5 + (i % 3), 2.2, SK.rng(1000 + i * 37), false);
      svg.appendChild(svgEl('path', { d, fill: 'none', stroke: 'currentColor', 'stroke-width': '2.2', 'stroke-linecap': 'round' }));
      head.insertAdjacentElement('afterend', svg);
    });
  }

  function drawHero() {
    const svg = $('#hero-art');
    if (!svg || !SK) return;
    const ink = { fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
    const r = (s) => SK.rng(s);
    const add = (tag, attrs) => svg.appendChild(svgEl(tag, attrs));
    const text = (x, y, t, extra) => {
      const el = svgEl('text', Object.assign({ x, y, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, extra || {}));
      el.textContent = t;
      svg.appendChild(el);
    };

    // Caixa «Idea»
    const g1 = svgEl('g', { transform: 'translate(18 30)' });
    g1.appendChild(svgEl('rect', { x: 2, y: 2, width: 146, height: 76, rx: 14, fill: 'var(--active-bg)' }));
    g1.appendChild(svgEl('path', Object.assign({ d: SK.roundedRect(150, 80, 16, 1.4, r(11), false) }, ink)));
    svg.appendChild(g1);
    text(93, 70, 'Idea', { 'font-size': '30', 'font-weight': '700' });

    // Rombe «?»
    const dm = [[300, 22], [358, 80], [300, 138], [242, 80]];
    add('path', Object.assign({ d: SK.polygon(dm, 1.3, r(23), false) }, ink));
    text(300, 80, 'i si…?', { 'font-size': '24' });

    // Fletxa Idea → rombe
    add('path', Object.assign({ d: SK.curve([[172, 70], [205, 62], [236, 76]], 1, r(31), false) }, ink));
    add('path', Object.assign({ d: SK.arrowhead([236, 76], [205, 62], 14, 1, r(32)) }, ink));

    // El·lipse «Pla»
    add('ellipse', { cx: 92, cy: 206, rx: 62, ry: 32, fill: 'var(--chip)' });
    add('path', Object.assign({ d: SK.ellipse(92, 206, 64, 34, 1.2, r(41), false) }, ink));
    text(92, 206, 'Pla', { 'font-size': '26' });

    // Fletxa Idea → Pla
    add('path', Object.assign({ d: SK.line(92, 116, 92, 166, 1, r(51), false) }, ink));
    add('path', Object.assign({ d: SK.arrowhead([92, 168], [92, 116], 13, 1, r(52)) }, ink));

    // Pòsit
    const note = svgEl('g', { transform: 'rotate(-4 318 205)' });
    note.appendChild(svgEl('rect', { x: 250, y: 168, width: 136, height: 78, rx: 3, fill: 'var(--note)', style: 'filter: drop-shadow(0 6px 8px rgba(0,0,0,.25))' }));
    const nt = svgEl('text', { x: 318, y: 207, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': '25', style: 'fill: var(--note-ink)' });
    nt.textContent = 'Fem-ho!';
    note.appendChild(nt);
    svg.appendChild(note);

    // Fletxa rombe → pòsit
    add('path', Object.assign({ d: SK.curve([[300, 140], [292, 152], [298, 166]], 1, r(61), false) }, ink));
    add('path', Object.assign({ d: SK.arrowhead([298, 166], [292, 150], 12, 1, r(62)) }, ink));
  }

  drawScribbles();
  drawHero();

  /* ---------- Tecles de Mac ---------- */
  const MAC_KEYS = { Ctrl: ['⌘', 'Cmd'], Alt: ['⌥', 'Opció'], Maj: ['⇧', 'Majúscules'] };
  const kbds = $$('main kbd').filter((k) => !k.classList.contains('search-key'));
  kbds.forEach((k) => { k.dataset.k = k.textContent; });

  function setOS(os) {
    kbds.forEach((k) => {
      const m = os === 'mac' && MAC_KEYS[k.dataset.k];
      k.textContent = m ? m[0] : k.dataset.k;
      if (m) k.title = m[1];
      else k.removeAttribute('title');
    });
    $$('[data-os]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.os === os)));
  }
  $$('[data-os]').forEach((b) => b.addEventListener('click', () => {
    store.set('pissarra:ajuda-teclat', b.dataset.os);
    setOS(b.dataset.os);
  }));
  const savedOS = store.get('pissarra:ajuda-teclat');
  const isMac = /Mac|iPhone|iPad|iPod/i.test((navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || navigator.userAgent || '');
  setOS(savedOS === 'mac' || savedOS === 'pc' ? savedOS : isMac ? 'mac' : 'pc');

  /* ---------- Índex lateral (calaix a la tauleta i al mòbil) ---------- */
  const tocBtn = $('#toc-btn');
  function setToc(open) {
    document.body.classList.toggle('toc-open', open);
    tocBtn.setAttribute('aria-expanded', String(open));
    if (open) {
      const cur = $('#toc a[aria-current="true"]') || $('#toc a');
      if (cur) cur.focus({ preventScroll: true });
    }
  }
  tocBtn.addEventListener('click', () => setToc(!document.body.classList.contains('toc-open')));
  $('#backdrop').addEventListener('click', () => setToc(false));
  $$('#toc a').forEach((a) => a.addEventListener('click', () => setToc(false)));

  /* Capítol actual a l'índex */
  const chapters = $$('.chapter');
  const tocLinks = new Map($$('#toc-list a').map((a) => [a.getAttribute('href').slice(1), a]));
  function markCurrent() {
    const y = window.scrollY + $('.site-head').offsetHeight + 80;
    let cur = null;
    for (const c of chapters) {
      if (c.hidden) continue;
      if (c.offsetTop <= y) cur = c;
    }
    if (window.scrollY > 0 && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4) {
      const vis = chapters.filter((c) => !c.hidden);
      if (vis.length) cur = vis[vis.length - 1];
    }
    tocLinks.forEach((a, id) => a.setAttribute('aria-current', String(!!cur && cur.id === id)));
  }

  /* Botó per tornar a dalt */
  const toTop = $('#to-top');
  toTop.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    $('#q').focus({ preventScroll: true });
  });

  let ticking = false;
  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      markCurrent();
      toTop.classList.toggle('show', window.scrollY > 900);
    });
  }, { passive: true });
  window.addEventListener('resize', markCurrent);
  markCurrent();

  /* ---------- Cerca ---------- */
  const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const q = $('#q');
  const qClear = $('#q-clear');
  const status = $('#search-status');
  const noRes = $('#no-results');
  const hero = $('#inici');
  const keysTable = $('#keys-table');
  const keyRows = keysTable ? $$('tbody tr', keysTable) : [];

  // Text de cerca de cada apartat, amb les tecles com a PC (Ctrl, Alt, Maj) i també com a Mac.
  const macWords = ' cmd command opcio option ';
  const plainText = (el) => {
    const c = el.cloneNode(true);
    c.querySelectorAll('kbd[data-k]').forEach((k) => { k.textContent = k.dataset.k; });
    return c.textContent;
  };
  const topics = $$('.topic').map((t) => {
    const chap = t.closest('.chapter');
    const title = $('h2', chap).textContent;
    const raw = plainText(t);
    return { el: t, chap, text: norm(title + ' ' + raw.replace(/\s+/g, ' ')) + (/Ctrl|Alt/.test(raw) ? macWords : '') };
  });
  keyRows.forEach((tr) => { tr._text = norm(plainText(tr).replace(/\s+/g, ' ')); });

  function unmark() {
    $$('main mark').forEach((m) => {
      const p = m.parentNode;
      p.replaceChild(document.createTextNode(m.textContent), m);
      p.normalize();
    });
  }

  function highlight(scope, terms) {
    const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT, {
      acceptNode(n) {
        if (!n.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        const p = n.parentElement;
        if (!p || p.closest('svg, mark, script, style') || p.offsetParent === null && p.tagName !== 'SUMMARY') return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach((node) => {
      const src = node.nodeValue;
      // Text normalitzat amb el mapa de posicions a l'original
      let n = '';
      const map = [];
      for (let i = 0; i < src.length; i++) {
        const c = norm(src[i]);
        for (let j = 0; j < c.length; j++) { n += c[j]; map.push(i); }
      }
      const ranges = [];
      terms.forEach((t) => {
        let from = 0;
        let at;
        while (t && (at = n.indexOf(t, from)) !== -1) {
          ranges.push([map[at], map[at + t.length - 1] + 1]);
          from = at + t.length;
        }
      });
      if (!ranges.length) return;
      ranges.sort((a, b) => a[0] - b[0]);
      const merged = [];
      ranges.forEach((r) => {
        const last = merged[merged.length - 1];
        if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
        else merged.push(r.slice());
      });
      const frag = document.createDocumentFragment();
      let pos = 0;
      merged.forEach(([a, b]) => {
        if (a > pos) frag.appendChild(document.createTextNode(src.slice(pos, a)));
        const m = document.createElement('mark');
        m.textContent = src.slice(a, b);
        frag.appendChild(m);
        pos = b;
      });
      if (pos < src.length) frag.appendChild(document.createTextNode(src.slice(pos)));
      node.parentNode.replaceChild(frag, node);
    });
  }

  let openedByUs = [];
  function runSearch() {
    const raw = q.value.trim();
    qClear.hidden = !raw;
    unmark();
    openedByUs.forEach((d) => { d.open = false; });
    openedByUs = [];

    const terms = norm(raw).split(/\s+/).filter(Boolean);
    const active = terms.length > 0;
    hero.hidden = active;

    let count = 0;
    const visibleChapters = new Set();
    topics.forEach((tp) => {
      let ok = !active || terms.every((t) => tp.text.includes(t));
      // A la taula de dreceres es filtren les files una per una
      if (tp.el.contains(keysTable)) {
        let rowsShown = 0;
        let group = null;
        let groupHas = false;
        const flush = () => { if (group) group.hidden = !groupHas; };
        keyRows.forEach((tr) => {
          if (tr.classList.contains('group-row')) { flush(); group = tr; groupHas = false; return; }
          const show = !active || terms.every((t) => tr._text.includes(t) || macWords.includes(' ' + t) && /ctrl|alt/.test(tr._text));
          tr.hidden = !show;
          if (show) { rowsShown++; groupHas = true; }
        });
        flush();
        ok = !active || rowsShown > 0;
      }
      tp.el.hidden = !ok;
      if (ok) { count++; visibleChapters.add(tp.chap); }
    });

    chapters.forEach((c) => { c.hidden = active && !visibleChapters.has(c); });
    tocLinks.forEach((a, id) => a.parentElement.classList.toggle('dim', active && !visibleChapters.has(document.getElementById(id))));

    noRes.hidden = !active || count > 0;
    status.hidden = !active || count === 0;
    if (active && count) status.textContent = count === 1 ? '1 apartat conté «' + raw + '».' : count + ' apartats contenen «' + raw + '».';

    if (active && count) {
      // Obre les preguntes que coincideixen
      $$('.faq details').forEach((d) => {
        if (!d.open && terms.every((t) => norm(plainText(d)).includes(t))) { d.open = true; openedByUs.push(d); }
      });
      $$('.topic:not([hidden])').forEach((t) => highlight(t, terms));
    }
    markCurrent();
  }

  let timer = 0;
  q.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      runSearch();
      if (q.value.trim()) window.scrollTo({ top: 0 });
    }, 120);
  });
  q.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { q.value = ''; runSearch(); q.blur(); }
    else if (e.key === 'Enter') {
      const first = $('.topic:not([hidden])');
      if (first) first.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });
  qClear.addEventListener('click', () => { q.value = ''; runSearch(); q.focus(); });

  document.addEventListener('keydown', (e) => {
    const typing = e.target.closest && e.target.closest('input, textarea, [contenteditable="true"]');
    if (e.key === 'Escape' && document.body.classList.contains('toc-open')) { setToc(false); tocBtn.focus(); return; }
    if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === '/') { e.preventDefault(); q.focus(); q.select(); }
  });

  // Si s'entra amb un enllaç a un apartat, s'hi va (encara que la pàgina ja hagi pintat)
  if (location.hash) {
    const t = document.getElementById(location.hash.slice(1));
    if (t) requestAnimationFrame(() => t.scrollIntoView({ block: 'start' }));
  }
})();
