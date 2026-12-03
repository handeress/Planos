/* adjuntos.js · imágenes y documentos adjuntos en las apps de Andrés (copia igual en Cuadros y Fabricación).
   - Cada app guarda la lista en <carpeta>/app/adjuntos.json (solo lo escribe la app; Claude solo lee)
     y los archivos en <carpeta>/app/adjuntos/<id>/<nombre>.
   - Fotos: se guardan en JPG de 2000 px (+ miniatura de 800 px). Documentos (PDF, Excel, Word, DWG, IFC…): tal cual, hasta 40 MB.
   - Lo borrado queda en `borrados` para que no vuelva desde otro aparato.
   - Necesita subir.js (Subir.foto, Subir.leerJson, Subir.commit). */
(function () {
  'use strict';
  let C = null, D = { adjuntos: [], borrados: {} };
  const demoBlobs = {};
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const MAX = 40 * 1024 * 1024;
  const ruta = () => C.carpeta + '/app/adjuntos.json';
  const kCache = () => 'https://datos.local/' + ruta();
  const norm = d => ({ adjuntos: (d && d.adjuntos) || [], borrados: (d && d.borrados) || {} });
  function tam(b) { return b > 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB'; }
  function fecha(f) { if (!f) return ''; const [a, m, d] = f.split('-'); return d + '/' + m + '/' + a; }
  function icono(ext) {
    ext = (ext || '').toLowerCase();
    if (ext === 'pdf') return '📕'; if (/^(xlsx?|csv|ods)$/.test(ext)) return '📗'; if (/^(docx?|odt|txt|rtf)$/.test(ext)) return '📘';
    if (/^(dwg|dxf|ifc|rvt|skp)$/.test(ext)) return '📐'; if (/^(zip|rar|7z)$/.test(ext)) return '🗜'; if (/^(mp4|mov|3gp|webm)$/.test(ext)) return '🎞';
    return '📄';
  }
  const MIME = { pdf: 'application/pdf', jpg: 'image/jpeg', png: 'image/png', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', csv: 'text/csv', txt: 'text/plain', mp4: 'video/mp4' };

  function iniciar(cfg) { C = cfg; }
  async function cache() { try { return await caches.open(C.carpeta + '-adjuntos'); } catch (e) { return null; } }
  // Lee la lista: primero lo guardado en el aparato, luego GitHub si hay señal y llave.
  async function leer(soloAparato) {
    if (C.demo) return;
    const c = await cache();
    if (c) { const g = await c.match(kCache()); if (g) { try { D = norm(JSON.parse(await g.text())); } catch (e) {} } }
    const t = C.token();
    if (!soloAparato && t && navigator.onLine) { try { D = norm(await Subir.leerJson(t, ruta())); if (c) await c.put(kCache(), new Response(JSON.stringify(D))); } catch (e) {} }
  }
  const de = el => D.adjuntos.filter(a => a.el === el && !D.borrados[a.id]).sort((a, b) => String(b.creado).localeCompare(String(a.creado)));
  const cuantos = el => de(el).length;

  async function blobDe(a, cual) {
    const r = cual === 'mini' ? (a.mini || a.ruta) : a.ruta;
    if (C.demo) return demoBlobs[r];
    let b = await C.archivo(r, a.id);
    const t = MIME[(a.ext || '').toLowerCase()];
    if (t && b.type !== t) b = new Blob([b], { type: t });
    return b;
  }
  const urls = {};
  async function urlDe(a, cual) { const k = a.id + cual; if (!urls[k]) urls[k] = URL.createObjectURL(await blobDe(a, cual)); return urls[k]; }
  const nombreBajar = a => a.tipo === 'img' ? a.nombre.replace(/\.[^.]+$/, '') + '.jpg' : a.nombre;

  // Sección para pegar en la página: título, botón de agregar y la lista.
  function seccion(el, op) {
    op = op || {}; const ls = de(el), imgs = ls.filter(a => a.tipo === 'img'), docs = ls.filter(a => a.tipo !== 'img');
    let h = `<div class="adjSec" data-adj="${esc(el)}" data-adjv="${esc(op.v || '')}">`;
    if (op.titulo !== false) h += `<h2 class="g">${esc(op.titulo || 'Imágenes y documentos')}${ls.length ? ' (' + ls.length + ')' : ''}</h2>`;
    if (op.nota) h += `<p class="adjNota">${esc(op.nota)}</p>`;
    if (imgs.length) h += `<div class="adjGrid">${imgs.map(a => `<button class="adjImg" data-adja="${esc(a.id)}" aria-label="${esc(a.nombre)}"><img alt=""><span>${a.v ? esc(a.v) + ' · ' : ''}${fecha(a.fecha)}</span></button>`).join('')}</div>`;
    if (docs.length) h += docs.map(a => `<div class="adjDoc"><button class="adjAbrir" data-adja="${esc(a.id)}"><span class="adjIc">${icono(a.ext)}</span><span class="adjTx"><b>${esc(a.nombre)}</b><small>${(a.ext || '').toUpperCase()} · ${tam(a.tam || 0)} · ${fecha(a.fecha)}${a.v ? ' · ' + esc(a.v) : ''}</small></span></button><button class="adjBt" data-adjbaj="${esc(a.id)}" aria-label="Compartir o descargar">${puedeCompartir() ? '📤' : '⤓'}</button><button class="adjBt adjX" data-adjdel="${esc(a.id)}" aria-label="Quitar">✕</button></div>`).join('');
    if (!ls.length && op.vacio !== false) h += `<p class="adjNota">Fotos de obra o taller, cotizaciones, fichas técnicas, Excel, Word, PDF, DWG…</p>`;
    h += `<div class="adjFila"><label class="adjAdd">📷 Fotos<input type="file" accept="image/*" multiple hidden data-adjin="img"></label><label class="adjAdd">📎 Documentos<input type="file" multiple hidden data-adjin="doc"></label></div><p class="adjEst"></p></div>`;
    return h;
  }
  function puedeCompartir() { try { return !!(navigator.canShare && navigator.canShare({ files: [new File([''], 'a.pdf', { type: 'application/pdf' })] })) && matchMedia('(pointer:coarse)').matches; } catch (e) { return false; } }

  // Conecta los botones de todas las secciones dentro de `root`.
  function montar(root) {
    root.querySelectorAll('.adjSec').forEach(sec => {
      const el = sec.dataset.adj, v = sec.dataset.adjv, est = sec.querySelector('.adjEst');
      const buscar = id => D.adjuntos.find(a => a.id === id);
      sec.querySelectorAll('.adjImg').forEach(async b => {
        const a = buscar(b.dataset.adja); b.onclick = () => C.ver(a, () => urlDe(a, 'mini'), () => urlDe(a, 'hi'));
        try { b.querySelector('img').src = await urlDe(a, 'mini'); } catch (e) { b.querySelector('img').alt = 'Sin señal'; }
      });
      sec.querySelectorAll('.adjAbrir').forEach(b => b.onclick = () => abrir(buscar(b.dataset.adja), est));
      sec.querySelectorAll('[data-adjbaj]').forEach(b => b.onclick = () => bajar(buscar(b.dataset.adjbaj), est));
      sec.querySelectorAll('[data-adjdel]').forEach(b => b.onclick = () => quitar(buscar(b.dataset.adjdel), est));
      sec.querySelectorAll('[data-adjin]').forEach(inp => inp.onchange = () => { const fs = Array.from(inp.files || []); inp.value = ''; if (fs.length) agregar(el, v, fs, inp.dataset.adjin, est); });
    });
  }

  async function abrir(a, est) {
    try {
      est.textContent = 'Abriendo…'; const b = await blobDe(a, 'hi'); est.textContent = '';
      const u = URL.createObjectURL(b);
      const ver = /^(pdf|jpg|png|txt)$/i.test(a.ext || '') && !matchMedia('(pointer:coarse)').matches;
      if (ver && window.open(u, '_blank')) return;
      if (puedeCompartir()) return compartirB(a, b);
      soltar(b, nombreBajar(a));
    } catch (e) { est.textContent = e.message === 'sin señal' ? 'Sin señal y no está guardado en el aparato.' : 'No se pudo abrir.'; }
  }
  async function bajar(a, est) {
    try { est.textContent = 'Preparando…'; const b = await blobDe(a, 'hi'); est.textContent = ''; if (puedeCompartir()) return compartirB(a, b); soltar(b, nombreBajar(a)); }
    catch (e) { est.textContent = e.message === 'sin señal' ? 'Sin señal y no está guardado en el aparato.' : 'No se pudo.'; }
  }
  async function compartirB(a, b) { try { await navigator.share({ files: [new File([b], nombreBajar(a), { type: b.type || 'application/octet-stream' })], title: a.nombre }); } catch (e) {} }
  function soltar(blob, nombre) { const x = document.createElement('a'); x.href = URL.createObjectURL(blob); x.download = nombre; document.body.appendChild(x); x.click(); setTimeout(() => { URL.revokeObjectURL(x.href); x.remove(); }, 4000); }

  async function agregar(el, v, files, modo, est) {
    const t = C.token();
    if (!C.demo && (!t || !navigator.onLine)) { est.textContent = t ? 'Necesitas señal para subir.' : 'Falta la llave (Ajustes).'; return; }
    const nuevos = [], arch = [];
    try {
      let i = 0;
      for (const f of files) {
        i++; est.textContent = 'Preparando ' + i + ' de ' + files.length + '…';
        const id = Subir.nuevoId().replace(/^s-/, 'a-'), dir = C.carpeta + '/app/adjuntos/' + id + '/';
        const base = Subir.slug(f.name.replace(/\.[^.]+$/, '')), ext = ((f.name.match(/\.([a-z0-9]{1,5})$/i) || [])[1] || '').toLowerCase();
        const r = { id, el, v: v || '', nombre: f.name, fecha: Subir.hoy(), creado: new Date().toISOString() };
        let foto = null;
        if (/^image\//.test(f.type) && !/svg|gif/.test(f.type)) { try { foto = await Subir.foto(f); } catch (e) { foto = null; } }
        if (foto) { Object.assign(r, { tipo: 'img', ext: 'jpg', tam: foto.hi.size, ruta: dir + base + '.jpg', mini: dir + 'mini.jpg' }); arch.push({ ruta: r.ruta, blob: foto.hi }, { ruta: r.mini, blob: foto.lo }); }
        else {
          if (f.size > MAX) throw new Error(f.name + ' pesa ' + tam(f.size) + ': el máximo es 40 MB.');
          Object.assign(r, { tipo: 'doc', ext, tam: f.size, ruta: dir + base + (ext ? '.' + ext : '') }); arch.push({ ruta: r.ruta, blob: f });
        }
        nuevos.push(r);
      }
      if (C.demo) { arch.forEach(x => demoBlobs[x.ruta] = x.blob); D.adjuntos.push(...nuevos); }
      else {
        D = norm(await Subir.commit(t, ruta(), d => { d = norm(d); for (const r of nuevos) if (!d.adjuntos.some(x => x.id === r.id)) d.adjuntos.push(r);
          d.nota = 'Lo escribe la app (Imágenes y documentos). Claude solo lee.'; return d; }, arch, C.nombre + ' (app): ' + nuevos.length + (nuevos.length === 1 ? ' archivo' : ' archivos') + ' en ' + el, x => est.textContent = x));
        const c = await cache(); if (c) { await c.put(kCache(), new Response(JSON.stringify(D))); }
      }
      C.toast(nuevos.length === 1 ? 'Subido' : nuevos.length + ' archivos subidos'); C.alCambiar();
    } catch (e) { est.textContent = e.message || 'No se pudo subir.'; }
  }

  async function quitar(a, est) {
    if (!confirm('¿Quitar "' + a.nombre + '"?')) return;
    const t = C.token();
    if (C.demo) { D.borrados[a.id] = new Date().toISOString(); C.alCambiar(); return; }
    if (!t || !navigator.onLine) { est.textContent = 'Necesitas señal para quitarlo.'; return; }
    try {
      const rutas = [a.ruta].concat(a.mini ? [a.mini] : []);
      D = norm(await Subir.commit(t, ruta(), d => { d = norm(d); d.adjuntos = d.adjuntos.filter(x => x.id !== a.id); d.borrados[a.id] = new Date().toISOString(); return d; },
        [], C.nombre + ' (app): quitar ' + a.nombre, x => est.textContent = x, rutas));
      const c = await cache(); if (c) await c.put(kCache(), new Response(JSON.stringify(D)));
      C.toast('Quitado'); C.alCambiar();
    } catch (e) { est.textContent = e.message || 'No se pudo quitar.'; }
  }

  // Estilos comunes (usan las variables de color de cada app).
  const st = document.createElement('style');
  st.textContent = `.adjGrid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:4px 0 8px}
.adjImg{background:var(--hoja);border:1px solid var(--linea);border-radius:10px;padding:0;overflow:hidden;display:flex;flex-direction:column;min-height:44px;cursor:pointer}
.adjImg img{width:100%;aspect-ratio:1;object-fit:cover;display:block;background:#eee}
.adjImg span{font-size:11px;color:var(--gris);padding:3px 5px;text-align:left}
.adjDoc{display:flex;gap:6px;align-items:stretch;margin-bottom:6px}
.adjAbrir{flex:1;min-width:0;display:flex;gap:10px;align-items:center;background:var(--hoja);border:1px solid var(--linea);border-radius:10px;padding:8px 10px;min-height:48px;text-align:left;color:var(--tinta);cursor:pointer}
.adjIc{font-size:24px}.adjTx{min-width:0;display:flex;flex-direction:column}.adjTx b{font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.adjTx small{font-size:12px;color:var(--gris)}
.adjBt{width:46px;flex:0 0 46px;background:var(--hoja);border:1px solid var(--linea);border-radius:10px;font-size:18px;color:var(--tinta);cursor:pointer}.adjX{color:var(--gris)}
.adjFila{display:flex;gap:8px;margin:6px 0 2px}
.adjAdd{flex:1;display:flex;align-items:center;justify-content:center;min-height:46px;background:var(--hoja);border:1px dashed var(--acento);color:var(--acento);border-radius:10px;font-weight:700;cursor:pointer}
.adjNota{font-size:13px;color:var(--gris);margin:2px 2px 6px}.adjEst{font-size:13px;color:var(--gris);margin:4px 2px;min-height:1em}`;
  document.head.appendChild(st);

  window.Adj = { iniciar, leer, de, cuantos, seccion, montar };
})();
