/* subir.js · subir planos y cuadros desde las apps de Andrés (copia igual en Cuadros, Planos y Fabricación).
   - También guarda imágenes y documentos adjuntos (foto, leerJson, commit) para adjuntos.js.
   - Convierte un PDF o fotos en hojas: l<n>.jpg (800 px, calidad 55) y h<n>.jpg (2000 px, calidad 72).
   - Sube todo en un solo commit a Bitacora-datos con la llave de la Bitácora (API de datos de git).
   - Cada app guarda lo suyo en <carpeta>/app/subidas.json (solo lo escribe la app) y las imágenes en <carpeta>/app/<id>/.
   - Si otro aparato subió al mismo tiempo, vuelve a leer y reintenta (nunca pisa). */
(function () {
  'use strict';
  const API = 'https://api.github.com/repos/handeress/Bitacora-datos';
  const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/legacy/build/';
  let pdfjs = null;

  function cargarPdfjs() {
    if (pdfjs) return Promise.resolve(pdfjs);
    if (window.pdfjsLib) { pdfjs = window.pdfjsLib; return Promise.resolve(pdfjs); }
    return new Promise((res, rej) => {
      const s = document.createElement('script'); s.src = PDFJS + 'pdf.min.js';
      s.onload = () => { pdfjs = window.pdfjsLib; pdfjs.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js'; res(pdfjs); };
      s.onerror = () => rej(new Error('No se pudo cargar el lector de PDF (revisa la señal).'));
      document.head.appendChild(s);
    });
  }
  const aBlob = (c, q) => new Promise(r => c.toBlob(r, 'image/jpeg', q));
  function lienzo(src, lado) {
    const w = src.width, h = src.height, f = Math.min(1, lado / Math.max(w, h));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * f)); c.height = Math.max(1, Math.round(h * f));
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high';
    x.drawImage(src, 0, 0, c.width, c.height); return c;
  }
  async function hojaDe(src) { return { hi: await aBlob(lienzo(src, 2000), 0.72), lo: await aBlob(lienzo(src, 800), 0.55) }; }
  async function bitmap(file) {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); }
    catch (e) { const u = URL.createObjectURL(file); try { const im = new Image(); im.src = u; await im.decode(); return im; } finally { setTimeout(() => URL.revokeObjectURL(u), 1000); } }
  }
  const esPdf = f => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);

  // files: FileList/array (un PDF o varias fotos). Devuelve {hojas:[{titulo,lo,hi}], original:{blob,ext}|null}
  async function prepararHojas(files, prog) {
    files = Array.from(files || []); if (!files.length) throw new Error('Escoge el archivo');
    const hojas = []; let original = null;
    if (files.length === 1) original = { blob: files[0], ext: esPdf(files[0]) ? 'pdf' : 'jpg' };
    for (const f of files) {
      if (esPdf(f)) {
        const lib = await cargarPdfjs();
        const doc = await lib.getDocument({ data: await f.arrayBuffer() }).promise;
        for (let i = 1; i <= doc.numPages; i++) {
          prog && prog('Preparando hoja ' + (hojas.length + 1) + (files.length === 1 ? ' de ' + doc.numPages : '') + '…');
          const pg = await doc.getPage(i), v1 = pg.getViewport({ scale: 1 });
          const vp = pg.getViewport({ scale: 2000 / Math.max(v1.width, v1.height) });
          const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
          const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
          await pg.render({ canvasContext: x, viewport: vp }).promise;
          hojas.push(Object.assign({ titulo: 'Hoja ' + (hojas.length + 1) }, await hojaDe(c)));
          c.width = c.height = 0;
        }
      } else if (/^image\//.test(f.type) || /\.(jpe?g|png|webp|heic)$/i.test(f.name)) {
        prog && prog('Preparando hoja ' + (hojas.length + 1) + '…');
        const b = await bitmap(f); hojas.push(Object.assign({ titulo: 'Hoja ' + (hojas.length + 1) }, await hojaDe(b)));
        if (b.close) b.close();
      } else throw new Error('Solo PDF o fotos (JPG, PNG)');
    }
    if (original && original.ext === 'jpg' && !/jpe?g/i.test(original.blob.type)) original = null; // PNG: bastan las hojas
    return { hojas, original };
  }

  function b64(blob) {
    return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
  }
  async function gh(token, ruta, op = {}) {
    const r = await fetch(API + ruta, { method: op.method || 'GET', cache: 'no-store',
      headers: Object.assign({ Authorization: 'Bearer ' + token, Accept: op.raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }, op.body ? { 'Content-Type': 'application/json' } : {}),
      body: op.body ? JSON.stringify(op.body) : undefined });
    if (op.permitir && op.permitir.includes(r.status)) return { _status: r.status };
    if (!r.ok) { const e = new Error(r.status === 401 ? 'La llave no sirve o venció.' : r.status === 403 || r.status === 404 ? 'La llave no deja escribir en Bitacora-datos (' + r.status + ').' : 'GitHub respondió ' + r.status); e.status = r.status; throw e; }
    return op.raw ? r.text() : r.json();
  }
  const enc = p => p.split('/').map(encodeURIComponent).join('/');

  // Lee <carpeta>/app/subidas.json (lo que subió la app). Sin archivo: lista vacía.
  async function leer(token, carpeta) {
    const t = await gh(token, '/contents/' + enc(carpeta + '/app/subidas.json'), { raw: true, permitir: [404] });
    if (t && t._status === 404) return [];
    try { return (JSON.parse(t).subidas) || []; } catch (e) { return []; }
  }

  /* Sube una subida en un commit: archivos [{ruta, blob}] + agrega `registro` a <carpeta>/app/subidas.json.
     Reintenta si otro aparato subió en medio (la referencia cambió). */
  async function enviar(token, carpeta, registro, archivos, prog) {
    const blobs = [];
    let n = 0;
    for (const a of archivos) {
      n++; prog && prog('Subiendo ' + n + ' de ' + archivos.length + '…');
      const r = await gh(token, '/git/blobs', { method: 'POST', body: { content: await b64(a.blob), encoding: 'base64' } });
      blobs.push({ path: a.ruta, mode: '100644', type: 'blob', sha: r.sha });
    }
    const rutaS = carpeta + '/app/subidas.json';
    for (let intento = 0; intento < 5; intento++) {
      prog && prog('Guardando…');
      const ref = await gh(token, '/git/ref/heads/main');
      const base = ref.object.sha, com = await gh(token, '/git/commits/' + base);
      const t = await gh(token, '/contents/' + enc(rutaS) + '?ref=' + base, { raw: true, permitir: [404] });
      let d = { subidas: [] }; if (!(t && t._status === 404)) { try { d = JSON.parse(t); d.subidas = d.subidas || []; } catch (e) {} }
      if (!d.subidas.some(s => s.id === registro.id)) d.subidas.push(registro);
      d.nota = 'Lo escribe la app (botón Subir). Claude solo lee; al incorporar algo a su índice deja "subida": "<id>" en el elemento.';
      const arbol = await gh(token, '/git/trees', { method: 'POST', body: { base_tree: com.tree.sha, tree: blobs.concat([{ path: rutaS, mode: '100644', type: 'blob', content: JSON.stringify(d, null, 1) + '\n' }]) } });
      const nuevo = await gh(token, '/git/commits', { method: 'POST', body: { message: registro.mensaje || ('App: subida ' + registro.id), tree: arbol.sha, parents: [base] } });
      const up = await gh(token, '/git/refs/heads/main', { method: 'PATCH', body: { sha: nuevo.sha, force: false }, permitir: [409, 422] });
      if (!up._status) return d.subidas;
      await new Promise(r => setTimeout(r, 1500 + Math.random() * 2000));
    }
    throw new Error('GitHub estuvo ocupado; intenta otra vez.');
  }

  function nuevoId() {
    const d = new Date(), p = x => String(x).padStart(2, '0');
    return 's-' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()) + '-' + Math.random().toString(36).slice(2, 6);
  }
  function hoy() { const d = new Date(), p = x => String(x).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); }
  function slug(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'sin-nombre'; }
  // Archivos de las hojas listos para enviar: [{ruta, blob}] y las hojas con sus rutas.
  function rutasHojas(carpeta, id, prep, titulos) {
    const dir = carpeta + '/app/' + id + '/', arch = [], hojas = [];
    prep.hojas.forEach((h, i) => {
      arch.push({ ruta: dir + 'l' + (i + 1) + '.jpg', blob: h.lo }, { ruta: dir + 'h' + (i + 1) + '.jpg', blob: h.hi });
      hojas.push({ titulo: (titulos && titulos[i]) || h.titulo, lo: dir + 'l' + (i + 1) + '.jpg', hi: dir + 'h' + (i + 1) + '.jpg' });
    });
    let original = null;
    if (prep.original) { original = dir + 'original.' + prep.original.ext; arch.push({ ruta: original, blob: prep.original.blob }); }
    return { arch, hojas, original };
  }
  // ¿Claude ya incorporó esta subida en su índice?
  function incorporada(base, id) { try { return JSON.stringify(base).indexOf('"' + id + '"') >= 0; } catch (e) { return false; } }

  /* ===== Imágenes y documentos adjuntos (los usa adjuntos.js) ===== */
  // Foto lista para subir: {hi: 2000 px, lo: 800 px} en JPG.
  async function foto(file) { const b = await bitmap(file); try { return await hojaDe(b); } finally { if (b.close) b.close(); } }
  // Lee un JSON de Bitacora-datos; si no existe, null.
  async function leerJson(token, ruta) {
    const t = await gh(token, '/contents/' + enc(ruta), { raw: true, permitir: [404] });
    if (t && t._status === 404) return null;
    return JSON.parse(t);
  }
  /* Un commit: sube archivos [{ruta, blob}], borra rutas `quitar` y reescribe `ruta` con mutar(datosActuales).
     Si otro aparato escribió en medio, vuelve a leer y reintenta (nunca pisa). */
  async function commit(token, ruta, mutar, archivos, mensaje, prog, quitar) {
    const blobs = []; let n = 0;
    for (const a of archivos || []) {
      n++; prog && prog('Subiendo ' + n + ' de ' + archivos.length + '…');
      const r = await gh(token, '/git/blobs', { method: 'POST', body: { content: await b64(a.blob), encoding: 'base64' } });
      blobs.push({ path: a.ruta, mode: '100644', type: 'blob', sha: r.sha });
    }
    let q = (quitar || []).map(p => ({ path: p, mode: '100644', type: 'blob', sha: null }));
    for (let intento = 0; intento < 5; intento++) {
      prog && prog('Guardando…');
      const ref = await gh(token, '/git/ref/heads/main');
      const base = ref.object.sha, com = await gh(token, '/git/commits/' + base);
      const t = await gh(token, '/contents/' + enc(ruta) + '?ref=' + base, { raw: true, permitir: [404] });
      let d = null; if (!(t && t._status === 404)) { try { d = JSON.parse(t); } catch (e) {} }
      d = mutar(d);
      const cuerpo = { base_tree: com.tree.sha, tree: blobs.concat(q, [{ path: ruta, mode: '100644', type: 'blob', content: JSON.stringify(d, null, 1) + '\n' }]) };
      let arbol = await gh(token, '/git/trees', { method: 'POST', body: cuerpo, permitir: q.length ? [422] : [] });
      if (arbol._status) { q = []; continue; } // algo por borrar ya no estaba: se reintenta sin borrar
      const nuevo = await gh(token, '/git/commits', { method: 'POST', body: { message: mensaje, tree: arbol.sha, parents: [base] } });
      const up = await gh(token, '/git/refs/heads/main', { method: 'PATCH', body: { sha: nuevo.sha, force: false }, permitir: [409, 422] });
      if (!up._status) return d;
      await new Promise(r => setTimeout(r, 1500 + Math.random() * 2000));
    }
    throw new Error('GitHub estuvo ocupado; intenta otra vez.');
  }

  window.Subir = { prepararHojas, leer, enviar, nuevoId, hoy, slug, rutasHojas, incorporada, foto, leerJson, commit };
})();
