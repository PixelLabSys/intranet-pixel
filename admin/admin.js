/* Backoffice Pixel — Corte 1: acceso (correo y contraseña), Banner, Menús, Administradores.
   Todo el contenido dinámico se pinta con createElement/textContent (PX.h). La seguridad real vive en las políticas RLS. */
(function () {
  'use strict';
  var h = PX.h, CFG = window.PX_CONFIG, app = document.getElementById('app');
  var BANNER_KEYS = ['banner_eyebrow', 'banner_title', 'banner_text'];
  var INACTIVITY_MS = 30 * 60 * 1000;

  // Un enlace de invitación o recuperación llega con #...type=invite|recovery: hay que pedir contraseña nueva.
  var needPassword = /[#&]type=(invite|recovery)\b/.test(location.hash);

  if (!CFG || !CFG.url || !CFG.anonKey) { app.append(center(card(h('p', null, 'El backoffice aún no está conectado a un proyecto Supabase.')))); return; }
  var sb = supabase.createClient(CFG.url, CFG.anonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });

  /* ---------------- utilidades de interfaz ---------------- */
  function center(c) { return h('div', { class: 'center' }, c); }
  function card() { var c = h('div', { class: 'card' }, logos()); [].slice.call(arguments).forEach(function (x) { c.append(x); }); return c; }
  function logos() { var d = document.createElement('div'); d.append(h('img', { class: 'logo logo-claro', src: '../logo-claro.png', alt: 'Pixel Graphic' }), h('img', { class: 'logo logo-oscuro', src: '../logo-oscuro.png', alt: 'Pixel Graphic' })); return d; }
  function msg(kind, text) { return h('div', { class: 'msg ' + (kind || '') , role: kind === 'err' ? 'alert' : 'status' }, text); }
  function field(label, input) { return h('div', null, h('label', null, label), input); }
  function setMsg(box, kind, text) { box.textContent = ''; if (text) box.append(msg(kind, text)); }
  function show(node) { app.textContent = ''; app.append(node); }
  function friendly(e) { var m = (e && e.message) || ''; if (/Invalid login/i.test(m)) return 'Correo o contraseña incorrectos.'; if (/rate|too many/i.test(m)) return 'Demasiados intentos. Espera un momento.'; return m || 'Ocurrió un error. Intenta de nuevo.'; }
  function busy(btn, on) { btn.disabled = on; }

  /* ---------------- flujo de acceso ---------------- */
  async function start() {
    var s = (await sb.auth.getSession()).data.session;
    if (!s) return viewLogin();
    if (needPassword) return viewSetPassword();
    var uid = s.user.id;
    var adm = await sb.from('admins').select('user_id').eq('user_id', uid).maybeSingle();
    if (!adm.data) return viewNoAdmin();
    viewShell(s.user);
  }

  function viewLogin() {
    var email = h('input', { type: 'email', autocomplete: 'username', required: true }), pw = h('input', { type: 'password', autocomplete: 'current-password', required: true });
    var out = h('div'), btn = h('button', { class: 'b pri full', type: 'submit' }, 'Entrar');
    var forgot = h('button', { class: 'link', type: 'button' }, 'Olvidé mi contraseña');
    forgot.onclick = async function () {
      if (!email.value) return setMsg(out, 'err', 'Escribe tu correo arriba y vuelve a pulsar.');
      await sb.auth.resetPasswordForEmail(email.value.trim(), { redirectTo: location.origin + location.pathname });
      setMsg(out, 'ok', 'Si el correo es de un administrador, recibirás un enlace para crear una contraseña nueva.'); // misma respuesta exista o no
    };
    var g = h('button', { class: 'b full', type: 'button' }, 'Continuar con Google');
    g.onclick = async function () {
      var r = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
      if (r.error) setMsg(out, 'err', 'Google aún no está activado. Usa tu correo y contraseña.');
    };
    var oauthErr = /error_description|error=/.test(location.hash + location.search);
    if (oauthErr) { history.replaceState(null, '', location.pathname); setMsg(out, 'err', 'Esa cuenta no está autorizada. Pide a un administrador que te agregue.'); }
    var f = h('form', null, h('h1', null, 'Backoffice'), g, h('p', { class: 'eyebrow', style: 'margin:16px 0 0;text-align:center' }, 'o con correo y contraseña'), field('Correo', email), field('Contraseña', pw), btn, out, forgot);
    f.onsubmit = async function (e) {
      e.preventDefault(); busy(btn, true);
      var r = await sb.auth.signInWithPassword({ email: email.value.trim(), password: pw.value });
      busy(btn, false);
      if (r.error) return setMsg(out, 'err', friendly(r.error));
      start();
    };
    show(center(card(f)));
  }

  function viewSetPassword() {
    var p1 = h('input', { type: 'password', autocomplete: 'new-password', minlength: 12, required: true }), p2 = h('input', { type: 'password', autocomplete: 'new-password', required: true });
    var out = h('div'), btn = h('button', { class: 'b pri full', type: 'submit' }, 'Guardar contraseña');
    var f = h('form', null, h('h1', null, 'Crea tu contraseña'), h('p', { class: 'eyebrow' }, 'Mínimo 12 caracteres'), field('Contraseña nueva', p1), field('Repítela', p2), btn, out);
    f.onsubmit = async function (e) {
      e.preventDefault();
      if (p1.value.length < 12) return setMsg(out, 'err', 'Usa al menos 12 caracteres.');
      if (p1.value !== p2.value) return setMsg(out, 'err', 'Las contraseñas no coinciden.');
      busy(btn, true);
      var r = await sb.auth.updateUser({ password: p1.value });
      busy(btn, false);
      if (r.error) return setMsg(out, 'err', friendly(r.error));
      needPassword = false; history.replaceState(null, '', location.pathname); start();
    };
    show(center(card(f)));
  }

  function viewNoAdmin() {
    var b = h('button', { class: 'b full', type: 'button' }, 'Salir'); b.onclick = logout;
    show(center(card(h('h1', null, 'Sin acceso'), h('p', null, 'Esta cuenta no es administradora del backoffice. Pídele acceso a un administrador.'), b)));
  }

  async function logout() { await sb.auth.signOut(); location.hash = ''; viewLogin(); }

  /* ---------------- cierre por inactividad ---------------- */
  var idleTimer;
  function armIdle() {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(function () { logout(); }, INACTIVITY_MS);
  }
  ['click', 'keydown', 'pointerdown', 'touchstart'].forEach(function (ev) { document.addEventListener(ev, function () { if (idleTimer) armIdle(); }, { passive: true }); });

  /* ---------------- shell ---------------- */
  var current = 'banner';
  /* Novedades: el círculo rojo cuenta las entradas de Ayuda más nuevas que la última que esta persona vio (se recuerda por navegador). */
  function ayudaKey() { return 'px_ayuda_visto_' + (me0 && me0.id); }
  var me0 = null, refreshBadge = function () {};
  function ayudaSeen() { try { return localStorage.getItem(ayudaKey()) || ''; } catch (e) { return ''; } }
  function ayudaUnread() { var seen = ayudaSeen(), N = (window.PX_AYUDA && PX_AYUDA.novedades) || []; return N.filter(function (n) { return n.id > seen; }); }
  function viewShell(user) {
    me0 = user;
    armIdle();
    var badge = null, main = h('main'), tabs = [
      ['banner', 'Banner', 'image'], ['menus', 'Menús', 'menu'], ['noticias', 'Noticias', 'megaphone'],
      ['calendario', 'Calendario', 'calendar'], ['herramientas', 'Herramientas', 'gear'], ['manuales', 'Manuales', 'book'], ['accesos', 'Accesos', 'users'], ['admins', 'Administradores', 'shield'], ['ayuda', 'Ayuda', 'help']
    ], btns = {};
    var aside = h('aside', null, logos()), tabsBox = h('nav', { class: 'tabs', 'aria-label': 'Módulos' });
    tabs.forEach(function (t) {
      var b = h('button', { class: 'tab', type: 'button' }, PX.svgIcon(t[2], 16), t[1]); btns[t[0]] = b;
      b.onclick = function () { go(t[0]); }; tabsBox.append(b);
      if (t[0] === 'ayuda') { badge = h('span', { class: 'dot hidden', 'aria-label': 'Novedades sin leer' }); b.append(badge); }
    });
    aside.append(tabsBox);
    refreshBadge = function () { var n = ayudaUnread().length; if (badge) { badge.textContent = n > 9 ? '9+' : String(n); badge.classList.toggle('hidden', n === 0); } };
    refreshBadge();
    var out = h('button', { class: 'b', type: 'button' }, h('span', { class: 'lg-long' }, 'Cerrar sesión'), h('span', { class: 'lg-short' }, 'Salir')); out.onclick = logout;
    var theme = h('button', { class: 'sw-theme', type: 'button', role: 'switch', 'aria-label': 'Cambiar tema' });
    var knob = h('span', { class: 'knob' }, PX.svgIcon('sun'), PX.svgIcon('moon'));
    knob.firstChild.setAttribute('class', 'sun'); knob.lastChild.setAttribute('class', 'moon');
    theme.append(knob);
    function syncTheme() { theme.setAttribute('aria-checked', document.documentElement.classList.contains('dark') ? 'false' : 'true'); }
    theme.onclick = function () { var d = document.documentElement.classList.toggle('dark'); try { localStorage.setItem('theme', d ? 'dark' : 'light'); } catch (e) {} syncTheme(); };
    syncTheme();
    var meta = user.user_metadata || {}, pic = meta.avatar_url || meta.picture, nm = meta.full_name || meta.name || '';
    var av = pic && /^https:\/\//.test(pic)
      ? h('img', { class: 'avatar', src: pic, alt: '', referrerpolicy: 'no-referrer' })
      : h('span', { class: 'avatar ini' }, (nm || user.email || '?').charAt(0).toUpperCase());
    aside.append(h('div', { class: 'foot' }, av, nm ? h('span', { class: 'nm' }, nm) : null, h('span', null, user.email), theme, out));
    function go(k) {
      current = k; Object.keys(btns).forEach(function (x) { btns[x].classList.toggle('on', x === k); });
      try { btns[k].scrollIntoView({ inline: 'center', block: 'nearest' }); } catch (e) {}
      main.textContent = '';
      var mods = { banner: modBanner, menus: modMenus, noticias: modNews, calendario: modCalendar, herramientas: modTools, manuales: modManuals, accesos: modAccess, admins: modAdmins, ayuda: modAyuda };
      mods[k] ? mods[k](main, user) : modSoon(main, k);
    }
    show(h('div', { class: 'shell' }, aside, main));
    go(current);
  }
  function modSoon(root, k) { root.append(h('h1', null, 'Próximamente'), h('p', { class: 'soon' }, 'Este módulo se activa en un corte posterior, cuando valides el actual.')); }

  /* Editor de texto en vivo (sin códigos): se escribe y se da formato sobre el propio texto, que se ve como quedará en la intranet.
     Internamente se guarda con marcas [l] [b] [c:color] (formato que ya entiende la intranet), pero el usuario nunca las ve.
     richEditor(inicial, { maxText, dbMax, style, tall, placeholder }) -> { node, value (get/set), tooLong(), focus() } */
  function richEditor(initial, opts) {
    opts = opts || {};
    var el = h('div', { class: 'rte' + (opts.tall ? ' tall' : ''), contenteditable: 'true', role: 'textbox', 'aria-multiline': opts.multiline ? 'true' : 'false', spellcheck: 'true', 'data-ph': opts.placeholder || '', style: opts.style || '' });
    var lastSel = null, ed = { node: el };
    function parse(str) {
      var runs = [], w = null, c = null;
      String(str || '').split(/(\[\/?[lb]\]|\[c:[a-z]+\]|\[\/c\])/).forEach(function (t) {
        var m;
        if ((m = /^\[(\/?)([lb])\]$/.exec(t))) w = m[1] ? null : m[2];
        else if ((m = /^\[c:([a-z]+)\]$/.exec(t))) c = PX.COLORS[m[1]] ? m[1] : null;
        else if (t === '[/c]') c = null;
        else if (t) runs.push({ t: t.replace(/［/g, '['), w: w, c: c });
      });
      return runs;
    }
    function merge(runs) {
      var out = [];
      runs.forEach(function (r) { if (!r.t) return; var l = out[out.length - 1]; if (l && l.w === r.w && l.c === r.c) l.t += r.t; else out.push({ t: r.t, w: r.w, c: r.c }); });
      return out;
    }
    function render(runs) {
      el.textContent = '';
      var m = merge(runs);
      m.forEach(function (r) {
        if (r.w || r.c) el.appendChild(h('span', { class: (r.w ? 'w-' + r.w : '') + (r.w && r.c ? ' ' : '') + (r.c ? 'c-' + r.c : '') }, r.t));
        else el.appendChild(document.createTextNode(r.t));
      });
      if (opts.multiline && m.length && /\n$/.test(m[m.length - 1].t)) el.appendChild(document.createElement('br')); // para que el salto final se vea
    }
    // Reemplaza la selección (o inserta en el cursor) por texto plano, conservando el formato del entorno (solo modo varias líneas)
    function insertPlain(t) {
      var runs = domRuns(), total = runs.reduce(function (n, r) { return n + r.t.length; }, 0);
      var sel = getSel() || lastSel || [total, total], a = sel[0], b = sel[1];
      function slice(from, to) {
        var out = [], pos = 0;
        runs.forEach(function (r) { var s0 = pos, e0 = pos + r.t.length; pos = e0; var i1 = Math.max(from, s0) - s0, i2 = Math.min(to, e0) - s0; if (i2 > i1) out.push({ t: r.t.slice(i1, i2), w: r.w, c: r.c }); });
        return out;
      }
      var before = slice(0, a), after = slice(b, Infinity), fm = before[before.length - 1] || after[0] || { w: null, c: null };
      render(before.concat([{ t: t, w: fm.w, c: fm.c }], after)); el.focus(); setSel(a + t.length, a + t.length); lastSel = [a + t.length, a + t.length];
    }
    function domRuns() {
      var runs = [];
      (function walk(node, w, c) {
        node.childNodes.forEach(function (n) {
          if (n.nodeType === 3) { runs.push({ t: n.nodeValue.replace(/ /g, ' ').replace(opts.multiline ? /\r/g : /[\r\n]+/g, opts.multiline ? '' : ' '), w: w, c: c }); return; }
          if (n.nodeType !== 1 || n.nodeName === 'BR') return;
          var w2 = n.classList.contains('w-l') ? 'l' : n.classList.contains('w-b') ? 'b' : w, c2 = c;
          Object.keys(PX.COLORS).forEach(function (k) { if (n.classList.contains('c-' + k)) c2 = k; });
          walk(n, w2, c2);
        });
      })(el, null, null);
      return runs;
    }
    function textLen() { return domRuns().reduce(function (n, r) { return n + r.t.length; }, 0); }
    function serialize() {
      return merge(domRuns()).map(function (r) {
        var t = r.t.replace(/\[(\/?[lb]|\/c|c:[a-z]+)\]/g, function (m) { return '［' + m.slice(1); }); // un "[b]" escrito a mano no debe contar como formato
        if (r.w) t = '[' + r.w + ']' + t + '[/' + r.w + ']';
        if (r.c) t = '[c:' + r.c + ']' + t + '[/c]';
        return t;
      }).join('');
    }
    function getSel() {
      var s = window.getSelection(); if (!s.rangeCount) return null;
      var r = s.getRangeAt(0); if (!el.contains(r.startContainer) || !el.contains(r.endContainer)) return null;
      var pre = document.createRange(); pre.selectNodeContents(el); pre.setEnd(r.startContainer, r.startOffset); var a = pre.toString().length;
      pre.setEnd(r.endContainer, r.endOffset); return [a, pre.toString().length];
    }
    function setSel(a, b) {
      var r = document.createRange(), pos = 0, started = false, ended = false, last = null;
      (function walk(node) {
        node.childNodes.forEach(function (n) {
          if (ended) return;
          if (n.nodeType === 3) {
            var len = n.nodeValue.length; last = n;
            if (!started && a <= pos + len) { r.setStart(n, a - pos); started = true; }
            if (started && b <= pos + len) { r.setEnd(n, b - pos); ended = true; }
            pos += len;
          } else if (n.nodeType === 1) walk(n);
        });
      })(el);
      if (!started) { r.selectNodeContents(el); r.collapse(false); } else if (!ended) { r.setEnd(last, last.nodeValue.length); }
      var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
    }
    function remember() { var s = getSel(); if (s) lastSel = s; }
    ed.apply = function (kind, val) { // kind: 'w' (peso) o 'c' (color); val: 'l' | 'b' | clave de color | null (quitar)
      var sel = getSel() || lastSel; if (!sel || sel[0] === sel[1]) { ed.hint && ed.hint('Primero selecciona el texto al que quieres dar formato.'); return; }
      ed.hint && ed.hint('');
      var a = sel[0], b = sel[1], pos = 0, out = [];
      domRuns().forEach(function (r) {
        var s0 = pos, e0 = pos + r.t.length; pos = e0;
        if (e0 <= a || s0 >= b) { out.push(r); return; }
        var i1 = Math.max(a, s0) - s0, i2 = Math.min(b, e0) - s0;
        if (i1 > 0) out.push({ t: r.t.slice(0, i1), w: r.w, c: r.c });
        var mid = { t: r.t.slice(i1, i2), w: r.w, c: r.c }; mid[kind] = val; out.push(mid);
        if (i2 < r.t.length) out.push({ t: r.t.slice(i2), w: r.w, c: r.c });
      });
      render(out); el.focus(); setSel(a, b); lastSel = [a, b];
    };
    el.addEventListener('beforeinput', function (e) {
      if (/^insertParagraph|^insertLineBreak/.test(e.inputType)) { e.preventDefault(); if (opts.multiline && (!opts.maxText || textLen() < opts.maxText)) insertPlain('\n'); return; }       // una sola línea (o salto manual en modo varias líneas)
      if (/^format/.test(e.inputType)) { e.preventDefault(); return; }                                  // sin negrita/cursiva nativas
      if (opts.maxText && /^insert/.test(e.inputType) && e.inputType !== 'insertFromPaste' && textLen() >= opts.maxText) { var s = getSel(); if (!s || s[0] === s[1]) e.preventDefault(); }
    });
    el.addEventListener('paste', function (e) { // siempre texto plano
      e.preventDefault();
      var raw = ((e.clipboardData || window.clipboardData).getData('text') || '');
      var t = opts.multiline ? raw.replace(/\r/g, '').replace(/[ \t\u00a0]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n') : raw.replace(/\s+/g, ' ');
      if (opts.maxText) { var s = getSel(), sel = s ? s[1] - s[0] : 0; t = t.slice(0, Math.max(0, opts.maxText - textLen() + sel)); }
      if (t) { if (opts.multiline) insertPlain(t); else document.execCommand('insertText', false, t); }
    });
    el.addEventListener('drop', function (e) { e.preventDefault(); });
    el.addEventListener('keydown', function (e) {
      if ((e.metaKey || e.ctrlKey) && /^[biu]$/i.test(e.key)) { e.preventDefault(); if (/b/i.test(e.key)) ed.apply('w', 'b'); }
    });
    el.addEventListener('input', function () { if (!el.textContent) el.textContent = ''; if (opts.maxText && textLen() > opts.maxText) { var s = getSel(); render(cut(domRuns(), opts.maxText)); setSel(opts.maxText, opts.maxText); } });
    function cut(runs, n) { var out = [], used = 0; runs.forEach(function (r) { if (used >= n) return; out.push({ t: r.t.slice(0, n - used), w: r.w, c: r.c }); used += r.t.length; }); return out; }
    ['keyup', 'mouseup', 'touchend', 'focus', 'blur'].forEach(function (ev) { el.addEventListener(ev, remember); });
    document.addEventListener('selectionchange', function () { if (document.activeElement === el) remember(); });
    Object.defineProperty(ed, 'value', { get: function () { return serialize().trim(); }, set: function (v) { render(parse(v)); } });
    ed.tooLong = function () { return !!opts.dbMax && ed.value.length > opts.dbMax; };
    ed.value = initial;
    return ed;
  }

  /* Campo con barra de formato (Ligero/Normal/Negrita y colores) encima del editor en vivo. */
  function weightField(label, ed) {
    var hint = h('span', { class: 'hint' }, 'Selecciona el texto y elige el formato');
    ed.hint = function (t) { hint.textContent = t || 'Selecciona el texto y elige el formato'; hint.style.color = t ? 'var(--danger)' : ''; };
    var bar = h('div', { class: 'tb' }), bar2 = h('div', { class: 'tb' });
    function keep(btn) { btn.onmousedown = function (e) { e.preventDefault(); }; btn.ontouchstart = function (e) { e.preventDefault(); btn.click(); }; return btn; }
    [['l', 'Ligero'], [null, 'Normal'], ['b', 'Negrita']].forEach(function (x) {
      var bt = keep(h('button', { class: 'b', type: 'button', style: 'font-weight:' + ({ l: 300, n: 400, b: 700 })[x[0] || 'n'] }, x[1]));
      bt.onclick = function () { ed.apply('w', x[0]); }; bar.append(bt);
    });
    bar.append(hint);
    bar2.append(h('span', { class: 'hint' }, 'Color:'));
    var auto = keep(h('button', { class: 'sw auto', type: 'button', title: 'Color automático', 'aria-label': 'Color automático' })); auto.onclick = function () { ed.apply('c', null); }; bar2.append(auto);
    Object.keys(PX.COLORS).forEach(function (k) {
      var sw = keep(h('button', { class: 'sw', type: 'button', title: PX.COLOR_LABELS[k], 'aria-label': PX.COLOR_LABELS[k], style: 'background:' + PX.COLORS[k] }));
      sw.onclick = function () { ed.apply('c', k); }; bar2.append(sw);
    });
    return h('div', null, h('label', null, label), bar, bar2, ed.node);
  }

  /* ---------------- Banner ---------------- */
  function resizeImage(file, maxW) {
    // Re-codifica en JPEG: reduce peso y elimina metadatos EXIF (p. ej. ubicación).
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        var sc = Math.min(1, maxW / im.width), c = document.createElement('canvas');
        c.width = Math.round(im.width * sc); c.height = Math.round(im.height * sc);
        var ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(im, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(function (b) { b ? res(b) : rej(new Error('No se pudo procesar la imagen')); }, 'image/jpeg', 0.85);
      };
      im.onerror = function () { URL.revokeObjectURL(url); rej(new Error('El archivo no es una imagen válida (usa JPG, PNG o WebP).')); };
      im.src = url;
    });
  }


  /* Editor de imagen (como en Sistema de Solicitudes): Zoom + Alto del espacio + arrastrar. Lo que ves es lo que se publica.
     opts: { refW, alto, altoMin, altoMax, outW, title }. "Alto" se expresa en px sobre un ancho de referencia refW.
     Devuelve { blob, alto } (JPEG ya recortado; al re-codificar se eliminan metadatos EXIF) o null si se cancela. */
  function imageEditor(file, opts) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file), im = new Image();
      im.onerror = function () { URL.revokeObjectURL(url); reject(new Error('El archivo no es una imagen válida (usa JPG, PNG o WebP).')); };
      im.onload = function () {
        URL.revokeObjectURL(url);
        var vw = Math.min(560, window.innerWidth - 80), alto = opts.alto, vh = Math.round(vw * alto / opts.refW);
        if (opts.fixed) { vw = Math.max(200, Math.min(vw, Math.floor((window.innerHeight - 300) * opts.refW / alto))); vh = Math.round(vw * alto / opts.refW); } // formato fijo: que quepa en pantalla
        var cv = h('canvas', { width: vw, height: vh }), ctx = cv.getContext('2d');
        var st = { m: 1, x: 0, y: 0 }; // m: zoom (1 = cubre el espacio); x,y: desplazamiento
        function cover() { return Math.max(vw / im.width, vh / im.height); }
        var zoom = h('input', { type: 'range', min: 1, max: 4, step: 0.01, value: 1, 'aria-label': 'Zoom' });
        var altoR = h('input', { type: 'range', min: opts.altoMin, max: opts.altoMax, step: 5, value: alto, 'aria-label': 'Alto' }), altoV = h('span', { class: 'hint', style: 'min-width:48px;text-align:right' }, alto + 'px');
        function clamp() { var s = cover() * st.m, mx = Math.max(0, (im.width * s - vw) / 2), my = Math.max(0, (im.height * s - vh) / 2); st.x = Math.max(-mx, Math.min(mx, st.x)); st.y = Math.max(-my, Math.min(my, st.y)); }
        function paint(c, cx, k) { var s = cover() * st.m * k; cx.drawImage(im, c.width / 2 + st.x * k - im.width * s / 2, c.height / 2 + st.y * k - im.height * s / 2, im.width * s, im.height * s); }
        function draw() { clamp(); ctx.clearRect(0, 0, vw, vh); paint(cv, ctx, 1); }
        zoom.oninput = function () { st.m = parseFloat(zoom.value); draw(); };
        altoR.oninput = function () { alto = parseInt(altoR.value, 10); vh = Math.round(vw * alto / opts.refW); cv.height = vh; altoV.textContent = alto + 'px'; draw(); };
        var drag = null;
        cv.onpointerdown = function (e) { drag = { x: e.clientX, y: e.clientY, ox: st.x, oy: st.y }; cv.setPointerCapture(e.pointerId); };
        cv.onpointermove = function (e) { if (!drag) return; var k = vw / cv.clientWidth; st.x = drag.ox + (e.clientX - drag.x) * k; st.y = drag.oy + (e.clientY - drag.y) * k; draw(); };
        cv.onpointerup = cv.onpointercancel = function () { drag = null; };
        cv.addEventListener('wheel', function (e) { e.preventDefault(); st.m = Math.min(4, Math.max(1, st.m * (e.deltaY < 0 ? 1.06 : 0.94))); zoom.value = st.m; draw(); }, { passive: false });
        var ok = h('button', { class: 'b pri', type: 'button' }, 'Usar esta imagen'), no = h('button', { class: 'b', type: 'button' }, 'Cancelar');
        var ov = h('div', { class: 'ov', role: 'dialog', 'aria-modal': 'true' }, h('div', { class: 'dlg' }, h('h2', null, opts.title || 'Encuadra la imagen'), cv,
          h('div', { class: 'tb' }, h('label', { style: 'min-width:40px;margin:0' }, 'Zoom'), zoom),
          opts.fixed ? null : h('div', { class: 'tb' }, h('label', { style: 'min-width:40px;margin:0' }, 'Alto'), altoR, altoV),
          h('p', { class: 'eyebrow' }, opts.fixed ? 'Formato fijo de ' + opts.refW + ' × ' + opts.alto + ' px. Arrastra la imagen y usa el Zoom para ajustar qué parte se ve.' : 'Arrastra la imagen para ajustar qué parte se ve.'), h('div', { class: 'actions' }, ok, no)));
        function close(v) { document.removeEventListener('keydown', onKey); ov.remove(); resolve(v); }
        function onKey(e) { if (e.key === 'Escape') close(null); }
        document.addEventListener('keydown', onKey);
        no.onclick = function () { close(null); };
        ok.onclick = function () {
          var out = document.createElement('canvas'); out.width = opts.outW; out.height = Math.round(opts.outW * alto / opts.refW);
          paint(out, out.getContext('2d'), opts.outW / vw);
          out.toBlob(function (b) { b ? close({ blob: b, alto: alto }) : close(null); }, 'image/jpeg', 0.88);
        };
        document.body.appendChild(ov); draw(); ok.focus();
      };
      im.src = url;
    });
  }

  async function modBanner(root) {
    root.append(h('p', { class: 'eyebrow' }, 'Portada'), h('h1', null, 'Banner'));
    var r = await sb.from('site_settings').select('key,value,updated_at');
    if (r.error) return root.append(msg('err', 'No se pudo cargar: ' + friendly(r.error)));
    var cur = {}; r.data.forEach(function (x) { cur[x.key] = x; });
    var out = h('div'), imgPath = (cur.banner_image && cur.banner_image.value) || '';
    var prev = h('div', { class: 'preview', style: 'aspect-ratio:16/6' }, 'Sin imagen (se muestra el fondo de píxeles)');
    function paint() {
      var u = PX.mediaUrl(CFG, imgPath); prev.textContent = '';
      if (u) { prev.style.backgroundImage = 'url("' + u + '")'; } else { prev.style.backgroundImage = ''; prev.textContent = 'Sin imagen (se muestra el fondo de píxeles)'; }
    }
    paint();
    var file = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp' });
    var rm = h('button', { class: 'b dng', type: 'button' }, 'Quitar imagen'), reframe = h('button', { class: 'b', type: 'button' }, 'Reencuadrar la actual');
    var inputs = {};
    inputs.banner_eyebrow = richEditor((cur.banner_eyebrow && cur.banner_eyebrow.value) || '', { maxText: 60, dbMax: 500, placeholder: 'Línea superior', style: 'font-size:11px;text-transform:uppercase;letter-spacing:.08em' });
    inputs.banner_title = richEditor((cur.banner_title && cur.banner_title.value) || '', { maxText: 100, dbMax: 500, placeholder: 'Título del banner', style: 'font-size:26px;font-weight:500;letter-spacing:-.02em;line-height:1.2' });
    inputs.banner_text = richEditor((cur.banner_text && cur.banner_text.value) || '', { maxText: 300, dbMax: 500, tall: true, placeholder: 'Texto del banner', style: 'font-size:14px;font-weight:300;line-height:1.6' });
    var save = h('button', { class: 'b pri', type: 'button' }, 'Guardar textos');
    // Barra de pesos: aplica Ligero / Normal / Negrita al texto seleccionado (guarda marcas [l] [b]).
    async function setHeight(px) {
      var row = cur.banner_height, v = String(px);
      if (row && row.value === v) return;
      var q = row ? sb.from('site_settings').update({ value: v }).eq('key', 'banner_height').eq('updated_at', row.updated_at).select('key,value,updated_at') : sb.from('site_settings').insert({ key: 'banner_height', value: v }).select('key,value,updated_at');
      var u = await q; if (u.error) throw u.error; if (!u.data.length) throw new Error('Otra persona modificó el banner. Recarga la página.'); cur.banner_height = u.data[0];
    }
    async function setImage(newPath) {
      var old = imgPath, row = cur.banner_image;
      var q = row
        ? sb.from('site_settings').update({ value: newPath }).eq('key', 'banner_image').eq('updated_at', row.updated_at).select('key,value,updated_at')
        : sb.from('site_settings').insert({ key: 'banner_image', value: newPath }).select('key,value,updated_at');
      var u = await q;
      if (u.error) throw u.error;
      if (!u.data.length) throw new Error('Otra persona modificó el banner. Recarga la página y vuelve a intentarlo.');
      cur.banner_image = u.data[0]; imgPath = newPath; paint();
      if (old && old !== newPath) await sb.storage.from('media').remove([old]); // no deja archivos huérfanos
    }
    async function fromCurrent() { var u = PX.mediaUrl(CFG, imgPath); if (!u) return; try { return await (await fetch(u)).blob(); } catch (e) { setMsg(out, 'err', 'No se pudo cargar la imagen actual.'); } }
    reframe.onclick = async function () { var b = await fromCurrent(); if (b) processFile(b); };
    file.onchange = function () { var f = file.files[0]; if (f) processFile(f); file.value = ''; };
    async function processFile(f) {
      setMsg(out, '', 'Procesando imagen…');
      try {
        var ed = await imageEditor(f, { refW: 1080, alto: parseInt(cur.banner_height && cur.banner_height.value, 10) || 400, altoMin: 240, altoMax: 560, outW: 1920, title: 'Encuadra el banner' }); if (!ed) { setMsg(out, '', ''); return; }
        var blob = ed.blob;
        var name = crypto.randomUUID() + '.jpg';
        var up = await sb.storage.from('media').upload(name, blob, { contentType: 'image/jpeg', upsert: false });
        if (up.error) throw up.error;
        try { await setImage(name); await setHeight(ed.alto); } catch (e) { await sb.storage.from('media').remove([name]); throw e; }
        setMsg(out, 'ok', 'Imagen actualizada. Ya se ve en la intranet.');
      } catch (e) { setMsg(out, 'err', friendly(e)); }
    }
    rm.onclick = async function () {
      if (!imgPath) return;
      if (!confirm('¿Quitar la imagen del banner? Volverá el fondo de píxeles.')) return;
      try { await setImage(''); setMsg(out, 'ok', 'Imagen quitada.'); } catch (e) { setMsg(out, 'err', friendly(e)); }
    };
    save.onclick = async function () {
      busy(save, true);
      try {
        for (var i = 0; i < BANNER_KEYS.length; i++) {
          var k = BANNER_KEYS[i], v = inputs[k].value.trim(), row = cur[k];
          if (inputs[k].tooLong()) throw new Error('Hay demasiado formato en uno de los textos. Quita algunos cambios de peso o color.');
          if (row && row.value === v) continue;
          var q = row
            ? sb.from('site_settings').update({ value: v }).eq('key', k).eq('updated_at', row.updated_at).select('key,value,updated_at')
            : sb.from('site_settings').insert({ key: k, value: v }).select('key,value,updated_at');
          var u = await q;
          if (u.error) throw u.error;
          if (!u.data.length) throw new Error('Otra persona modificó el banner. Recarga la página y vuelve a intentarlo.');
          cur[k] = u.data[0];
        }
        setMsg(out, 'ok', 'Textos guardados.');
      } catch (e) { setMsg(out, 'err', friendly(e)); }
      busy(save, false);
    };
    root.append(
      h('div', { class: 'box' }, h('h2', null, 'Imagen'), prev, h('p', { class: 'eyebrow', style: 'margin-top:10px' }, 'JPG, PNG o WebP · se ajusta a 1920 px de ancho'), h('div', { class: 'actions' }, file, reframe, rm)),
      h('div', { class: 'box' }, h('h2', null, 'Textos'), weightField('Línea superior (pequeña)', inputs.banner_eyebrow), weightField('Título', inputs.banner_title), weightField('Texto', inputs.banner_text), h('div', { class: 'actions' }, save)),
      out);
  }

  /* ---------------- Menús ---------------- */
  var ZONES = { top: 'Menú superior (junto al logo)', quick: 'Accesos rápidos (barra bajo el banner)' };
  async function modMenus(root) {
    root.append(h('p', { class: 'eyebrow' }, 'Navegación'), h('h1', null, 'Menús'));
    var holder = h('div'), out = h('div'); root.append(holder, out);
    async function load() {
      var m = await sb.from('menu_items').select('*').order('position'), t = await sb.from('tools').select('id,name').order('name');
      if (m.error || t.error) return setMsg(out, 'err', 'No se pudo cargar: ' + friendly(m.error || t.error));
      draw(m.data, t.data);
    }
    function sibs(all, it) { return all.filter(function (x) { return x.zone === it.zone && (x.parent_id || null) === (it.parent_id || null); }).sort(function (a, b) { return a.position - b.position; }); }
    async function swap(all, it, dir) {
      var s = sibs(all, it), i = s.findIndex(function (x) { return x.id === it.id; }), o = s[i + dir]; if (!o) return;
      // Reasigna posiciones 0..n-1 con el intercambio aplicado, para que nunca haya empates.
      s[i] = o; s[i + dir] = it;
      for (var k = 0; k < s.length; k++) { if (s[k].position !== k) { var r = await sb.from('menu_items').update({ position: k }).eq('id', s[k].id); if (r.error) return setMsg(out, 'err', friendly(r.error)); } }
      load();
    }
    function draw(all, tools) {
      holder.textContent = '';
      Object.keys(ZONES).forEach(function (zone) {
        var box = h('div', { class: 'box' }, h('h2', null, ZONES[zone]));
        var roots = all.filter(function (x) { return x.zone === zone && !x.parent_id; }).sort(function (a, b) { return a.position - b.position; });
        function row(it, child) {
          var s = sibs(all, it), i = s.findIndex(function (x) { return x.id === it.id; });
          var up = h('button', { class: 'ib', type: 'button', 'aria-label': 'Subir', disabled: i === 0 }, PX.svgIcon('up', 14)), dn = h('button', { class: 'ib', type: 'button', 'aria-label': 'Bajar', disabled: i === s.length - 1 }, PX.svgIcon('down', 14));
          up.onclick = function () { swap(all, it, -1); }; dn.onclick = function () { swap(all, it, 1); };
          var ed = h('button', { class: 'ib', type: 'button', 'aria-label': 'Editar' }, PX.svgIcon('edit', 14)); ed.onclick = function () { form(all, tools, it, zone, null); };
          var vis = h('button', { class: 'b', type: 'button' }, it.visible ? 'Visible' : 'Oculto');
          vis.onclick = async function () { var r = await sb.from('menu_items').update({ visible: !it.visible }).eq('id', it.id).eq('updated_at', it.updated_at).select('id'); if (r.error) return setMsg(out, 'err', friendly(r.error)); if (!r.data.length) setMsg(out, 'err', 'Cambió mientras lo editabas. Se recargó la lista.'); load(); };
          var del = h('button', { class: 'ib', type: 'button', 'aria-label': 'Eliminar' }, PX.svgIcon('trash', 14));
          del.onclick = async function () {
            var kids = all.filter(function (x) { return x.parent_id === it.id; }).length;
            if (!confirm('¿Eliminar "' + it.label + '"' + (kids ? ' y sus ' + kids + ' submenús' : '') + '?')) return;
            var r = await sb.from('menu_items').delete().eq('id', it.id); if (r.error) return setMsg(out, 'err', friendly(r.error)); load();
          };
          var detail = it.kind === 'tool' ? 'Herramienta: ' + ((tools.filter(function (t) { return t.id === it.tool_id; })[0] || {}).name || '—') : (it.target || '');
          var parts = [h('div', { class: 'grow' }, h('div', null, it.label), h('div', { class: 'sub' }, detail)), h('span', { class: 'tag' }, it.kind), up, dn, ed, vis, del];
          var r = h('div', { class: 'row' + (child ? ' child' : '') }); parts.forEach(function (p) { r.append(p); }); return r;
        }
        if (!roots.length) box.append(h('p', { class: 'eyebrow' }, 'Sin elementos'));
        roots.forEach(function (it) {
          box.append(row(it, false));
          all.filter(function (x) { return x.parent_id === it.id; }).sort(function (a, b) { return a.position - b.position; }).forEach(function (k) { box.append(row(k, true)); });
        });
        var add = h('button', { class: 'b', type: 'button' }, '+ Agregar elemento'); add.onclick = function () { form(all, tools, null, zone, box); };
        box.append(h('div', { class: 'actions' }, add));
        holder.append(box);
      });
    }
    function form(all, tools, it, zone, box) {
      var isNew = !it, d = it || { zone: zone, kind: 'url', label: '', target: '', icon: '', visible: true, parent_id: null };
      var label = h('input', { type: 'text', maxlength: 60, value: d.label });
      var kind = h('select', null, h('option', { value: 'url' }, 'Enlace externo'), h('option', { value: 'anchor' }, 'Sección de esta página'), h('option', { value: 'tool' }, 'Herramienta'));
      kind.value = d.kind;
      var url = h('input', { type: 'url', placeholder: 'https://… o mailto:…', value: d.kind === 'url' ? (d.target || '') : '' });
      var anchor = h('select', null, h('option', { value: '#noticias' }, 'Noticias'), h('option', { value: '#calendario' }, 'Calendario'), h('option', { value: '#herramientas' }, 'Herramientas')); if (d.kind === 'anchor') anchor.value = d.target;
      var tool = h('select'); tools.forEach(function (t) { tool.append(h('option', { value: t.id }, t.name)); }); if (d.tool_id) tool.value = d.tool_id;
      var icon = h('select', null, h('option', { value: '' }, 'Sin ícono')); PX.ICON_KEYS.forEach(function (k) { icon.append(h('option', { value: k }, PX.ICON_LABELS[k] || k)); }); icon.value = d.icon || '';
      var parent = h('select', null, h('option', { value: '' }, 'Ninguno (nivel principal)'));
      if (d.zone === 'top') all.filter(function (x) { return x.zone === 'top' && !x.parent_id && x.id !== d.id; }).forEach(function (x) { parent.append(h('option', { value: x.id }, x.label)); });
      parent.value = d.parent_id || '';
      var hasKids = !isNew && all.some(function (x) { return x.parent_id === d.id; });
      var out2 = h('div'), fUrl = field('Dirección', url), fAnchor = field('Sección', anchor), fTool = field('Herramienta', tool);
      function sync() { fUrl.style.display = kind.value === 'url' ? '' : 'none'; fAnchor.style.display = kind.value === 'anchor' ? '' : 'none'; fTool.style.display = kind.value === 'tool' ? '' : 'none'; }
      kind.onchange = sync; sync();
      var save = h('button', { class: 'b pri', type: 'button' }, 'Guardar'), cancel = h('button', { class: 'b', type: 'button' }, 'Cancelar'); cancel.onclick = load;
      save.onclick = async function () {
        var rec = { label: label.value.trim(), kind: kind.value, icon: icon.value || null, parent_id: parent.value || null };
        if (!rec.label) return setMsg(out2, 'err', 'Escribe el nombre.');
        if (rec.kind === 'url') { var u = PX.safeUrl(url.value.trim()); if (!u) return setMsg(out2, 'err', 'La dirección debe empezar por https:// o mailto:'); rec.target = url.value.trim(); rec.tool_id = null; }
        else if (rec.kind === 'anchor') { rec.target = anchor.value; rec.tool_id = null; }
        else { if (!tool.value) return setMsg(out2, 'err', 'Elige una herramienta.'); rec.tool_id = tool.value; rec.target = null; }
        if (hasKids && rec.parent_id) return setMsg(out2, 'err', 'Este elemento tiene submenús: no puede ser a su vez un submenú.');
        busy(save, true); var r;
        if (isNew) {
          rec.zone = d.zone; rec.position = all.filter(function (x) { return x.zone === d.zone && (x.parent_id || null) === rec.parent_id; }).length;
          r = await sb.from('menu_items').insert(rec).select('id');
        } else {
          if ((d.parent_id || null) !== rec.parent_id) rec.position = all.filter(function (x) { return x.zone === d.zone && (x.parent_id || null) === rec.parent_id; }).length;
          r = await sb.from('menu_items').update(rec).eq('id', d.id).eq('updated_at', d.updated_at).select('id');
          if (!r.error && !r.data.length) { busy(save, false); setMsg(out2, 'err', 'Otra persona modificó este elemento. Se recargará la lista.'); return setTimeout(load, 1200); }
        }
        busy(save, false);
        if (r.error) return setMsg(out2, 'err', friendly(r.error));
        load();
      };
      var wrap = h('div', { class: 'box' }, h('h2', null, isNew ? 'Nuevo elemento — ' + ZONES[d.zone] : 'Editar elemento'), field('Nombre', label), h('div', { class: 'grid2' }, field('Tipo', kind), field('Ícono', icon)), fUrl, fAnchor, fTool);
      if (d.zone === 'top') wrap.append(field('Dentro de (submenú de)', parent));
      wrap.append(h('div', { class: 'actions' }, save, cancel), out2);
      holder.textContent = ''; holder.append(wrap);
    }
    load();
  }


  /* ---------------- Noticias ---------------- */
  async function modNews(root) {
    root.append(h('p', { class: 'eyebrow' }, 'Compañía'), h('h1', null, 'Noticias'));
    var featBox = h('div', { class: 'box' }), listBox = h('div', { class: 'box' }), formBox = h('div'), out = h('div');
    root.append(featBox, formBox, listBox, out);
    var all = [];
    var fmt = function (d) { return new Date(d + 'T00:00:00').toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }); };
    async function load() {
      var r = await sb.from('news').select('*').order('published_on', { ascending: false }).order('updated_at', { ascending: false });
      if (r.error) return setMsg(out, 'err', 'No se pudo cargar: ' + friendly(r.error));
      all = r.data; drawFeatured(); drawList();
    }
    function drawFeatured() {
      featBox.textContent = ''; featBox.append(h('h2', null, 'Destacadas en la intranet'), h('p', { class: 'eyebrow' }, 'La intranet muestra solo estas 2 noticias. Deben estar publicadas.'));
      [1, 2].forEach(function (slot) {
        var cur = all.filter(function (n) { return n.featured_order === slot; })[0];
        var sel = h('select', null, h('option', { value: '' }, '— Sin noticia —'));
        all.filter(function (n) { return n.status === 'published'; }).forEach(function (n) { sel.append(h('option', { value: n.id }, PX.stripRich(n.title))); });
        sel.value = cur ? cur.id : '';
        sel.onchange = async function () {
          var r;
          if (sel.value) r = await sb.rpc('set_featured', { p_id: sel.value, p_slot: slot });
          else if (cur) r = await sb.rpc('unset_featured', { p_id: cur.id });
          if (r && r.error) setMsg(out, 'err', friendly(r.error)); else setMsg(out, 'ok', 'Destacadas actualizadas.');
          // Si la misma noticia estaba en el otro cupo, el servidor la reubica: recargar muestra el estado real.
          load();
        };
        featBox.append(field('Cupo ' + slot, sel));
      });
    }
    function drawList() {
      listBox.textContent = ''; listBox.append(h('h2', null, 'Todas las noticias'));
      var add = h('button', { class: 'b', type: 'button' }, '+ Nueva noticia'); add.onclick = function () { form(null); };
      if (!all.length) listBox.append(h('p', { class: 'eyebrow' }, 'Aún no hay noticias'));
      all.forEach(function (n) {
        var ed = h('button', { class: 'ib', type: 'button', 'aria-label': 'Editar' }, PX.svgIcon('edit', 14)); ed.onclick = function () { form(n); };
        var del = h('button', { class: 'ib', type: 'button', 'aria-label': 'Eliminar' }, PX.svgIcon('trash', 14));
        del.onclick = async function () {
          if (!confirm('¿Eliminar "' + PX.stripRich(n.title) + '"? No se puede deshacer.')) return;
          var r = await sb.from('news').delete().eq('id', n.id); if (r.error) return setMsg(out, 'err', friendly(r.error));
          if (n.image_path) await sb.storage.from('media').remove([n.image_path]);
          load();
        };
        var row = h('div', { class: 'row' }, h('div', { class: 'grow' }, h('div', null, PX.stripRich(n.title)), h('div', { class: 'sub' }, n.category + ' · ' + fmt(n.published_on))));
        if (n.featured_order) row.append(h('span', { class: 'tag' }, 'Destacada ' + n.featured_order));
        row.append(h('span', { class: 'tag' }, n.status === 'published' ? 'Publicada' : 'Borrador'), ed, del);
        listBox.append(row);
      });
      listBox.append(h('div', { class: 'actions' }, add));
    }
    function form(n) {
      var isNew = !n, d = n || { title: '', body: '', category: 'General', image_path: null, status: 'draft', published_on: new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' }) };
      var title = richEditor(d.title, { maxText: 100, dbMax: 140, placeholder: 'Título de la noticia', style: 'font-size:15px;font-weight:500;line-height:1.35' });
      var body = richEditor(d.body, { maxText: 1800, dbMax: 2000, tall: true, multiline: true, placeholder: 'Texto de la noticia', style: 'font-size:13px;line-height:1.5' });
      var cat = h('input', { type: 'text', maxlength: 40, list: 'cats', value: d.category });
      var dl = h('datalist', { id: 'cats' }); ['Anuncios', 'Novedades', 'Eventos', 'General'].forEach(function (c) { dl.append(h('option', { value: c })); });
      var date = h('input', { type: 'date', value: d.published_on });
      var st = h('select', null, h('option', { value: 'draft' }, 'Borrador (no visible)'), h('option', { value: 'published' }, 'Publicada')); st.value = d.status;
      var imgPath = d.image_path || '', uploaded = [];
      var prev = h('div', { class: 'preview', style: 'aspect-ratio:1000/1280;max-width:240px;background-repeat:no-repeat' });
      function paint() { var u = PX.mediaUrl(CFG, imgPath); prev.textContent = ''; prev.style.backgroundImage = u ? 'url("' + u + '")' : ''; if (!u) prev.textContent = 'Sin imagen'; }
      paint();
      var file = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp' }), rm = h('button', { class: 'b dng', type: 'button' }, 'Quitar imagen');
      var out2 = h('div');
      var reframe = h('button', { class: 'b', type: 'button' }, 'Reencuadrar la actual');
      reframe.onclick = async function () { var u = PX.mediaUrl(CFG, imgPath); if (!u) return; try { processFile(await (await fetch(u)).blob()); } catch (e) { setMsg(out2, 'err', 'No se pudo cargar la imagen actual.'); } };
      file.onchange = function () { var f = file.files[0]; if (f) processFile(f); file.value = ''; };
      async function processFile(f) {
        setMsg(out2, '', 'Procesando imagen…');
        try {
          var ed = await imageEditor(f, { refW: 1000, alto: 1280, altoMin: 1280, altoMax: 1280, outW: 1000, fixed: true, title: 'Encuadra la imagen de la noticia (1000 × 1280)' }); if (!ed) { setMsg(out2, '', ''); return; }
          var blob = ed.blob;
          var name = crypto.randomUUID() + '.jpg';
          var up = await sb.storage.from('media').upload(name, blob, { contentType: 'image/jpeg', upsert: false });
          if (up.error) throw up.error;
          uploaded.push(name); imgPath = name; paint(); setMsg(out2, 'ok', 'Imagen lista. Guarda la noticia para aplicarla.');
        } catch (e) { setMsg(out2, 'err', friendly(e)); }
      }
      rm.onclick = function () { imgPath = ''; paint(); };
      var save = h('button', { class: 'b pri', type: 'button' }, 'Guardar'), cancel = h('button', { class: 'b', type: 'button' }, 'Cancelar');
      async function cleanup(keep) { var junk = uploaded.filter(function (x) { return x !== keep; }); if (junk.length) await sb.storage.from('media').remove(junk); }
      cancel.onclick = async function () { await cleanup(null); formBox.textContent = ''; };
      save.onclick = async function () {
        var rec = { title: title.value.trim(), body: body.value.trim(), category: cat.value.trim() || 'General', published_on: date.value, status: st.value, image_path: imgPath || null };
        if (!PX.stripRich(rec.title)) return setMsg(out2, 'err', 'Escribe el título.');
        if (title.tooLong() || body.tooLong()) return setMsg(out2, 'err', 'Hay demasiado formato en el título o el texto. Quita algunos cambios de peso o color.');
        if (!rec.published_on) return setMsg(out2, 'err', 'Elige la fecha.');
        busy(save, true); var r;
        if (isNew) r = await sb.from('news').insert(rec).select('id');
        else {
          r = await sb.from('news').update(rec).eq('id', d.id).eq('updated_at', d.updated_at).select('id');
          if (!r.error && !r.data.length) { busy(save, false); return setMsg(out2, 'err', 'Otra persona modificó esta noticia. Cierra y vuelve a abrirla.'); }
        }
        busy(save, false);
        if (r.error) return setMsg(out2, 'err', friendly(r.error));
        await cleanup(rec.image_path);
        if (d.image_path && d.image_path !== rec.image_path) await sb.storage.from('media').remove([d.image_path]);
        formBox.textContent = ''; setMsg(out, 'ok', 'Noticia guardada.'); load();
      };
      formBox.textContent = '';
      formBox.append(h('div', { class: 'box' }, h('h2', null, isNew ? 'Nueva noticia' : 'Editar noticia'),
        weightField('Título', title), weightField('Texto', body),
        h('div', { class: 'grid2' }, field('Categoría', cat), field('Fecha', date)), dl, field('Estado', st),
        h('label', null, 'Imagen'), prev, h('p', { class: 'eyebrow', style: 'margin-top:8px' }, 'Formato único de las noticias: 1000 × 1280 px (vertical). JPG, PNG o WebP.'), h('div', { class: 'actions' }, file, reframe, rm),
        h('div', { class: 'actions' }, save, cancel), out2));
      formBox.firstChild.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    load();
  }


  /* ---------------- Calendario ---------------- */
  var MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  var TIPOS = { cumple: 'Cumpleaños', reunion: 'Reunión', capacitacion: 'Capacitación', otro: 'Otro' };
  var TIPO_ICON = { cumple: 'cake', reunion: 'meeting', capacitacion: 'training', otro: 'star' };

  var EMOJIS = {
    'Navidad': ['🎄','🎅','🤶','🧑‍🎄','🎁','🦌','🛷','⛄','☃️','❄️','🌨️','🔔','🕯️','🌟','⭐','🧦','🧣','🧤','🍪','🥛','🍬','🍭','🍫','🥧','🍷','🎶','🪩','🕎','🪔','✨','❤️','💚','🏠','🌲','👼','🤍'],
    'Celebración': ['🎂','🎉','🎈','🎁','🥳','🍰','🧁','🍾','🥂','🎊','🪅','🎆','🎇','✨','🎀','💐','🌹','🎶','🎤','💃','🕺'],
    'Trabajo': ['🤝','💼','📊','📈','📉','📅','🗓️','📌','📎','🖥️','💻','⌨️','🖨️','📞','📧','🗂️','📝','✅','⏰','⏳','🏢','🧾','💡','🔧','🛠️','⚙️'],
    'Aprendizaje': ['🎓','📚','📖','🧠','🔬','🧪','🏫','✏️','🖊️','📐','🎯','🏆','🥇','🏅','🎖️','🌟','💬','🗣️'],
    'Personas': ['🙋','👥','🧑‍🤝‍🧑','👨‍💼','👩‍💼','🧑‍💻','👷','🧑‍🏫','👶','🤱','💍','👨‍👩‍👧','🏥','🩺','💉','❤️','🧡','💛','💚','💙','💜'],
    'Comida y pausa': ['☕','🍕','🍔','🌮','🍣','🥗','🍎','🍻','🍷','🍦','🍩','🥐','🎂','🍽️','🥘'],
    'Deporte y ocio': ['⚽','🏀','🏐','🎾','🏃','🚴','🏊','🧘','🏋️','🎮','🎬','🎨','🎭','📷','🎵','🎸','🏖️','🏕️','🎳','♟️'],
    'Viajes y transporte': ['✈️','🚗','🏍️','🛵','🚚','📦','🚌','🚆','🗺️','🧳','🏨','⛽','🚦','🚢','🛥️','🚤','⛴️','⛵','🛶'],
    'Fechas y avisos': ['🎃','🐣','🇨🇴','🧧','🌎','🌳','☀️','🌧️','❄️','🔔','📢','⚠️','🚨','🔒','⭐','🔥','💥','🆕','❗','❓']
  };
  var EMO_DEFAULT = { cumple: '🎂', reunion: '🤝', capacitacion: '🎓', otro: '⭐' };
  async function modCalendar(root) {
    root.append(h('p', { class: 'eyebrow' }, 'Agenda'), h('h1', null, 'Calendario'));
    var formBox = h('div'), evBox = h('div', { class: 'box' }), bdBox = h('div', { class: 'box' }), out = h('div'), all = [], q = '';
    root.append(formBox, evBox, bdBox, out);
    async function load() {
      var r = await sb.from('events').select('*');
      if (r.error) return setMsg(out, 'err', 'No se pudo cargar: ' + friendly(r.error));
      all = r.data; draw();
    }
    function actions(e) {
      var vis = h('button', { class: 'b', type: 'button' }, e.visible ? 'Visible' : 'Oculto');
      vis.onclick = async function () { var r = await sb.from('events').update({ visible: !e.visible }).eq('id', e.id).eq('updated_at', e.updated_at).select('id'); if (r.error) setMsg(out, 'err', friendly(r.error)); else if (!r.data.length) setMsg(out, 'err', 'Cambió mientras lo editabas. Se recargó la lista.'); load(); };
      var ed = h('button', { class: 'ib', type: 'button', 'aria-label': 'Editar' }, PX.svgIcon('edit', 14)); ed.onclick = function () { form(e); };
      var del = h('button', { class: 'ib', type: 'button', 'aria-label': 'Eliminar' }, PX.svgIcon('trash', 14));
      del.onclick = async function () { if (!confirm('¿Eliminar "' + (e.type === 'cumple' ? e.person_name : e.title) + '"?')) return; var r = await sb.from('events').delete().eq('id', e.id); if (r.error) return setMsg(out, 'err', friendly(r.error)); load(); };
      return [vis, ed, del];
    }
    function draw() {
      var evs = all.filter(function (e) { return e.type !== 'cumple'; }).sort(function (a, b) { return b.event_date < a.event_date ? -1 : 1; });
      var bds = all.filter(function (e) { return e.type === 'cumple' && (!q || e.person_name.toLowerCase().indexOf(q) > -1); })
        .sort(function (a, b) { return (a.event_month - b.event_month) || (a.event_day - b.event_day); });
      evBox.textContent = ''; evBox.append(h('h2', null, 'Eventos (' + evs.length + ')'));
      if (!evs.length) evBox.append(h('p', { class: 'eyebrow' }, 'Sin eventos'));
      evs.forEach(function (e) {
        var row = h('div', { class: 'row' }, h('span', { style: 'font-size:20px;width:24px;text-align:center' }, e.emoji || EMO_DEFAULT[e.type]), h('div', { class: 'grow' }, h('div', null, e.title), h('div', { class: 'sub' }, new Date(e.event_date + 'T00:00:00').toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' }) + (e.event_time ? ' · ' + e.event_time.slice(0, 5) : ''))), h('span', { class: 'tag' }, TIPOS[e.type]));
        actions(e).forEach(function (x) { row.append(x); }); evBox.append(row);
      });
      var add = h('button', { class: 'b', type: 'button' }, '+ Nuevo evento'); add.onclick = function () { form(null, 'reunion'); };
      evBox.append(h('div', { class: 'actions' }, add));
      bdBox.textContent = ''; bdBox.append(h('h2', null, 'Cumpleaños (' + all.filter(function (e) { return e.type === 'cumple'; }).length + ')'),
        h('p', { class: 'eyebrow' }, 'Se muestran cada año con la torta; solo se guarda día y mes. "Oculto" = la persona pidió no aparecer.'));
      var s = h('input', { type: 'text', placeholder: 'Buscar por nombre…', value: q }); s.oninput = function () { q = s.value.trim().toLowerCase(); draw(); s2(); };
      function s2() { var n = bdBox.querySelector('input'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }
      bdBox.append(s);
      bds.forEach(function (e) {
        var row = h('div', { class: 'row' }, h('span', { style: 'font-size:20px;width:24px;text-align:center' }, e.emoji || EMO_DEFAULT.cumple), h('div', { class: 'grow' }, h('div', null, e.person_name), h('div', { class: 'sub' }, e.event_day + ' de ' + MESES[e.event_month - 1])));
        actions(e).forEach(function (x) { row.append(x); }); bdBox.append(row);
      });
      var addb = h('button', { class: 'b', type: 'button' }, '+ Nuevo cumpleaños'); addb.onclick = function () { form(null, 'cumple'); };
      bdBox.append(h('div', { class: 'actions' }, addb));
    }
    function form(e, startType) {
      var isNew = !e, d = e || { type: startType, title: '', person_name: '', event_month: 1, event_day: 1, event_date: new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' }), event_time: null, description: '', visible: true };
      var type = h('select'); Object.keys(TIPOS).forEach(function (k) { type.append(h('option', { value: k }, TIPOS[k])); }); type.value = d.type;
      var name = h('input', { type: 'text', maxlength: 100, value: d.person_name || '' });
      var month = h('select'); MESES.forEach(function (m, i) { month.append(h('option', { value: i + 1 }, m)); }); month.value = d.event_month || 1;
      var day = h('input', { type: 'number', min: 1, max: 31, value: d.event_day || 1 });
      var title = h('input', { type: 'text', maxlength: 120, value: d.type === 'cumple' ? '' : d.title });
      var date = h('input', { type: 'date', value: d.event_date || '' });
      var time = h('input', { type: 'time', value: d.event_time ? d.event_time.slice(0, 5) : '' });
      var desc = h('textarea', { maxlength: 500 }); desc.value = d.description || '';
      var vis = h('select', null, h('option', { value: '1' }, 'Visible en la intranet'), h('option', { value: '0' }, 'Oculto')); vis.value = d.visible ? '1' : '0';
      var fb = h('div', null, field('Persona', name), h('div', { class: 'grid2' }, field('Mes', month), field('Día', day))), fe = h('div', null, field('Título', title), h('div', { class: 'grid2' }, field('Fecha', date), field('Hora (opcional)', time)));
      function sync() { var c = type.value === 'cumple'; fb.style.display = c ? '' : 'none'; fe.style.display = c ? 'none' : ''; }
      type.onchange = sync; sync();
      // Emoji del evento: reemplaza el número del día en el calendario de la intranet.
      var emoji = d.emoji || '', cur = h('button', { class: 'b', type: 'button', style: 'font-size:22px;min-width:54px' }), grid = h('div', { style: 'display:none;margin-top:8px;border:1px solid var(--border);border-radius:8px;padding:10px;max-height:240px;overflow:auto' });
      var custom = h('input', { type: 'text', maxlength: 8, placeholder: 'Pega otro emoji…', style: 'max-width:160px' });
      function showEmo() { cur.textContent = emoji || EMO_DEFAULT[type.value] || '⭐'; cur.title = emoji ? 'Emoji elegido' : 'Emoji por defecto del tipo'; }
      function pick(v) { emoji = v; showEmo(); grid.style.display = 'none'; }
      Object.keys(EMOJIS).forEach(function (cat) {
        var row = h('div', { style: 'display:flex;flex-wrap:wrap;gap:2px;margin-bottom:8px' }); grid.append(h('p', { class: 'eyebrow' }, cat), row);
        EMOJIS[cat].forEach(function (em) { var b = h('button', { type: 'button', 'aria-label': em, style: 'font-size:22px;width:38px;height:38px;border:0;background:none;border-radius:8px;cursor:pointer' }, em); b.onmouseenter = function () { b.style.background = 'var(--hover)'; }; b.onmouseleave = function () { b.style.background = 'none'; }; b.onclick = function () { pick(em); }; row.append(b); });
      });
      var useDef = h('button', { class: 'b', type: 'button' }, 'Usar el del tipo'); useDef.onclick = function () { pick(''); };
      custom.onchange = function () { var v = custom.value.trim(); if (v) { pick(Array.from(v).slice(0, 4).join('')); custom.value = ''; } };
      grid.append(h('div', { class: 'actions' }, custom, useDef));
      cur.onclick = function () { grid.style.display = grid.style.display === 'none' ? 'block' : 'none'; };
      type.addEventListener('change', showEmo); showEmo();
      var emoField = h('div', null, h('label', null, 'Emoji (reemplaza el número del día)'), cur, grid);
      var out2 = h('div'), save = h('button', { class: 'b pri', type: 'button' }, 'Guardar'), cancel = h('button', { class: 'b', type: 'button' }, 'Cancelar'); cancel.onclick = function () { formBox.textContent = ''; };
      save.onclick = async function () {
        var rec = { type: type.value, description: desc.value.trim(), visible: vis.value === '1', emoji: emoji || null };
        if (rec.type === 'cumple') {
          var n = name.value.trim(), dd = parseInt(day.value, 10), mm = parseInt(month.value, 10);
          if (!n) return setMsg(out2, 'err', 'Escribe el nombre de la persona.');
          var max = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mm - 1];
          if (!(dd >= 1 && dd <= max)) return setMsg(out2, 'err', MESES[mm - 1] + ' tiene máximo ' + max + ' días.');
          Object.assign(rec, { person_name: n, event_month: mm, event_day: dd, title: ('Cumpleaños de ' + n).slice(0, 120), event_date: null, event_time: null });
        } else {
          if (!title.value.trim()) return setMsg(out2, 'err', 'Escribe el título.');
          if (!date.value) return setMsg(out2, 'err', 'Elige la fecha.');
          Object.assign(rec, { title: title.value.trim(), event_date: date.value, event_time: time.value || null, person_name: null, event_month: null, event_day: null });
        }
        busy(save, true); var r;
        if (isNew) r = await sb.from('events').insert(rec).select('id');
        else { r = await sb.from('events').update(rec).eq('id', d.id).eq('updated_at', d.updated_at).select('id'); if (!r.error && !r.data.length) { busy(save, false); return setMsg(out2, 'err', 'Otra persona modificó este evento. Cierra y vuelve a abrirlo.'); } }
        busy(save, false);
        if (r.error) return setMsg(out2, 'err', friendly(r.error));
        formBox.textContent = ''; setMsg(out, 'ok', 'Guardado.'); load();
      };
      formBox.textContent = '';
      formBox.append(h('div', { class: 'box' }, h('h2', null, isNew ? 'Nuevo' : 'Editar'), field('Tipo', type), fb, fe, emoField, field('Descripción (opcional)', desc), field('Estado', vis), h('div', { class: 'actions' }, save, cancel), out2));
      formBox.firstChild.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    load();
  }


  /* ---------------- Herramientas ---------------- */
  async function modTools(root) {
    root.append(h('p', { class: 'eyebrow' }, 'Accesos'), h('h1', null, 'Herramientas'));
    var formBox = h('div'), catBox = h('div', { class: 'box' }), toolBox = h('div'), out = h('div'), cats = [], tools = [], menus = [];
    root.append(formBox, catBox, toolBox, out);
    async function load() {
      var a = await sb.from('tool_categories').select('*').order('position'), b = await sb.from('tools').select('*').order('position'), c = await sb.from('menu_items').select('id,tool_id');
      if (a.error || b.error || c.error) return setMsg(out, 'err', 'No se pudo cargar: ' + friendly(a.error || b.error || c.error));
      cats = a.data; tools = b.data; menus = c.data; draw();
    }
    async function reorder(table, list, item, dir) {
      var i = list.findIndex(function (x) { return x.id === item.id; }), o = list[i + dir]; if (!o) return;
      list = list.slice(); list[i] = o; list[i + dir] = item;
      for (var k = 0; k < list.length; k++) if (list[k].position !== k) { var r = await sb.from(table).update({ position: k }).eq('id', list[k].id); if (r.error) return setMsg(out, 'err', friendly(r.error)); }
      load();
    }
    function visBtn(table, it) {
      var b = h('button', { class: 'b', type: 'button' }, it.visible ? 'Visible' : 'Oculta' + (table === 'tools' ? '' : ''));
      b.onclick = async function () { var r = await sb.from(table).update({ visible: !it.visible }).eq('id', it.id).eq('updated_at', it.updated_at).select('id'); if (r.error) setMsg(out, 'err', friendly(r.error)); else if (!r.data.length) setMsg(out, 'err', 'Cambió mientras lo editabas. Se recargó la lista.'); load(); };
      return b;
    }
    function ib(label, icon, fn, dis) { var b = h('button', { class: 'ib', type: 'button', 'aria-label': label, disabled: dis }, PX.svgIcon(icon, 14)); b.onclick = fn; return b; }
    function draw() {
      catBox.textContent = ''; catBox.append(h('h2', null, 'Categorías (pestañas)'));
      cats.forEach(function (c, i) {
        var n = tools.filter(function (t) { return t.category_id === c.id; }).length;
        var row = h('div', { class: 'row' }, h('div', { class: 'grow' }, h('div', null, c.label), h('div', { class: 'sub' }, n + ' herramientas')),
          ib('Subir', 'up', function () { reorder('tool_categories', cats, c, -1); }, i === 0), ib('Bajar', 'down', function () { reorder('tool_categories', cats, c, 1); }, i === cats.length - 1),
          ib('Renombrar', 'edit', function () { catForm(c); }), visBtn('tool_categories', c),
          ib('Eliminar', 'trash', async function () {
            if (n) return setMsg(out, 'err', 'La categoría "' + c.label + '" tiene ' + n + ' herramientas. Muévelas o elimínalas primero.');
            if (!confirm('¿Eliminar la categoría "' + c.label + '"?')) return;
            var r = await sb.from('tool_categories').delete().eq('id', c.id); if (r.error) return setMsg(out, 'err', friendly(r.error)); load();
          }));
        catBox.append(row);
      });
      var add = h('button', { class: 'b', type: 'button' }, '+ Nueva categoría'); add.onclick = function () { catForm(null); };
      catBox.append(h('div', { class: 'actions' }, add));

      toolBox.textContent = '';
      cats.forEach(function (c) {
        var box = h('div', { class: 'box' }, h('h2', null, c.label)), list = tools.filter(function (t) { return t.category_id === c.id; }).sort(function (a, b) { return a.position - b.position; });
        if (!list.length) box.append(h('p', { class: 'eyebrow' }, 'Sin herramientas'));
        list.forEach(function (t, i) {
          var uses = menus.filter(function (m) { return m.tool_id === t.id; }).length;
          box.append(h('div', { class: 'row' }, h('span', { class: 'ico', style: 'width:32px;height:32px;display:grid;place-items:center;color:var(--terracota)' }, PX.svgIcon(t.icon, 18)),
            h('div', { class: 'grow' }, h('div', null, t.name), h('div', { class: 'sub' }, t.coming_soon ? 'Próximamente (sin enlace)' : t.url)),
            ib('Subir', 'up', function () { reorder('tools', list, t, -1); }, i === 0), ib('Bajar', 'down', function () { reorder('tools', list, t, 1); }, i === list.length - 1),
            ib('Editar', 'edit', function () { toolForm(t); }), visBtn('tools', t),
            ib('Eliminar', 'trash', async function () {
              if (!confirm('¿Eliminar "' + t.name + '"?' + (uses ? ' También desaparecerá de ' + uses + ' acceso(s) rápido(s) o menú(s) que la usan.' : ''))) return;
              var r = await sb.from('tools').delete().eq('id', t.id); if (r.error) return setMsg(out, 'err', friendly(r.error)); load();
            })));
        });
        var addt = h('button', { class: 'b', type: 'button' }, '+ Agregar herramienta'); addt.onclick = function () { toolForm(null, c.id); };
        box.append(h('div', { class: 'actions' }, addt)); toolBox.append(box);
      });
    }
    function catForm(c) {
      var name = h('input', { type: 'text', maxlength: 60, value: c ? c.label : '' }), out2 = h('div');
      var save = h('button', { class: 'b pri', type: 'button' }, 'Guardar'), cancel = h('button', { class: 'b', type: 'button' }, 'Cancelar'); cancel.onclick = function () { formBox.textContent = ''; };
      save.onclick = async function () {
        var v = name.value.trim(); if (!v) return setMsg(out2, 'err', 'Escribe el nombre.');
        var r = c ? await sb.from('tool_categories').update({ label: v }).eq('id', c.id).eq('updated_at', c.updated_at).select('id') : await sb.from('tool_categories').insert({ label: v, position: cats.length }).select('id');
        if (r.error) return setMsg(out2, 'err', friendly(r.error));
        if (c && !r.data.length) return setMsg(out2, 'err', 'Otra persona modificó esta categoría. Cierra y vuelve a abrirla.');
        formBox.textContent = ''; load();
      };
      formBox.textContent = ''; formBox.append(h('div', { class: 'box' }, h('h2', null, c ? 'Renombrar categoría' : 'Nueva categoría'), field('Nombre', name), h('div', { class: 'actions' }, save, cancel), out2));
      formBox.firstChild.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    function toolForm(t, catId) {
      var d = t || { name: '', icon: 'link', url: '', coming_soon: false, category_id: catId || (cats[0] && cats[0].id) };
      var name = h('input', { type: 'text', maxlength: 80, value: d.name }), url = h('input', { type: 'url', placeholder: 'https://…', value: d.url || '' });
      var soon = h('input', { type: 'checkbox' }); soon.checked = !!d.coming_soon;
      var soonRow = h('label', { style: 'display:flex;gap:8px;align-items:center;margin:4px 0 12px;cursor:pointer' }, soon, h('span', null, 'Próximamente (aún sin enlace; se muestra con otro color y no se puede abrir)'));
      function syncSoon() { url.disabled = soon.checked; url.placeholder = soon.checked ? 'No necesita enlace' : 'https://…'; } soon.onchange = syncSoon; syncSoon();
      var icon = h('select'); PX.ICON_KEYS.forEach(function (k) { icon.append(h('option', { value: k }, PX.ICON_LABELS[k] || k)); }); icon.value = d.icon;
      var pv = h('span', { class: 'ico', style: 'width:40px;height:40px;display:grid;place-items:center;color:var(--terracota);border:1px solid var(--border);border-radius:8px' });
      function paint() { pv.textContent = ''; pv.append(PX.svgIcon(icon.value, 22)); } icon.onchange = paint; paint();
      var cat = h('select'); cats.forEach(function (c) { cat.append(h('option', { value: c.id }, c.label)); }); cat.value = d.category_id;
      var out2 = h('div'), save = h('button', { class: 'b pri', type: 'button' }, 'Guardar'), cancel = h('button', { class: 'b', type: 'button' }, 'Cancelar'); cancel.onclick = function () { formBox.textContent = ''; };
      save.onclick = async function () {
        var rec = { name: name.value.trim(), icon: icon.value, url: soon.checked ? null : url.value.trim(), coming_soon: soon.checked, category_id: cat.value };
        if (!rec.name) return setMsg(out2, 'err', 'Escribe el nombre.');
        if (!rec.coming_soon && (!/^https:\/\/\S+$/.test(rec.url) || !PX.safeUrl(rec.url))) return setMsg(out2, 'err', 'La dirección debe empezar por https://');
        busy(save, true); var r;
        if (!t) { rec.position = tools.filter(function (x) { return x.category_id === rec.category_id; }).length; r = await sb.from('tools').insert(rec).select('id'); }
        else {
          if (t.category_id !== rec.category_id) rec.position = tools.filter(function (x) { return x.category_id === rec.category_id; }).length;
          r = await sb.from('tools').update(rec).eq('id', t.id).eq('updated_at', t.updated_at).select('id');
          if (!r.error && !r.data.length) { busy(save, false); return setMsg(out2, 'err', 'Otra persona modificó esta herramienta. Cierra y vuelve a abrirla.'); }
        }
        busy(save, false); if (r.error) return setMsg(out2, 'err', friendly(r.error));
        formBox.textContent = ''; setMsg(out, 'ok', 'Guardado.'); load();
      };
      formBox.textContent = '';
      formBox.append(h('div', { class: 'box' }, h('h2', null, t ? 'Editar herramienta' : 'Nueva herramienta'), field('Nombre', name), soonRow, field('Enlace', url),
        h('div', { class: 'grid2' }, field('Categoría', cat), h('div', null, h('label', null, 'Ícono'), h('div', { class: 'actions', style: 'margin-top:0' }, icon, pv))),
        h('div', { class: 'actions' }, save, cancel), out2));
      formBox.firstChild.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    load();
  }

  /* ---------------- Accesos: quién puede ver la intranet ---------------- */
  // ---------- Manuales (copia de Notion) ----------
  function notionId(v) {
    var m = String(v).trim().split(/[?#]/)[0].replace(/-/g, '').match(/[0-9a-f]{32}$/i);
    return m ? m[0].toLowerCase() : '';
  }
  async function modManuals(root) {
    root.append(h('p', { class: 'eyebrow' }, 'Procesos'), h('h1', null, 'Manuales'),
      h('p', { class: 'sub' }, 'El contenido se escribe en Notion y se copia solo cada hora. Aquí eliges qué páginas se copian, sincronizas al instante y pones los videos.'));
    var out = h('div'), groupBox = h('div', { class: 'box' }), listBox = h('div'), info = h('p', { class: 'eyebrow' });
    var sync = h('button', { class: 'b pri', type: 'button' }, 'Sincronizar ahora');
    root.append(out, h('div', { class: 'box' }, h('h2', null, 'Sincronización'), info, h('div', { class: 'actions' }, sync)), groupBox, listBox);

    sync.onclick = async function () {
      busy(sync, true); setMsg(out, '', 'Leyendo Notion… puede tardar un par de minutos.');
      var r = await sb.functions.invoke('sync_notion', { body: {} });
      busy(sync, false);
      if (r.error) {
        var detail = ''; try { detail = (await r.error.context.json()).error; } catch (e) {}
        return setMsg(out, 'err', 'No se pudo sincronizar. ' + (detail || friendly(r.error)));
      }
      var d = r.data;
      if (!d.ok) setMsg(out, 'err', 'Hubo errores: ' + d.errors.join(' · '));
      else if (!d.complete) setMsg(out, '', 'Se copiaron ' + d.updated + ' manuales y faltan más. Pulsa "Sincronizar ahora" otra vez.');
      else setMsg(out, 'ok', 'Listo. Manuales actualizados: ' + d.updated + '.');
      load();
    };

    function btn(text, cls, fn) { var b = h('button', { class: 'b ' + (cls || ''), type: 'button' }, text); b.onclick = fn; return b; }
    async function save(q) { var r = await q; if (r.error) return setMsg(out, 'err', friendly(r.error)); setMsg(out, 'ok', 'Guardado.'); load(); }

    async function load() {
      var g = await sb.from('manual_groups').select('*').order('position');
      var m = await sb.from('manuals').select('id,group_id,parent_id,section,is_section,title,position,edited_at,visible,removed,video_url,video_at').order('position');
      var last = await sb.from('manual_sync').select('started_at,ok,complete').order('id', { ascending: false }).limit(1);
      var bad = g.error || m.error || last.error;
      if (bad) return setMsg(out, 'err', 'No se pudo cargar: ' + friendly(bad));
      var l = last.data[0];
      info.textContent = l ? 'Última: ' + new Date(l.started_at).toLocaleString('es-CO') + (l.ok === false ? ' · con errores' : l.complete === false ? ' · incompleta' : '') : 'Todavía no se ha sincronizado.';

      groupBox.textContent = '';
      var name = h('input', { type: 'text', maxlength: 60, placeholder: 'Nombre del grupo' }), link = h('input', { type: 'url', placeholder: 'Enlace de la página en Notion' });
      var add = btn('Agregar grupo', 'pri', function () {
        var id = notionId(link.value);
        if (!name.value.trim()) return setMsg(out, 'err', 'Escribe el nombre del grupo.');
        if (!id) return setMsg(out, 'err', 'Pega el enlace de la página (Notion: ••• → Copiar enlace).');
        save(sb.from('manual_groups').insert({ name: name.value.trim(), notion_page_id: id, position: g.data.length }));
      });
      groupBox.append(h('h2', null, 'Grupos'));
      g.data.forEach(function (x) {
        groupBox.append(h('div', { class: 'row' }, h('div', { class: 'grow' }, h('div', null, x.name)),
          btn(x.visible ? 'Visible' : 'Oculto', '', function () { save(sb.from('manual_groups').update({ visible: !x.visible }).eq('id', x.id)); }),
          btn('Quitar', 'dng', function () {
            if (confirm('¿Quitar el grupo "' + x.name + '"? Se borran de la intranet sus manuales y los enlaces de video. Notion no se toca.')) save(sb.from('manual_groups').delete().eq('id', x.id));
          })));
      });
      groupBox.append(field('Nombre', name), field('Enlace de Notion', link), h('div', { class: 'actions' }, add));

      listBox.textContent = '';
      g.data.forEach(function (x) {
        var list = m.data.filter(function (y) { return y.group_id === x.id && !y.is_section && !y.removed && !y.parent_id; });
        var box = h('div', { class: 'box' }, h('h2', null, x.name + ' · ' + list.length));
        if (!list.length) box.append(h('p', { class: 'eyebrow' }, 'Sin manuales. Sincroniza para traerlos.'));
        list.forEach(function (y) {
          var video = h('input', { type: 'url', placeholder: 'Enlace del video en Drive', value: y.video_url || '', 'aria-label': 'Video de ' + y.title });
          var stale = y.video_at && y.edited_at && Date.parse(y.edited_at) > Date.parse(y.video_at);
          box.append(h('div', { class: 'row', style: 'flex-wrap:wrap' },
            h('div', { class: 'grow' }, h('div', null, y.title), h('div', { class: 'sub' }, [y.section, m.data.filter(function (z) { return z.parent_id === y.id && !z.removed; }).length ? m.data.filter(function (z) { return z.parent_id === y.id && !z.removed; }).length + ' subpáginas' : '', stale ? 'Video por actualizar' : y.video_url ? 'Con video' : 'Sin video'].filter(Boolean).join(' · '))),
            btn(y.visible ? 'Visible' : 'Oculto', '', function () { save(sb.from('manuals').update({ visible: !y.visible }).eq('id', y.id)); }),
            h('div', { style: 'display:flex;gap:8px;flex-basis:100%' }, video, btn('Guardar video', '', function () {
              var v = video.value.trim();
              if (v && !/^https:\/\/drive\.google\.com\/file\/d\/[A-Za-z0-9_-]+/.test(v)) return setMsg(out, 'err', 'Pega el enlace de un archivo de Drive (https://drive.google.com/file/d/…).');
              save(sb.from('manuals').update({ video_url: v || null }).eq('id', y.id));
            }))));
        });
        listBox.append(box);
      });
    }
    load();
  }

  async function modAccess(root, me) {
    root.append(h('p', { class: 'eyebrow' }, 'Acceso'), h('h1', null, 'Quién puede ver la intranet'),
      h('p', { class: 'sub' }, 'Entra con Google quien tenga un correo de estos dominios o esté en la lista de correos. Los administradores siempre pueden entrar.'));
    var out = h('div');
    function block(title, table, col, ph, hint, normalize, valid) {
      var box = h('div', { class: 'box' }), inp = h('input', { type: 'text', placeholder: ph }), add = h('button', { class: 'b pri', type: 'button' }, 'Agregar');
      var list = h('div');
      add.onclick = async function () {
        var v = normalize(inp.value); if (!v) return;
        if (!valid(v)) return setMsg(out, 'err', 'Eso no parece válido: ' + hint);
        busy(add, true);
        var o = {}; o[col] = v; o.added_by = me.id;
        var r = await sb.from(table).insert(o); busy(add, false);
        if (r.error) return setMsg(out, 'err', /duplicate|23505/.test(r.error.message + r.error.code) ? 'Ya estaba en la lista.' : /check|23514/.test(r.error.message + r.error.code) ? 'Ese valor no se puede autorizar (por ejemplo gmail.com completo).' : friendly(r.error));
        inp.value = ''; setMsg(out, 'ok', 'Agregado: ' + v); load();
      };
      box.append(h('h2', null, title), h('p', { class: 'sub' }, hint), h('div', { class: 'row' }, h('div', { class: 'grow' }, inp), add), list);
      async function load() {
        var r = await sb.from(table).select(col + ',created_at').order(col); list.textContent = '';
        if (r.error) return list.append(msg('err', friendly(r.error)));
        if (!r.data.length) list.append(h('p', { class: 'sub' }, 'Todavía no hay ninguno.'));
        r.data.forEach(function (x) {
          var del = h('button', { class: 'b dng', type: 'button' }, 'Quitar');
          del.onclick = async function () {
            if (!confirm('¿Quitar ' + x[col] + '? Quien entre solo por esto dejará de ver la intranet.')) return;
            var d = await sb.from(table).delete().eq(col, x[col]); if (d.error) return setMsg(out, 'err', friendly(d.error)); setMsg(out, 'ok', 'Quitado: ' + x[col]); load();
          };
          list.append(h('div', { class: 'row' }, h('div', { class: 'grow' }, x[col]), del));
        });
      }
      load(); return box;
    }
    root.append(
      block('Dominios de la empresa', 'access_domains', 'domain', 'ejemplo.com', 'Todos los correos de ese dominio (por ejemplo pixel-g.com). No se admiten Gmail, Hotmail ni similares.',
        function (v) { return v.trim().toLowerCase().replace(/^@/, ''); }, function (v) { return /^[a-z0-9]([a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/.test(v); }),
      block('Correos individuales', 'access_emails', 'email', 'persona@gmail.com', 'Para personas con correo externo (por ejemplo un Gmail) que sí deben entrar.',
        function (v) { return v.trim().toLowerCase(); }, function (v) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) && v.length <= 254; }),
      out);
  }

  /* ---------------- Ayuda: novedades y manual ---------------- */
  function modAyuda(root) {
    var N = (window.PX_AYUDA && PX_AYUDA.novedades) || [], M = (window.PX_AYUDA && PX_AYUDA.manual) || [], seen = ayudaSeen();
    root.append(h('p', { class: 'eyebrow' }, 'Soporte'), h('h1', null, 'Ayuda'));
    var box1 = h('div', { class: 'box' }, h('h2', null, 'Novedades de la plataforma'));
    N.forEach(function (n) {
      var d = n.fecha.split('-'), fecha = d[2] + '/' + d[1] + '/' + d[0];
      var head = h('div', { class: 'nv-h' }, h('strong', null, n.titulo), n.id > seen ? h('span', { class: 'nv-new' }, 'Nuevo') : null, h('span', { class: 'sub' }, fecha));
      var ul = h('ul', { class: 'nv-l' }); n.items.forEach(function (t) { ul.append(h('li', null, t)); });
      box1.append(h('div', { class: 'nv' }, head, ul));
    });
    var box2 = h('div', { class: 'box' }, h('h2', null, 'Manual de uso'));
    M.forEach(function (s, i) {
      var det = h('details', { class: 'man' }); if (i === 0) det.open = true;
      det.append(h('summary', null, s.t)); s.p.forEach(function (t) { det.append(h('p', null, t)); });
      box2.append(det);
    });
    root.append(box1, box2);
    if (N.length) { try { localStorage.setItem(ayudaKey(), N[0].id); } catch (e) {} }
    refreshBadge();
  }

  /* ---------------- Administradores ---------------- */
  async function modAdmins(root, me) {
    root.append(h('p', { class: 'eyebrow' }, 'Acceso'), h('h1', null, 'Administradores'));
    var list = h('div', { class: 'box' }), out = h('div');
    var email = h('input', { type: 'email', placeholder: 'correo@pixel-g.com' }), inv = h('button', { class: 'b pri', type: 'button' }, 'Agregar');
    inv.onclick = async function () {
      var v = email.value.trim(); if (!v) return;
      busy(inv, true);
      var r = await sb.functions.invoke('invite_admin', { body: { email: v } });
      busy(inv, false);
      if (r.error) { var m = 'No se pudo agregar a esa persona.'; try { var j = await r.error.context.json(); if (j && j.error) m = j.error; } catch (e) {} return setMsg(out, 'err', m); }
      email.value = ''; setMsg(out, 'ok', 'Listo. ' + v + ' ya puede entrar con Google desde esta misma página (' + location.origin + location.pathname + ').'); load();
    };
    root.append(h('div', { class: 'box' }, h('h2', null, 'Agregar administrador'), h('p', { class: 'sub' }, 'Escribe su correo de Google o de la empresa. No recibe ningún mensaje: solo entra con "Continuar con Google".'), field('Correo', email), h('div', { class: 'actions' }, inv)), list, out);
    async function load() {
      var r = await sb.from('admins').select('user_id,email,created_at').order('created_at');
      list.textContent = ''; list.append(h('h2', null, 'Administradores actuales'));
      if (r.error) return list.append(msg('err', friendly(r.error)));
      r.data.forEach(function (a) {
        var row = h('div', { class: 'row' }, h('div', { class: 'grow' }, h('div', null, a.email), h('div', { class: 'sub' }, new Date(a.created_at).toLocaleDateString('es-CO'))));
        if (a.user_id === me.id) row.append(h('span', { class: 'tag' }, 'Tú'));
        else {
          var del = h('button', { class: 'b dng', type: 'button' }, 'Quitar acceso');
          del.onclick = async function () {
            if (!confirm('¿Quitar el acceso de ' + a.email + '? Ya no podrá entrar al backoffice.')) return;
            var d = await sb.rpc('remove_admin', { p_user: a.user_id }); if (d.error) return setMsg(out, 'err', friendly(d.error)); load();
          };
          row.append(del);
        }
        list.append(row);
      });
    }
    load();
  }

  sb.auth.onAuthStateChange(function (ev) { if (ev === 'SIGNED_OUT') { clearTimeout(idleTimer); idleTimer = null; } });
  start();
})();
