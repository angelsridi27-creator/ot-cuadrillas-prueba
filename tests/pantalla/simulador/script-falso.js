// Reemplaza al Apps Script durante las pruebas de pantalla: el portal cree que le habla
// al servidor real, pero las llamadas se resuelven acá, sobre los datos de window.__DB.
// Así se prueba el circuito completo de remitos sin tocar las planillas ni la base reales.
(() => {
  const NOMBRES = { entrega: 'Entrega', devolucion: 'Devolución', reparacion: 'Envío a reparación', laboratorio: 'Envío a laboratorio', recepcion: 'Recepción' };
  const original = window.fetch.bind(window);
  window.__llamadas = [];
  window.fetch = async (url, opciones) => {
    // Los datos del tablero de licencias (?datos=1) los responde la prueba con datos de mentira
    if (!String(url).includes('script.google.com') || String(url).includes('datos=1')) return original(url, opciones);
    const cuerpo = JSON.parse(opciones.body);
    window.__llamadas.push(cuerpo);
    await new Promise(r => setTimeout(r, 100));
    const DB = window.__DB;
    DB.remitos = DB.remitos || {};
    let res = { ok: false, mensaje: 'Operación no simulada: ' + (cuerpo.op || cuerpo.action) };
    // Ubicación de cuadrillas (Cuadrillas.gs): al actualizar aparecen las licencias de hoy
    if ((cuerpo.accion === 'leer' || cuerpo.accion === 'actualizar') && cuerpo.mes === undefined) {
      const l = { num: '101', rec: '2026-12-21', recH: '08:15', can: '2026-12-21', canH: '10:19', sus: '', susH: '', cat: 'F/S', ok: true,
        linea: 'LAT 132 KV E.T. NORTE - E.T. SUR', txt: '101 TRABAJO SR LOPEZ P/PODA', c: 'López', t: 'Poda' };
      const hoy = { ...l, rec: '2026-12-22', can: '', canH: '' };
      const lic = cuerpo.accion === 'leer' ? [l] : [l, { ...hoy, num: '102', linea: 'LAT 66 KV E.T. ESTE - E.T. OESTE' }, { ...hoy, num: '103', c: '', txt: '103 TRABAJO <b>X</b>' }];
      res = { ok: true, aviso: '', hoy: '2026-12-22', ultima: '2026-12-22T12:00:00Z', lic, cuadrillas: [{ n: 'López', base: 'Córdoba' }, { n: 'Gómez', base: 'Reolín' }] };
    }
    if (cuerpo.op === 'emitir') {
      const r = cuerpo.remito;
      const equipos = Object.keys(DB.inv).filter(k => k.startsWith('equipos_')).flatMap(k => DB.inv[k].lista).concat(DB.inv.pertigas.lista);
      const items = r.items.map(it => {
        if (it.k === 'hta') {
          const h = equipos.find(x => x.c === it.c); const n = (h.nm || 0) + 1; const id = h.c.replace(/\s+/g, ''); h.nm = n;
          return { k: 'hta', c: h.c, id, d: h.d, det: h.det, q: 1, n, nr: id + '-' + String(n).padStart(2, '0'), ePrev: h.e, uPrev: h.u };
        }
        if (it.k === 'panol') {
          const s = DB.inv.panol.stock.find(x => x.m === it.m);
          if (it.q > s.st) return { err: 'No hay stock suficiente de ' + s.d };
          return { k: 'panol', m: it.m, d: s.d, un: s.un, q: it.q };
        }
        return { k: 'libre', d: it.d, q: it.q };
      });
      const error = items.find(x => x.err);
      if (error) res = { ok: false, mensaje: error.err };
      else {
        const htas = items.filter(i => i.k === 'hta');
        const rem = {
          nro: String(Object.keys(DB.remitos).length + 1).padStart(4, '0') + '-' + String(r.fecha).slice(2, 4),
          nros: [], tipo: r.tipo, tipoNombre: NOMBRES[r.tipo], fecha: r.fecha, destino: r.destino,
          estadoHta: r.estado, obs: r.obs, items, estado: 'emitido', emisor: { uid: 'u-prueba', nombre: 'Administrador (prueba)' },
          creado: new Date().toISOString()
        };
        DB.remitos[cuerpo.id] = rem; window.__emitir();
        res = { ok: true, remito: { ...rem, id: cuerpo.id } };
      }
    } else if (cuerpo.action === 'adminUsuario' && cuerpo.op === 'crear') {
      const correo = cuerpo.usuario + '@cuadrillas.app';
      const uid = 'u-' + correo;
      if (DB.usuarios[uid]) res = { ok: false, mensaje: 'Ese usuario ya existe.' };
      else {
        DB.usuarios[uid] = { usuario: cuerpo.usuario, nombre: cuerpo.nombre, rol: cuerpo.rol, cuadrilla: cuerpo.cuadrilla, activo: true };
        window.__emitir(); res = { ok: true, uid };
      }
    } else if (cuerpo.op === 'anular') {
      const rem = DB.remitos[cuerpo.id];
      rem.estado = 'anulado'; rem.anulado = { por: { nombre: 'Administrador (prueba)' }, motivo: cuerpo.motivo };
      window.__emitir(); res = { ok: true, remito: { ...rem, id: cuerpo.id } };
    }
    return new Response(JSON.stringify(res));
  };
})();
