/* Manuales de Procesos. Todo se dibuja con createElement/textContent: nunca innerHTML con datos de la BD. */
(function () {
  // PX.h no acepta listas de hijos: aquí se aplanan.
  var h = function (tag, attrs) { return PX.h.apply(null, [tag, attrs].concat([].slice.call(arguments, 2).flat(Infinity))); };
  var sb, data = null, filter = 'todos', query = '', turn = 0;
  var norm = function (s) { return String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); };
  var fecha = function (d) { return new Date(d).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }); };
  var root = function () { return document.getElementById('man-root'); };
  var https = function (u) { return /^https:\/\//.test(u || '') ? u : null; };

  function menu() {
    var li = h('li'), btn = h('button', { class: 'l', type: 'button', 'aria-haspopup': 'true' }, 'Manuales'), chev = PX.svgIcon('chevron', 14);
    chev.setAttribute('class', 'chev'); btn.appendChild(chev);
    btn.onclick = function (e) { e.stopPropagation(); li.classList.toggle('open'); };
    li.append(btn, h('ul', { class: 'sub' }, h('li', null, h('a', { class: 'l', href: '#manuales' }, 'Manuales de Procesos'))));
    return li;
  }

  async function load() {
    var r = await Promise.all([
      sb.from('manual_groups').select('id,name,position').eq('visible', true).order('position'),
      sb.from('manuals').select('id,group_id,parent_id,section,title,position,edited_at,video_url,video_at,video_version')
        .eq('visible', true).eq('removed', false).eq('is_section', false).order('position')
    ]);
    if (r[0].error || r[1].error) throw r[0].error || r[1].error;
    data = { groups: r[0].data, items: r[1].data };
  }

  function videoInfo(m) {
    if (!https(m.video_url)) return { text: 'Video en preparación', btn: h('span', { class: 'm-btn off' }, 'Video pronto') };
    // cuenta también las ediciones de sus subpáginas
    var stale = m.video_at && [m].concat(kidsOf(m.id)).some(function (x) { return x.edited_at && Date.parse(x.edited_at) > Date.parse(m.video_at); });
    return { text: stale ? 'Video por actualizar' : 'Video al día · V' + m.video_version,
      btn: h('a', { class: 'm-btn video', href: m.video_url, target: '_blank', rel: 'noopener noreferrer' }, '▶ Ver video') };
  }

  function card(m, group) {
    var v = videoInfo(m);
    return h('article', { class: 'm-card' }, h('p', { class: 'eyebrow' }, m.section || group.name), h('h3', null, m.title),
      h('p', { class: 'm-meta' }, m.edited_at ? 'Editado en Notion el ' + fecha(m.edited_at) : 'Desde Notion'), h('p', { class: 'm-meta' }, v.text),
      h('div', { class: 'm-acts' }, h('a', { class: 'm-btn', href: '#manuales/' + m.id }, 'Leer manual'), v.btn));
  }

  function kidsOf(id) { return data.items.filter(function (x) { return x.parent_id === id; }); }

  function list() {
    var box = root(); box.textContent = '';
    var top = data.items.filter(function (m) { return !m.parent_id && data.groups.some(function (g) { return g.id === m.group_id; }); });
    var videos = top.filter(function (m) { return m.video_url; }).length, out = h('div');
    var search = h('input', { type: 'search', placeholder: 'Buscar un proceso…', value: query, 'aria-label': 'Buscar un proceso' }), bar = h('div', { class: 'm-bar' }, search);
    [{ id: 'todos', name: 'Todos' }].concat(data.groups).forEach(function (g) {
      var b = h('button', { class: 'chip' + (filter === g.id ? ' on' : ''), type: 'button' }, g.name);
      b.onclick = function () { filter = g.id; bar.querySelectorAll('.chip').forEach(function (x) { x.classList.toggle('on', x === b); }); draw(); };
      bar.appendChild(b);
    });
    search.oninput = function () { query = search.value; draw(); };
    function draw() {
      out.textContent = ''; var q = norm(query.trim()), any = false;
      data.groups.forEach(function (g) {
        if (filter !== 'todos' && filter !== g.id) return;
        var ms = top.filter(function (m) {
          return m.group_id === g.id && (!q || norm([m.title, m.section || ''].concat(kidsOf(m.id).map(function (k) { return k.title; })).join(' ')).indexOf(q) > -1);
        });
        if (!ms.length) return; any = true;
        out.appendChild(h('div', { class: 'm-g' }, h('h2', null, g.name, h('small', null, ms.length + (ms.length === 1 ? ' manual' : ' manuales'))),
          h('div', { class: 'm-grid' }, ms.map(function (m) { return card(m, g); }))));
      });
      if (!any) out.appendChild(h('p', { class: 'empty' }, top.length ? 'Ningún proceso coincide.' : 'Aún no hay manuales.'));
    }
    box.append(h('p', null, top.length + (top.length === 1 ? ' manual en ' : ' manuales en ') + data.groups.length + (data.groups.length === 1 ? ' grupo · ' : ' grupos · ') + videos + ' con video'), bar, out);
    draw();
  }

  function rich(runs) {
    return (runs || []).map(function (x) {
      var n = document.createTextNode(x.s);
      [['c', 'code'], ['b', 'strong'], ['i', 'em'], ['u', 'u'], ['k', 's']].forEach(function (p) { if (x[p[0]]) n = h(p[1], null, n); });
      if (https(x.href)) n = h('a', { href: x.href, target: '_blank', rel: 'noopener noreferrer' }, n);
      return n;
    });
  }

  function blocks(nodes, urls) {
    var out = [], lst = null;
    (nodes || []).forEach(function (n) {
      var kids = n.kids ? blocks(n.kids, urls) : [];
      if (n.t === 'bul' || n.t === 'num') {
        var tag = n.t === 'bul' ? 'ul' : 'ol';
        if (!lst || lst.tagName.toLowerCase() !== tag) { lst = h(tag); out.push(lst); }
        lst.appendChild(h('li', null, rich(n.r), kids)); return;
      }
      lst = null;
      if (n.t === 'p') out.push(h('p', null, rich(n.r)), ...kids);
      else if (/^h[123]$/.test(n.t)) {
        var head = h('h' + (Number(n.t[1]) + 1), null, rich(n.r));
        if (kids.length) out.push(h('details', null, h('summary', null, head), kids)); else out.push(head);
      } else if (n.t === 'todo') out.push(h('p', null, n.checked ? '☑ ' : '☐ ', rich(n.r)), ...kids);
      else if (n.t === 'toggle') out.push(h('details', null, h('summary', null, rich(n.r)), kids));
      else if (n.t === 'quote') out.push(h('blockquote', null, h('p', null, rich(n.r)), kids));
      else if (n.t === 'callout') out.push(h('div', { class: 'callout' }, h('p', null, rich(n.r)), kids));
      else if (n.t === 'code') out.push(h('pre', null, rich(n.r)));
      else if (n.t === 'divider') out.push(h('hr'));
      else if (n.t === 'img') {
        var src = n.path ? urls[n.path] : https(n.url);
        if (src) out.push(h('img', { src: src, alt: (n.r || []).map(function (x) { return x.s; }).join(''), loading: 'lazy' }));
        if (n.r && n.r.length) out.push(h('p', { class: 'nota' }, rich(n.r)));
      } else if (n.t === 'table') {
        out.push(h('div', { class: 'tbl' }, h('table', null, (n.rows || []).map(function (row, i) {
          return h('tr', null, row.map(function (c) { return h(n.header && i === 0 ? 'th' : 'td', null, rich(c)); }));
        }))));
      } else if (n.t === 'link' && https(n.url)) out.push(h('p', null, h('a', { href: n.url, target: '_blank', rel: 'noopener noreferrer' }, 'Abrir enlace')));
      else out.push(h('p', { class: 'nota' }, 'Este elemento solo se puede ver en Notion.'));
    });
    return out;
  }

  function paths(nodes, acc) { (nodes || []).forEach(function (n) { if (n.path) acc.push(n.path); paths(n.kids, acc); }); return acc; }

  async function read(id, mine) {
    var box = root(), m = data.items.filter(function (x) { return x.id === id; })[0];
    if (!m) { location.hash = '#manuales'; return; }
    box.textContent = ''; box.appendChild(h('p', { class: 'empty' }, 'Cargando…'));
    var r = await sb.from('manuals').select('content').eq('id', id).single();
    var urls = {};
    if (!r.error) {
      var ps = paths(r.data.content, []);
      if (ps.length) ((await sb.storage.from('manuales').createSignedUrls(ps, 3600)).data || []).forEach(function (x) { if (x.signedUrl) urls[x.path] = x.signedUrl; });
    }
    if (mine !== turn) return; // ya se abrió otra cosa
    box.textContent = '';
    var parent = m.parent_id && data.items.filter(function (x) { return x.id === m.parent_id; })[0], main = parent || m;
    var group = data.groups.filter(function (g) { return g.id === m.group_id; })[0] || { name: '' };
    var kids = kidsOf(main.id), v = videoInfo(main);
    box.appendChild(h('div', { class: 'm-read' },
      h('a', { class: 'm-btn', href: '#manuales' }, '← Todos los manuales'),
      h('p', { class: 'eyebrow', style: 'margin-top:22px' }, group.name + (parent ? ' · ' + parent.title : '')), h('h2', { class: 'm-title' }, m.title),
      h('p', { class: 'm-meta' }, (m.edited_at ? 'Editado en Notion el ' + fecha(m.edited_at) + ' · ' : '') + v.text),
      https(main.video_url) ? h('p', null, v.btn) : null,
      kids.length ? h('nav', { class: 'm-subs', 'aria-label': 'Partes del manual' }, [main].concat(kids).map(function (k, i) {
        return h('a', { class: 'chip' + (k.id === m.id ? ' on' : ''), href: '#manuales/' + k.id }, i === 0 ? 'Manual' : k.title);
      })) : null,
      r.error ? h('p', null, 'No pudimos cargar este manual. Intenta de nuevo.') : blocks(r.data.content, urls)));
  }

  async function route() {
    var match = /^#manuales(?:\/([0-9a-f-]{36}))?$/.exec(location.hash), mine = ++turn;
    var was = document.body.classList.contains('view-man');
    document.body.classList.toggle('view-man', !!match);
    if (!match) { // al volver al inicio, el ancla estaba oculta: hay que desplazarse de nuevo
      var el = was && location.hash.length > 1 && document.getElementById(location.hash.slice(1));
      if (el) el.scrollIntoView();
      return;
    }
    try {
      if (!data || !match[1]) await load();
      if (mine !== turn) return;
      if (match[1]) await read(match[1], mine); else list();
      window.scrollTo({ top: match[1] ? document.getElementById('manuales').offsetTop - 16 : 0, behavior: 'instant' });
    } catch (e) { root().textContent = ''; root().appendChild(h('p', { class: 'empty' }, 'No pudimos cargar los manuales. Recarga la página.')); }
  }

  window.PXManuales = { menu: menu, start: function (client) { sb = client; window.addEventListener('hashchange', route); route(); } };
})();
