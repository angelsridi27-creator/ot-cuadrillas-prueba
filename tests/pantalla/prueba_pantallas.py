"""Pruebas de pantalla del Portal de Mantenimiento · CBA.

Abren el portal de verdad en un navegador (Chromium, sin ventana) y lo recorren como lo
haría una persona: entrar, abrir cada sección, abrir una OT, emitir y anular un remito,
cambiar el tema, el entorno de prueba.

No se conectan a nada real:
  * Firebase se reemplaza por el simulador de tests/pantalla/simulador/, que arranca con
    los datos ficticios de data/demo.json y guarda todo en la memoria del navegador.
  * Las llamadas al Apps Script las responde simulador/script-falso.js.
  * Cualquier otro pedido a internet se corta, y la prueba falla si el portal intentó
    hablar con Firebase o con el Apps Script reales.

Cómo correrlas:  python -m unittest discover -s tests/pantalla -p "prueba_*.py" -v
Requiere:        pip install playwright  y  python -m playwright install chromium
Variables opcionales:
  CHROME_PATH    usar un Chrome ya instalado en lugar del de Playwright
  PDF_LIB_LOCAL  ruta a una copia de pdf-lib.esm.js, para correr sin internet
  D3_LOCAL       ruta a una copia de d3.min.js (tablero de licencias), para correr sin internet
"""
import functools
import json
import http.server
import math
import os
import re
import threading
import time
import unittest
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from playwright.sync_api import sync_playwright

RAIZ = Path(__file__).resolve().parents[2]
SIM = RAIZ / 'tests' / 'pantalla' / 'simulador'
DUENO = {'uid': 'u-angelsridi27@gmail.com', 'email': 'angelsridi27@gmail.com'}
# Hosts reales que el portal nunca debe tocar durante una prueba
CAPTURA = os.environ.get('CAPTURA_FLUJO')
PROHIBIDOS = ('gstatic.com', 'googleapis.com', 'firebaseio.com', 'script.google.com', 'firebaseapp.com')
CLIMA_FALSO = {'current': {'temperature_2m': 27.4, 'weather_code': 2},
               'daily': {'time': ['2026-12-14', '2026-12-15'], 'weather_code': [2, 95],
                         'temperature_2m_max': [31, 29], 'temperature_2m_min': [17, 16],
                         'precipitation_probability_max': [10, 85], 'wind_speed_10m_max': [18, 30],
                         'wind_gusts_10m_max': [35, 62]}}
SECCIONES = ['inicio', 'ots', 'emitir', 'planillas', 'mapa', 'peligrosa', 'avance', 'termo', 'vehiculos', 'inv', 'cargo',
             'afuera', 'pertigas', 'panol', 'remito', 'remitosp', 'remitos', 'usuarios', 'colores', 'opciones',
             'recordatorios', 'errores', 'tecnico', 'novedades', 'g-cuadrillas', 'g-reclamos', 'g-herramientas', 'g-config', 'g-planillas', 'g-privados', 'registro', 'buscar', 'licencias', 'francos', 'flujo', 'ubicacion', 'clima', 'calendario', 'perfilado', 'maquetas']


def _clima_provincia(url):
    """Pronóstico de mentira para el mapa: un frente que cruza la provincia de sudoeste a nordeste."""
    q = parse_qs(urlparse(url).query)
    lats, lons = [[float(x) for x in q[k][0].split(',')] for k in ('latitude', 'longitude')]
    horas = int(q['forecast_hours'][0])
    t0 = int(time.time() // 3600) * 3600
    salida = []
    for la, lo in zip(lats, lons):
        s = .6 * (lo + 65.85) / 4.15 + .8 * (la + 35.05) / 5.6
        d = [s - .2 - h * .03 for h in range(horas)]
        e = [math.exp(-x * x / .03) for x in d]
        atras = [1 / (1 + math.exp(x / .05)) for x in d]
        salida.append({'latitude': la, 'longitude': lo, 'hourly': {
            'time': [t0 + h * 3600 for h in range(horas)],
            'temperature_2m': [round(31 - 9 * a + (la + 32) * .8, 1) for a in atras],
            'precipitation': [round(9 * x, 1) for x in e], 'weather_code': [95 if x > .7 else 61 if x > .2 else 1 for x in e],
            'wind_speed_10m': [round(12 + 30 * x, 1) for x in e], 'wind_gusts_10m': [round(22 + 55 * x, 1) for x in e],
            'wind_direction_10m': [round(20 + 190 * a) for a in atras]}})
    return salida


LECTOR_FALSO = """const a = new Map(); export const ready = Promise.resolve({ FS: { writeFile: (n, b) => a.set(n, JSON.parse(new TextDecoder().decode(b))), unlink: n => a.delete(n) } });
export class File { constructor(n) { this.d = a.get(n); } get(k) { return this.d[k] ? { value: this.d[k] } : null; } close() {} }"""


def _satelite(url):
    """Lista de archivos (con ?list-type) o el contenido de uno: descargas alrededor de una línea del sur de Córdoba."""
    q = parse_qs(urlparse(url).query)
    if 'list-type' in q:
        pre, desde, claves = q['prefix'][0], q['start-after'][0], []
        for s in range(int(time.time()) // 20 * 20 - 900, int(time.time()) - 40, 20):
            t = time.gmtime(s)
            c = time.strftime('GLM-L2-LCFA/%Y/%j/%H/OR_GLM-L2-LCFA_G19_s%Y%j%H%M%S0_e0_c0.nc', t)
            if c.startswith(pre) and c > desde:
                claves.append(f'<Contents><Key>{c}</Key></Contents>')
        return '<ListBucketResult>' + ''.join(claves) + '</ListBucketResult>'
    n = int(re.search(r'_s\d{7}(\d{6})', url)[1])
    az = [math.sin(n * 7.13 + k * 12.9) * 43758.5 % 1 for k in range(180)]
    la = [-33.9 + 2.4 * (az[k] * .5 + az[k + 60] * .5) for k in range(60)]
    lo = [-64.9 + 2.2 * (az[k + 60] * .5 + az[k + 120] * .5) for k in range(60)]
    return json.dumps({'flash_lat': la, 'flash_lon': lo, 'flash_quality_flag': [0] * 59 + [1]})


def _licencias_falsas():
    """Lo que devuelve el Apps Script del tablero con ?datos=1: filas con índices de sus trazas y "ln"
    con el nombre de cada traza. Se dan las trazas en orden inverso, para probar que el portal las pasa
    a las de data/geo.json por el nombre."""
    nombres = [l['n'] for l in json.loads((RAIZ / 'data' / 'geo.json').read_text(encoding='utf-8'))['lines']]
    ln = list(reversed(nombres)) + ['LAT 66 KV TRAZA QUE NO ESTÁ EN EL PORTAL']
    filas, rec = [], []
    for k in range(240):
        i = (k * 7) % len(nombres)
        filas.append([k * 8, k % 2, 0.25 + (k % 5) * 0.3, 0, [i], 0, ln[i], str(4800 + k)])
    filas.append([10, 0, 0.5, 0, [len(ln) - 1], 0, 'LAT SIN TRAZA', '9999'])
    for k in range(60):
        i = (k * 11) % len(nombres)
        rec.append([1800 + k * 5, k % 2, 0, 0, [i], 0, ln[i], 'E' + str(k + 1),
                    {'h': '10:15', 'e': 'MALVIN', 'o': '#', 'nv': 'D132KV LAT PRUEBA RE', 'f': 'RE', 'km': 12.5,
                     'pct': None, 'd': 'MALVINAS', 'p': None, 'x': False, 'lg': 40.2}])
    return {'rows': filas, 'cats': ['F/S', 'REE'], 'ests': ['Verificada', 'Pendiente', 'NO'], 'd0': '2021-01-01',
            'sinFecha': 0, 'sinCan': 3, 'sinVer': 5, 'rec': {'rows': rec, 'sinFecha': 0, 'eventos': 60}, 'recError': '',
            'generated': '15/12/2026 a las 02:10', 'ln': ln}


class _Servidor(http.server.SimpleHTTPRequestHandler):
    """Sirve el repositorio, también bajo /ot-cuadrillas-prueba/ (como el sitio de prueba)."""
    def translate_path(self, path):
        path = re.sub(r'^/ot-cuadrillas-prueba(?=/|$)', '', path) or '/'
        return super().translate_path(path)

    def log_message(self, *a):
        pass


def _js(nombre):
    return (SIM / nombre).read_text(encoding='utf-8')


class PruebasDePantalla(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        manejador = functools.partial(_Servidor, directory=str(RAIZ))
        cls.httpd = http.server.ThreadingHTTPServer(('127.0.0.1', 0), manejador)
        threading.Thread(target=cls.httpd.serve_forever, daemon=True).start()
        cls.base = f'http://127.0.0.1:{cls.httpd.server_address[1]}/'
        cls.pw = sync_playwright().start()
        opciones = {'args': ['--no-sandbox']}
        if os.environ.get('CHROME_PATH'):
            opciones['executable_path'] = os.environ['CHROME_PATH']
        cls.navegador = cls.pw.chromium.launch(**opciones)

    @classmethod
    def tearDownClass(cls):
        cls.navegador.close()
        cls.pw.stop()
        cls.httpd.shutdown()

    # ---------- ayudas ----------

    def _ruta(self, route):
        url = route.request.url
        if url.startswith(self.base):
            if re.search(r'/(index\.html)?(\?.*)?$', url.split('#')[0]):
                html = route.fetch().text()
                html = re.sub(r'https://www\.gstatic\.com/firebasejs/[\d.]+/firebase-(app|auth|firestore|app-check)\.js',
                              r'./tests/pantalla/simulador/firebase-\1.js', html)
                return route.fulfill(body=html, content_type='text/html; charset=utf-8')
            return route.continue_()
        if 'leaflet' in url and os.environ.get('LEAFLET_LOCAL'):   # el mapa de verdad, para sacar capturas sin internet
            return route.fulfill(path=os.path.join(os.environ['LEAFLET_LOCAL'], url.rsplit('/', 1)[1]))
        if 'leaflet' in url and url.endswith('.js'):
            return route.fulfill(body=_js('leaflet.js'), content_type='text/javascript')
        if 'leaflet' in url and url.endswith('.css'):
            return route.fulfill(body='', content_type='text/css')
        if url.startswith('https://noaa-goes19.s3.amazonaws.com/'):   # satélite de mentira: un archivo cada 20 segundos
            return route.fulfill(body=_satelite(url), content_type='application/xml', headers={'Access-Control-Allow-Origin': '*'})
        if 'h5wasm' in url:   # lector de mentira: los "archivos" son JSON
            return route.fulfill(body=LECTOR_FALSO, headers={'Access-Control-Allow-Origin': '*', 'Content-Type': 'text/javascript'})
        if url.startswith('https://cdn.jsdelivr.net/npm/'):
            # pdf-lib (para los PDF de los remitos) y los módulos que trae consigo
            if 'three@' in url and os.environ.get('THREE_LOCAL'):   # copia de node_modules/three, para correr sin internet
                return route.fulfill(path=os.environ['THREE_LOCAL'] + url.split('three@0.128.0')[1], content_type='text/javascript')
            local = os.environ.get('PDF_LIB_LOCAL')
            if local and 'pdf-lib' in url:
                return route.fulfill(path=local, content_type='text/javascript')
            return route.continue_()
        if url.startswith('https://fonts.googleapis.com/') or url.startswith('https://fonts.gstatic.com/'):   # tipografía: sin red
            return route.fulfill(body='', content_type='text/css')
        if url.startswith('https://api.open-meteo.com/'):   # clima de mentira para la pantalla de inicio
            if 'forecast_hours' in url:   # el de toda la provincia
                return route.abort() if self.sin_clima else route.fulfill(body=json.dumps(_clima_provincia(url)), content_type='application/json')
            return route.fulfill(body=json.dumps(CLIMA_FALSO), content_type='application/json')
        if url.startswith('https://script.google.com/macros/') and 'datos=1' in url:   # datos del tablero de licencias
            return route.fulfill(body=json.dumps(_licencias_falsas()), content_type='application/json')
        if url.startswith('https://cdnjs.cloudflare.com/ajax/libs/d3/'):   # d3 del tablero de licencias
            local = os.environ.get('D3_LOCAL')
            return route.fulfill(path=local, content_type='text/javascript') if local else route.continue_()
        if any(h in url for h in PROHIBIDOS):
            self.prohibidos.append(url)
        return route.abort()

    def abrir(self, usuario=DUENO, ancho=1366, alto=900, vacio=False, tema='claro'):
        """Abre una pestaña nueva con la sesión ya iniciada (o sin sesión si usuario=None)."""
        ctx = self.navegador.new_context(viewport={'width': ancho, 'height': alto}, service_workers='block',
                                         timezone_id='America/Argentina/Buenos_Aires', locale='es-AR',
                                         accept_downloads=True)
        self.addCleanup(ctx.close)
        ctx.route('**/*', self._ruta)
        inicio = f"if (!localStorage.getItem('tema')) localStorage.setItem('tema', {json.dumps(tema)});"
        inicio += f"localStorage.setItem('simUsuario', {json.dumps(json.dumps(usuario))});" if usuario else "localStorage.removeItem('simUsuario');"
        if vacio:
            inicio += "localStorage.setItem('simVacio','1');"
        ctx.add_init_script(inicio)
        ctx.add_init_script(_js('script-falso.js'))
        p = ctx.new_page()
        p.set_default_timeout(8000)
        p.on('pageerror', lambda e: self.errores.append(f'{e}'))
        p.on('console', lambda m: m.type == 'error' and 'Failed to load resource' not in m.text
             and 'net::' not in m.text and self.errores.append(m.text))
        p.on('dialog', lambda d: d.accept())
        return p

    def setUp(self):
        self.errores = []
        self.prohibidos = []
        self.sin_clima = False

    def tearDown(self):
        self.assertEqual(self.errores, [], 'La página tuvo errores de JavaScript')
        self.assertEqual(self.prohibidos, [], 'El portal intentó conectarse a Firebase o al Apps Script reales')

    def ir(self, p, hash_, espera='#panel-main'):
        p.goto(self.base + hash_)
        p.wait_for_selector(espera)
        p.wait_for_timeout(400)

    # ---------- pruebas ----------

    def test_ingreso(self):
        p = self.abrir(usuario=None)
        p.goto(self.base)
        p.wait_for_selector('[data-form=login]')
        p.fill('[data-form=login] [name=usuario]', 'rojo.g')
        p.fill('[data-form=login] [name=clave]', 'equivocada')
        p.click('[data-form=login] [type=submit]')
        self.assertIn('incorrectos', p.inner_text('[data-form=login] .error'))
        p.fill('[data-form=login] [name=usuario]', 'rojo.g')
        p.fill('[data-form=login] [name=clave]', '123456')
        p.click('[data-form=login] [type=submit]')
        # Un operario entra directo a las OT de su cuadrilla
        p.wait_for_selector('text=0012-11-26')
        self.assertNotIn('0013-11-26', p.inner_text('body'), 'El operario ve OT de otra cuadrilla')
        self.assertEqual(p.locator('.panel-nav').count(), 0, 'El operario no debe ver el panel de supervisor')

    def test_todas_las_secciones_abren(self):
        p = self.abrir()
        for s in SECCIONES:
            with self.subTest(seccion=s):
                self.ir(p, f'#/sup/{s}')
                texto = p.inner_text('#panel-main')
                self.assertNotIn('Sin acceso', texto)
                self.assertNotIn('Cargando…', texto)
                self.assertGreater(len(texto.strip()), 20)
        self.assertEqual(p.locator('a[href="#/sup/demo"]').count(), 0, 'Datos de demostración no debe estar en el portal real')

    def _cargar_francos(self, p):
        """Pone en el simulador dos meses de la planilla de licencias (datos inventados)."""
        datos = (SIM / 'francos-demo.json').read_text(encoding='utf-8')
        p.evaluate('d => { window.__DB.francos = JSON.parse(d); window.__emitir(); }', datos)

    def test_licencias_y_francos(self):
        p = self.abrir()
        self.ir(p, '#/sup/inicio')
        self._cargar_francos(p)
        self.ir(p, '#/sup/francos/2027-03', '.fr-grilla')
        texto = p.inner_text('#panel-main')
        self.assertIn('Acosta, Mario', texto)
        self.assertIn('Días de licencia anual', texto)
        self.assertEqual(p.locator('.fr-grilla tbody tr:not(.fr-sep)').count(), 8)
        self.assertEqual(p.locator('.fr-grilla tr.fr-sep').count(), 2, 'una separación entre cada grupo')
        self.assertEqual(p.locator('.fr-grilla thead .fr-fer').count(), 4, 'feriados 23 y 24 en las dos filas de cabecera')
        m = lambda ag: p.evaluate(f"window.__DB.francos['2027-03'].m['{ag}']")
        # Franco el 2 de Esquivel
        p.click('[data-fr-tipo=F]')
        p.click('td.fr-c[data-ag="esquivel-juan"][data-d="2"]')
        p.wait_for_timeout(100)
        self.assertEqual(m('esquivel-juan')[1], 'F')
        # 63o del 4 al 6 de Díaz, arrastrando con el mouse
        p.click('[data-fr-tipo=P]')
        a = p.locator('td.fr-c[data-ag="diaz-pedro"][data-d="4"]').bounding_box()
        b = p.locator('td.fr-c[data-ag="diaz-pedro"][data-d="6"]').bounding_box()
        p.mouse.move(a['x'] + 5, a['y'] + 5); p.mouse.down()
        p.mouse.move(a['x'] + 30, a['y'] + 5); p.mouse.move(b['x'] + 5, b['y'] + 5); p.mouse.up()
        p.wait_for_timeout(100)
        self.assertEqual(m('diaz-pedro')[2:7], '.PPP.')
        # Tocar de nuevo lo mismo lo borra
        p.click('td.fr-c[data-ag="diaz-pedro"][data-d="5"]')
        p.wait_for_timeout(100)
        self.assertEqual(m('diaz-pedro')[2:7], '.P.P.')
        # En un feriado no se carga
        p.click('td.fr-c[data-ag="acosta-mario"][data-d="23"]')
        p.wait_for_timeout(100)
        self.assertEqual(m('acosta-mario')[22], '.')
        # Feriado nuevo el 10
        p.click('[data-fr-tipo=FER]')
        p.click('[data-fr-fer="10"]')
        p.wait_for_timeout(100)
        self.assertEqual(p.evaluate("window.__DB.francos['2027-03'].fer")[9], 'F')
        # Queda en el registro de actividad
        acciones = p.evaluate("Object.values(window.__DB.registro || {}).map(r => r.accion + ' · ' + r.detalle)")
        self.assertTrue(any('Permiso 63 "o" · Díaz, Pedro · 4 al 6 de Marzo 27' in a for a in acciones), acciones)
        self.assertTrue(any(a.startswith('Feriados cambiados') for a in acciones), acciones)
        # Descargas propias (no las genéricas de las tablas)
        self.assertEqual(p.locator('.fr-caja').locator('xpath=preceding-sibling::div[contains(@class,"tabla-excel")]').count(), 0)
        for boton, ext in (('pdf-mes', '.pdf'), ('pdf-anio', '.pdf'), ('excel', '.xlsx')):
            with p.expect_download() as bajada:
                p.click(f'[data-fr-bajar={boton}]')
            self.assertTrue(bajada.value.suggested_filename.endswith(ext), bajada.value.suggested_filename)
            with open(bajada.value.path(), 'rb') as fh:
                self.assertGreater(len(fh.read()), 2000)
        # Cambio de mes
        p.select_option('[data-fr-mes]', '2027-04')
        p.wait_for_function("location.hash.endsWith('/francos/2027-04')")
        p.wait_for_selector('td.fr-c[data-ag="benitez-luis"][data-d="1"][style]')
        self.assertIn('Abril 27', p.inner_text('[data-fr-mes] option:checked'))

    def test_licencias_y_francos_permisos(self):
        p = self.abrir(usuario={'uid': 'uS2', 'email': 'funes.c@cuadrillas.app'})
        self.ir(p, '#/sup/inicio')
        self._cargar_francos(p)
        self.assertEqual(p.locator('a[href="#/sup/francos"]').count(), 0, 'sin el permiso no aparece en el menú')
        self.ir(p, '#/sup/francos')
        self.assertIn('Sin acceso', p.inner_text('#panel-main'))
        # Solo ver: la grilla sin herramientas de carga
        p.evaluate("window.__DB.usuarios.uS2.permisos = { habilitados: ['francos'] }; window.__emitir();")
        self.ir(p, '#/sup/francos/2027-03', '.fr-grilla')
        self.assertEqual(p.locator('[data-fr-tipo]').count(), 0)
        antes = p.evaluate("window.__DB.francos['2027-03'].m['esquivel-juan']")
        p.click('td.fr-c[data-ag="esquivel-juan"][data-d="2"]')
        p.wait_for_timeout(100)
        self.assertEqual(p.evaluate("window.__DB.francos['2027-03'].m['esquivel-juan']"), antes)
        # Cargar: por ahora solo el administrador, aunque tenga el permiso habilitado
        p.evaluate("window.__DB.usuarios.uS2.permisos = { habilitados: ['francosCargar'] }; window.__emitir();")
        self.ir(p, '#/sup/francos/2027-04', '.fr-grilla')
        self.assertEqual(p.locator('[data-fr-tipo]').count(), 0)
        # El botón Actualizar está para todos los que ven la sección
        self.assertEqual(p.locator('[data-fr-actualizar]').count(), 1)

    def test_abrir_una_ot(self):
        p = self.abrir()
        self.ir(p, '#/ot/ot1', '.ot-items, main, #app')
        p.wait_for_selector('text=0012-11-26')
        self.assertGreater(len(p.inner_text('body')), 100)

    def test_remito_emitir_y_anular(self):
        p = self.abrir()
        self.ir(p, '#/sup/remito', '[data-form=remito-nuevo]')
        # El remito no tiene tipo: se elige el destinatario de la base
        self.assertEqual(p.locator('.rem-tipos').count(), 0)
        p.fill('[data-rn-dest-buscar]', 'persona de')
        p.wait_for_timeout(200)
        p.click('[data-accion=rn-dest]')
        p.wait_for_selector('.rem-dest-elegido')
        self.assertEqual(p.input_value('[data-rn="destino.ubic"]'), 'RAT - Córdoba / Cap. Godoy')
        p.fill('[data-rn-buscar]', 'chapa')
        p.wait_for_timeout(300)
        p.locator('.rem-res button').first.click()
        self.assertEqual(p.locator('.rem-items tbody tr').count(), 1)
        # Sin stock suficiente no deja emitir
        campo = p.locator('[data-rn-q]').first
        campo.fill('999999'); campo.dispatch_event('change'); p.wait_for_timeout(150)
        self.assertTrue(p.locator('[data-accion=rn-emitir]').is_disabled())
        campo.fill('3'); campo.dispatch_event('change'); p.wait_for_timeout(150)
        with p.expect_download(timeout=30000) as descarga:
            p.click('[data-accion=rn-emitir]')
        self.assertTrue(descarga.value.suggested_filename.lower().endswith('.pdf'))
        p.wait_for_selector('[data-accion=rem-anular]')
        llamada = p.evaluate('window.__llamadas[0]')
        self.assertEqual(llamada['op'], 'emitir')
        self.assertEqual(llamada['remito']['tipo'], 'entrega')
        self.assertEqual(llamada['remito']['destino']['tel'], '351-000-0001')
        self.assertEqual(llamada['remito']['items'][0]['q'], 3)
        # Anular pide motivo
        p.click('[data-accion=rem-anular]')
        p.click('[data-accion=rem-anular-ok]')
        p.wait_for_timeout(200)
        self.assertEqual(len(p.evaluate('window.__llamadas')), 1, 'Anuló sin motivo')
        p.fill('[data-rem-motivo]', 'Prueba automática')
        p.click('[data-accion=rem-anular-ok]')
        p.wait_for_timeout(600)
        estados = p.evaluate("Object.values(window.__DB.remitos).map(r => r.estado)")
        self.assertIn('anulado', estados)

    def test_destinatarios_y_remito_al_laboratorio(self):
        # La base de destinatarios: alta de uno nuevo y, al elegir el laboratorio, las herramientas quedan "En laboratorio"
        p = self.abrir()
        self.ir(p, '#/sup/destinatarios', '.tabla')
        self.assertGreaterEqual(p.locator('.tabla tbody tr').count(), 5)
        p.click('[data-accion=dest-nuevo] >> nth=0')
        p.wait_for_selector('[data-form=destinatario]')
        p.fill('[data-form=destinatario] [name=senor]', 'Sector Nuevo de Prueba')
        p.fill('[data-form=destinatario] [name=tel]', '351-999')
        p.click('[data-form=destinatario] [type=submit]')
        p.wait_for_timeout(400)
        nombres = p.evaluate("Object.values(window.__DB.destinatarios).map(d => d.senor)")
        self.assertIn('Sector Nuevo de Prueba', nombres)
        self.ir(p, '#/sup/remito', '[data-form=remito-nuevo]')
        p.fill('[data-rn-dest-buscar]', 'laboratorio')
        p.wait_for_timeout(200)
        p.click('[data-accion=rn-dest]')
        self.assertEqual(p.input_value('[data-rn="destino.ubic"]'), 'LABORATORIO / UNC')

    def test_alta_de_usuario_pasa_por_el_apps_script(self):
        # En el portal real la cuenta la crea el Apps Script: el navegador no crea cuentas
        p = self.abrir()
        self.ir(p, '#/sup/usuarios', '[data-form=usuario]')
        p.fill('[data-form=usuario] [name=nombre]', 'Persona Nueva')
        p.fill('[data-form=usuario] [name=usuario]', 'nueva.p')
        p.fill('[data-form=usuario] [name=clave]', 'clave123')
        p.select_option('[data-form=usuario] [name=rol]', 'operario')
        p.fill('[data-form=usuario] [name=cuadrilla]', 'Cuadrilla 1')
        p.click('[data-form=usuario] [type=submit]')
        p.wait_for_selector('text=Persona Nueva')
        llamada = p.evaluate('window.__llamadas[0]')
        self.assertEqual((llamada['action'], llamada['op'], llamada['usuario'], llamada['rol']), ('adminUsuario', 'crear', 'nueva.p', 'operario'))
        self.assertIn('idToken', llamada)

    def test_registro_de_errores(self):
        # Un error en la página de un usuario queda anotado con su usuario, la pantalla y la versión
        p = self.abrir(usuario={'uid': 'uS2', 'email': 'funes.c@cuadrillas.app'})
        self.ir(p, '#/sup/ots')
        p.evaluate("setTimeout(() => { throw new Error('falla de prueba del registro') })")
        p.evaluate("setTimeout(() => { throw new Error('falla de prueba del registro') })")   # repetido: se anota una vez
        p.wait_for_function("Object.values(window.__DB.errores || {}).length > 0", timeout=5000)
        p.wait_for_timeout(300)
        errores = p.evaluate("Object.values(window.__DB.errores)")
        self.errores.clear()   # los errores de la página los provocó la prueba a propósito
        self.assertEqual(len(errores), 1)
        e = errores[0]
        self.assertIn('falla de prueba del registro', e['mensaje'])
        self.assertEqual((e['uid'], e['origen'], e['pantalla']), ('uS2', 'página', '#/sup/ots'))
        self.assertRegex(e['version'], r'^\d+\.\d+\.\d+$')
        # Un supervisor no ve la pantalla de errores; el administrador sí, con el error en la lista
        self.assertEqual(p.locator('a[href="#/sup/errores"]').count(), 0)
        dueno = self.abrir()
        self.ir(dueno, '#/sup/errores', '[data-errores]')
        dueno.evaluate("e => { window.__DB.errores = { x1: { ...e, fecha: new Date().toISOString() } } }", e)
        dueno.click('[data-accion=err-actualizar]')
        dueno.wait_for_selector('[data-errores] table')
        self.assertIn('falla de prueba del registro', dueno.inner_text('[data-errores]'))
        dueno.click('[data-accion=err-borrar]')
        dueno.wait_for_selector('text=No hay errores registrados')

    def test_panel_tecnico(self):
        # Al entrar, cada usuario queda anotado con su versión; el panel técnico lo muestra (solo al administrador)
        sup = self.abrir(usuario={'uid': 'uS2', 'email': 'funes.c@cuadrillas.app'})
        self.ir(sup, '#/sup/ots')
        sup.wait_for_function("window.__DB.conexiones && window.__DB.conexiones.uS2")
        con = sup.evaluate("window.__DB.conexiones.uS2")
        self.assertRegex(con['version'], r'^\d+\.\d+\.\d+$')
        self.assertEqual(sup.locator('a[href="#/sup/tecnico"]').count(), 0)
        self.ir(sup, '#/sup/tecnico')
        self.assertNotIn('Panel técnico', sup.inner_text('#panel-main'))
        dueno = self.abrir()
        self.ir(dueno, '#/sup/tecnico', '[data-tecnico] h2')
        dueno.evaluate("v => { window.__DB.conexiones = { uS2: { nombre: 'Supervisor viejo', rol: 'supervisor', version: '1.0.0', navegador: 'Android · Chrome 130', fecha: new Date().toISOString() } } }", None)
        dueno.click('[data-accion=tec-actualizar]')
        dueno.wait_for_selector('text=Supervisor viejo')
        texto = dueno.inner_text('[data-tecnico]')
        self.assertIn('0 de 1 usuarios', texto)
        self.assertIn('Errores', texto)
        self.assertIn('PanelTecnico.gs', texto)   # sin estado del Apps Script todavía

    def test_flujo_de_la_informacion(self):
        # Oculto para los demás supervisores hasta que se les habilite
        sup = self.abrir(usuario={'uid': 'uS2', 'email': 'funes.c@cuadrillas.app'})
        self.ir(sup, '#/sup/g-config')
        self.assertEqual(sup.locator('a[href="#/sup/flujo"]').count(), 0)
        self.ir(sup, '#/sup/flujo')
        self.assertIn('no tiene acceso', sup.inner_text('#panel-main'))
        # Administrador: lo ve, y una línea se ilumina cuando llega un cambio
        p = self.abrir()
        self.ir(p, '#/sup/inicio')
        p.evaluate("""() => { const D = window.__DB, hace = h => new Date(Date.now() - h * 3600000).toISOString();
          D.portal.termografia.actualizado = hace(2); D.portal.vehiculos.actualizado = hace(80);
          D.tecnico.estado = { fecha: hace(0.5), disparadores: ['podaAppSincronizar', 'portalSincronizar'], copia: { fecha: '2026-12-22', total: 3786 } }; }""")
        p.evaluate("location.hash = '#/sup/flujo'")
        p.wait_for_selector('[data-camino="2"].con-ida')
        self.assertEqual(p.locator('[data-camino="3"].con-ida').count(), 0, 'más de 24 h: apagada')
        self.assertIn('hace 2 h', p.text_content('[data-pantalla="2"]'))
        self.assertIn('3786', p.text_content('[data-fl-docs]'))
        self.assertIn('22/12/2026', p.inner_text('.fl-pie'))
        self.assertEqual(p.locator('.fl-linea.nuevo').count(), 0)
        p.evaluate("window.__DB.portal.vehiculos.actualizado = new Date().toISOString(); window.__emitir()")
        p.wait_for_selector('[data-camino="3"].nuevo')
        self.assertIn('Listado de vehículos RAT', p.inner_text('[data-fl-ultimo]'))
        # Alertas: al inventario le falta la tarea automática; los demás se apoyan en el consumo (viejo: sin información)
        self.assertEqual(p.get_attribute('[data-caja-script="3"]', 'data-salud'), 'falla')
        self.assertIn('invSincronizar', p.inner_text('[data-fl-alerta]'))
        p.evaluate("window.__DB.tecnico.estado.disparadores.push('invSincronizar'); window.__DB.tecnico.consumo.fecha = new Date().toISOString(); window.__emitir()")
        p.wait_for_selector('[data-caja-script="3"][data-salud=ok]')
        self.assertEqual(p.get_attribute('[data-caja-script="2"]', 'data-salud'), 'ok')   # 2 fallas en 288 corridas: no es para avisar
        # Detalle de una planilla, con el mouse y con el teclado
        p.click('[data-planilla="4"]')
        det = p.inner_text('[data-fl-detalle]')
        self.assertIn('podaAppSincronizar', det)
        self.assertIn('certifican los inspectores', det)
        self.assertEqual(p.get_attribute('[data-fl-detalle] a[target=_blank]', 'href'), 'https://docs.google.com/a')
        self.assertEqual(p.locator('.fl-linea.elegido').count(), 3)
        p.click('[data-fl=cerrar]')
        self.assertFalse(p.is_visible('[data-fl-detalle]'))
        p.keyboard.press('Enter')
        self.assertTrue(p.is_visible('[data-fl-detalle]'))
        # Lo que va directo al portal, sin Firebase
        p.click('[data-planilla="9"]')
        det = p.inner_text('[data-fl-detalle]')
        self.assertIn('Tablero Licencias - Scripts', det)
        self.assertIn('Ver Ubicación de cuadrillas', det)
        self.assertEqual(p.locator('.fl-linea.elegido').count(), 3)
        p.click('[data-planilla="11"]')
        self.assertEqual(p.locator('.fl-linea.elegido').count(), 1)
        self.assertEqual(p.locator('[data-destino="2"].elegido').count(), 1)
        if CAPTURA:
            p.locator('.flujo').screenshot(path=CAPTURA)
        p.click('[data-fl=pausa]')
        self.assertEqual(p.locator('.flujo.pausado').count(), 1)
        self.assertEqual(p.locator('[data-fl=ejemplo]').count(), 0, 'el ejemplo es solo del portal de prueba')

    def test_ubicacion_de_cuadrillas(self):
        sup = self.abrir(usuario={'uid': 'uS2', 'email': 'funes.c@cuadrillas.app'})
        self.ir(sup, '#/sup/ubicacion')
        self.assertIn('no tiene acceso', sup.inner_text('#panel-main'))
        p = self.abrir()
        self.ir(p, '#/sup/ubicacion')
        p.wait_for_selector('.vacio')   # la única licencia guardada es de ayer: no se muestra
        self.assertNotIn('López', p.inner_text('#panel-main'))
        p.click('[data-ub-actualizar]')
        p.wait_for_selector('.ub-tarjeta')
        self.assertEqual(p.locator('.ub-tarjeta').count(), 1)
        self.assertIn('López', p.inner_text('.ub-tarjeta'))
        self.assertIn('66 kV Este – Oeste', p.inner_text('.ub-tarjeta'))
        self.assertNotIn('Norte – Sur', p.inner_text('#panel-main'))
        # En el Inicio se ve lo mismo, sin volver a pedirlo; sin el permiso no aparece
        self.ir(p, '#/sup/inicio')
        p.wait_for_selector('[data-ub-inicio] .ub-tarjeta')
        p.click('[data-ub-inicio] [data-ub-actualizar]')
        p.wait_for_selector('[data-ub-inicio] .ub-tarjeta')
        self.ir(sup, '#/sup/inicio')
        self.assertEqual(sup.locator('[data-ub-inicio]').count(), 0)

    def test_clima_sobre_las_lineas(self):
        sup = self.abrir(usuario={'uid': 'uS2', 'email': 'funes.c@cuadrillas.app'})
        self.ir(sup, '#/sup/clima')
        self.assertIn('no tiene acceso', sup.inner_text('#panel-main'))
        p = self.abrir()
        self.ir(p, '#/sup/clima')
        p.wait_for_selector('[data-cl-linea]')
        self.assertIn('Toda la red', p.inner_text('.cl-izq'))
        # Tocar una línea de la lista muestra sus datos; cerrar vuelve al resumen
        nombre = p.inner_text('[data-cl-linea] span')
        p.click('[data-cl-linea]')
        self.assertEqual(p.inner_text('.cl-cab h2'), nombre)
        self.assertIn('Ráfaga máxima', p.inner_text('.cl-viene'))
        p.click('[data-cl-cerrar]')
        # Cambiar la hora y la capa
        antes = p.inner_text('[data-cl-hora]')
        p.locator('[data-cl-rango]').press('ArrowRight')
        self.assertNotEqual(p.inner_text('[data-cl-hora]'), antes)
        p.click('[data-cl-capa=tmp]')
        self.assertEqual(p.get_attribute('[data-cl-capa=tmp]', 'aria-pressed'), 'true')
        self.assertIn('°', p.inner_text('[data-cl-linea] b'))
        # Rayos: prendidos en la computadora; tocar una línea de la lista dice cuántos tuvo cerca
        p.locator('[data-cl-rango]').press('Home')
        p.wait_for_selector('[data-cl-rayos-lista] [data-cl-linea]')
        self.assertIn('descargas en 15 min', p.inner_text('[data-cl-rayos-estado]'))
        p.click('[data-cl-rayos-lista] [data-cl-linea]')
        self.assertIn('a menos de 10 km', p.inner_text('[data-cl-rayos-linea]'))
        p.locator('[data-cl-rango]').press('ArrowRight')   # en otra hora no se muestran
        self.assertIn('hora actual', p.inner_text('[data-cl-rayos-estado]'))
        self.assertEqual(p.locator('[data-cl-rayos-lista] [data-cl-linea]').count(), 0)
        # La distancia y el tiempo se cambian en Opciones y el mapa los usa
        self.ir(p, '#/sup/opciones')
        p.fill('[data-form=ajustes-rayos] [name=km]', '5')
        p.fill('[data-form=ajustes-rayos] [name=min]', '10')
        p.click('[data-form=ajustes-rayos] [type=submit]')
        p.wait_for_selector('.toast-ok')
        self.ir(p, '#/sup/clima')
        p.wait_for_selector('[data-cl-rayos-lista] [data-cl-linea]')
        self.assertIn('menos de 5 km, 10 min', p.inner_text('[data-cl-rayos-lista]'))
        p.uncheck('[data-cl-rayos]')
        self.assertEqual(p.inner_text('[data-cl-rayos-estado]'), '')
        cel = self.abrir(ancho=390, alto=844)
        self.ir(cel, '#/sup/clima')
        cel.wait_for_selector('[data-cl-linea]')
        self.assertFalse(cel.is_checked('[data-cl-rayos]'), 'En el celular arrancan apagados')
        p.click('[data-cl-play]')
        self.assertEqual(p.get_attribute('[data-cl-play]', 'aria-label'), 'Pausar')
        # Al volver usa el pronóstico guardado, aunque no haya conexión; sin nada guardado, avisa
        self.sin_clima = True
        p.reload()
        p.wait_for_selector('[data-cl-linea]')
        p.evaluate("localStorage.removeItem('climaProvincia')")
        p.reload()
        p.wait_for_selector('.cl-espera[role=alert] button')
        self.sin_clima = False
        p.click('.cl-espera button')
        p.wait_for_selector('[data-cl-linea]')

    def test_novedades(self):
        # Supervisor: la primera vez solo se anota la versión, sin aviso
        p = self.abrir()
        self.ir(p, '#/sup/ots')
        version = p.evaluate("localStorage.getItem('novedadesVistas')")
        self.assertRegex(version or '', r'^\d+\.\d+\.\d+$')
        self.assertEqual(p.locator('.aviso-novedades').count(), 0)
        # Simula que venía de una versión vieja: aparece el aviso una vez, "Ver" abre Novedades
        p.evaluate("localStorage.setItem('novedadesVistas', '1.0.0')")
        p.reload(); p.wait_for_selector('.aviso-novedades')
        self.assertIn(version, p.inner_text('.aviso-novedades'))
        self.assertGreater(p.locator('.panel-nav .punto-nuevo').count(), 0)
        p.click('.aviso-novedades [data-nov=ver]')
        p.wait_for_selector('.lista-novedades .novedad')
        self.assertIn('Panel técnico', p.inner_text('#panel-main'))      # el administrador ve lo técnico
        self.assertEqual(p.evaluate("localStorage.getItem('novedadesVistas')"), version)
        self.assertEqual(p.locator('.aviso-novedades').count(), 0)
        p.reload(); p.wait_for_selector('#panel-main'); p.wait_for_timeout(400)
        self.assertEqual(p.locator('.aviso-novedades').count(), 0, 'El aviso debe salir una sola vez')
        # Operario: pantalla suelta, sin lo de supervisores ni lo técnico
        o = self.abrir(usuario={'uid': 'uO1', 'email': 'rojo.g@cuadrillas.app'})
        o.goto(self.base); o.wait_for_selector('.pie-version .enlace-version')
        o.click('.pie-version .enlace-version')
        o.wait_for_selector('.lista-novedades .novedad')
        texto = o.inner_text('.lista-novedades')
        self.assertIn('Modo oscuro', texto)
        self.assertNotIn('Panel técnico', texto)
        self.assertNotIn('remitos', texto.lower())

    def test_editar_planilla_conserva_su_id(self):
        # Los permisos de cada supervisor apuntan al id de la planilla: editarla no lo tiene que cambiar
        p = self.abrir()
        self.ir(p, '#/sup/planillas', '[data-accion=pl-editar]')
        p.click('[data-accion=pl-editar][data-i="0"]')
        p.fill('[data-form=planilla] [name=nombre]', 'APP_Poda (editada)')
        p.click('[data-form=planilla] [type=submit]')
        p.wait_for_function("window.__DB.config.general.planillas[0].nombre === 'APP_Poda (editada)'")
        self.assertEqual(p.evaluate("window.__DB.config.general.planillas[0].id"), 'P1')

    def test_menu_privados(self):
        # El avance de poda lo hace un privado: va en su propio grupo, no dentro de Reclamos
        p = self.abrir()
        self.ir(p, '#/sup/avance')
        self.assertIn('Porcentaje de avance de poda', p.inner_text('.panel-nav [data-grupo=privados]'))
        self.assertNotIn('avance', p.inner_text('.panel-nav [data-grupo=reclamos]').lower())

    def test_inicio(self):
        # Al entrar, el supervisor ve la bienvenida, el pronóstico (sin recomendaciones) y los accesos según sus permisos
        p = self.abrir()
        p.goto(self.base); p.wait_for_selector('.inicio-hero')
        self.assertIn('#/sup/inicio', p.url)
        p.wait_for_selector('.clima-dia')
        clima = p.inner_text('#inicio-clima')
        self.assertIn('27°', clima)
        self.assertIn('tormenta eléctrica', clima)          # mañana: el pronóstico se muestra
        self.assertEqual(p.locator('.clima-rojo, .clima-aviso').count(), 0, 'sin recomendaciones para el trabajo')
        self.assertEqual(p.locator('.inicio-acceso').count(), 6)
        p.click('.inicio-acceso >> text=Emitir OT'); p.wait_for_url('**/#/sup/emitir')
        # Un supervisor sin el permiso de remitos no ve ese acceso
        s = self.abrir(usuario={'uid': 'uS2', 'email': 'funes.c@cuadrillas.app'})
        s.goto(self.base); s.wait_for_selector('.inicio-acceso')
        self.assertNotIn('Emitir remito', s.inner_text('.inicio-accesos'))

    def test_historial_vehiculo_en_columnas(self):
        # El historial de reparaciones se ve como la hoja del vehículo: una fila por intervención
        p = self.abrir()
        self.ir(p, '#/sup/vehiculos/C-397', '.tabla-rep')
        cab = p.locator('.tabla-rep th').all_inner_texts()
        self.assertEqual(cab[:5], ['N°', 'TURNO', 'FUERA DE SERVICIO', 'ENTREGADO', 'MOTIVO / TRABAJO REALIZADO'])
        filas = p.locator('.tabla-rep tbody tr')
        self.assertEqual(filas.count(), 3)
        self.assertIn('Tren delantero', filas.nth(0).inner_text())   # lo más nuevo arriba

    def test_excel(self):
        # Cada tabla tiene su botón Excel y baja un .xlsx de verdad con lo que se ve en pantalla
        p = self.abrir()
        self.ir(p, '#/sup/vehiculos', '.tabla-excel button')
        with p.expect_download(timeout=30000) as descarga:
            p.click('.tabla-excel [data-accion=excel]')
        d = descarga.value
        self.assertTrue(d.suggested_filename.endswith('.xlsx'))
        # La misma tabla también se puede bajar en PDF
        with p.expect_download(timeout=30000) as descarga_pdf:
            p.click('.tabla-excel [data-accion=pdf-tabla]')
        self.assertTrue(descarga_pdf.value.suggested_filename.endswith('.pdf'))
        self.assertEqual(Path(descarga_pdf.value.path()).read_bytes()[:5], b'%PDF-')
        contenido = Path(d.path()).read_bytes()
        self.assertEqual(contenido[:2], b'PK')
        try:
            import openpyxl
        except ImportError:
            return
        import io
        ws = openpyxl.load_workbook(io.BytesIO(contenido)).active
        filas = list(ws.iter_rows(values_only=True))
        self.assertGreater(len(filas), 1)
        self.assertEqual(len(filas) - 1, p.locator('.tabla-caja table tbody tr').first.locator('xpath=ancestor::tbody/tr').count())

    def test_buscador(self):
        p = self.abrir()
        self.ir(p, '#/sup/inicio', '.nav-buscar input')
        p.fill('.nav-buscar input', 'c-397')
        p.press('.nav-buscar input', 'Enter')
        p.wait_for_url('**/#/sup/buscar/**')
        p.wait_for_selector('.buscar-grupo')
        self.assertIn('C-397', p.inner_text('#panel-main'))
        p.click('.buscar-lista a >> text=C-397')
        p.wait_for_selector('.tabla-rep')
        # Sin acentos ni mayúsculas, y lo que no existe
        self.ir(p, '#/sup/buscar/aparejo', '.buscar-grupo')
        self.assertIn('Herramientas', p.inner_text('#panel-main'))
        self.ir(p, '#/sup/buscar/zzzz-no-existe', '.vacio')
        p.wait_for_function("document.querySelector('.vacio').innerText.includes('No se encontró')")

    def test_calendario(self):
        # El administrador ve sus recordatorios por mes, agrega uno que se repite y al hacerlo pasa a la semana siguiente
        p = self.abrir()
        self.ir(p, '#/sup/calendario', '.cal-grilla')
        hoy = p.get_attribute('.cal-elegido', 'data-cal-dia')
        p.click('[data-cal-mover="1"]')
        dia = p.get_attribute('.cal-elegido', 'data-cal-dia')
        self.assertEqual(dia[8:], '01'); self.assertGreater(dia, hoy)
        p.fill('.cal-nuevo [name=texto]', 'Repaso <b>semanal</b>')
        p.select_option('.cal-nuevo [name=repite]', 'semana')
        p.click('.cal-nuevo [type=submit]')
        p.wait_for_selector('.cal-elegido .cal-rec')
        self.assertIn('Repaso <b>semanal</b>', p.inner_text('.cal-elegido'))
        self.assertGreater(p.locator('.cal-dia:not(.cal-elegido) .cal-rec').count(), 2, 'se ven las próximas vueltas')
        self.assertEqual(p.input_value('.cal-nuevo [name=fecha]'), dia, 'después de agregar sigue en el día elegido')
        p.click('[data-cal-lista] [data-accion=rec-editar]')
        p.fill('.rec-editando [name=texto]', 'Repaso de los lunes'); p.click('.rec-editando [type=submit]')
        p.wait_for_selector('.cal-elegido >> text=Repaso de los lunes')
        p.click('[data-cal-lista] [data-accion=rec-hecho]')
        p.wait_for_function("d => Object.values(window.__DB['usuarios/" + DUENO['uid'] + "/recordatorios'])[0].fecha > d", arg=dia)
        self.assertEqual(p.locator('.cal-elegido .cal-rec').count(), 0)
        # Un supervisor no lo ve ni entra por la dirección, y su formulario de recordatorios sigue como siempre
        s = self.abrir(usuario={'uid': 'uS2', 'email': 'funes.c@cuadrillas.app'})
        self.ir(s, '#/sup/calendario')
        self.assertIn('Sin acceso', s.inner_text('#panel-main'))
        self.assertNotIn('Calendario', s.inner_text('.panel-nav'))
        self.ir(s, '#/sup/recordatorios', '.rec-form')
        self.assertEqual(s.locator('[name=repite]').count(), 0)

    def test_perfilado(self):
        # El administrador ve las líneas perfiladas, entra a una y abre un piquete con sus lecturas y curvas
        p = self.abrir()
        self.ir(p, '#/sup/perfilado', '[data-perf-linea]')
        self.assertIn('Perfilado de aisladores', p.inner_text('.panel-nav'))
        self.assertEqual(p.locator('[data-perf-linea]').count(), 2)
        p.fill('[data-perf-buscar]', 'reolin')
        p.wait_for_function("document.querySelectorAll('[data-perf-linea]').length === 1")
        p.fill('[data-perf-buscar]', '')
        p.click('[data-perf-linea="LAT_132_KV_E_T_ABASTO_E_T_MALVINAS"]')
        p.wait_for_selector('[data-perf-piq]')
        self.assertEqual(p.locator('[data-perf-piq]').all_inner_texts(), ['1', '12'])
        self.assertIn('Piquete 1 ·', p.inner_text('.perf-det'), 'abre con el primer piquete')
        self.assertEqual(p.locator('.perf-cadena').count(), 3)
        self.assertEqual(p.locator('.perf-ais.falta').count(), 3, 'el aislador 1 no tiene lectura en ninguna fase')
        p.click('[data-perf-piq="demo-p2"]')
        p.wait_for_selector('.perf-det >> text=Lado B · Malvinas')
        det = p.inner_text('.perf-det')
        self.assertIn('Lado A · Abasto', det); self.assertIn('flameo', det)
        self.assertEqual(p.locator('.perf-graf').count(), 2)
        self.assertEqual(p.locator('.perf-ais').count(), 18)
        # Informe PDF: de toda la línea (también con el botón PDF de la tabla) o de un piquete
        for sel, nombre in (('[data-perf-pdf=""]', 'MALVINAS 20'), ('.perf-det [data-perf-pdf]', 'Piquete 12'), ('.tabla-excel [data-accion=pdf-tabla]', 'MALVINAS 20')):
            with p.expect_download() as d:
                p.click(sel)
            self.assertIn(nombre, d.value.suggested_filename)
            self.assertEqual(Path(d.value.path()).read_bytes()[:5], b'%PDF-')
        # Elegir qué fases se ven en el gráfico (vale para los dos lados; las cadenas no cambian)
        curvas = lambda: p.locator('.perf-graf path[fill=none]').count()
        self.assertEqual(curvas(), 3)
        p.click('[data-perf-fase=F1_EXT]'); self.assertEqual(curvas(), 1)
        self.assertIn('no tiene lecturas de esa fase', p.locator('.perf-graf').nth(1).text_content())
        p.click('[data-perf-fase=F1_INT]'); self.assertEqual(curvas(), 2)
        p.click('[data-perf-fase=F1_EXT]'); p.click('[data-perf-fase=F1_INT]'); self.assertEqual(curvas(), 3, 'al sacar la última se ven todas')
        p.click('[data-perf-fase=F1_EXT]')
        p.click('[data-perf-piq="demo-p1"]'); self.assertEqual(curvas(), 1, 'se mantiene al cambiar de piquete')
        p.click('[data-perf-fase=""]'); self.assertEqual(curvas(), 3)
        self.assertEqual(p.locator('.perf-ais').count(), 15)
        self.assertNotIn('kV', det, 'las lecturas del perfilador no tienen unidad')
        # Un supervisor sin el permiso no la ve ni entra por la dirección; con el permiso, sí
        s = self.abrir(usuario={'uid': 'uS2', 'email': 'funes.c@cuadrillas.app'})
        self.ir(s, '#/sup/perfilado')
        self.assertIn('Sin acceso', s.inner_text('#panel-main'))
        self.assertNotIn('Perfilado de aisladores', s.inner_text('.panel-nav'))

    def test_permiso_app_perfilado(self):
        # El acceso a la app de perfilado es un permiso más, también para un operario; el campo viejo se toma y se borra al guardar
        p = self.abrir()
        self.ir(p, '#/sup/vehiculos', '.tabla-caja')
        p.evaluate("""() => { window.__DB.usuarios.opP = { nombre: 'Operario Prueba', usuario: 'op.prueba', rol: 'operario', cuadrilla: 'X', activo: true, perfilado: true };
          window.__DB.usuarios.empP = { nombre: 'Empresa Prueba', usuario: 'emp.prueba', rol: 'empresa', empresa: 'Demo', activo: true }; }""")
        self.ir(p, '#/sup/usuarios', '[data-accion=usr-permisos][data-uid=opP]')
        self.assertNotIn('Perfilado', p.locator('.tabla thead').first.inner_text())
        self.assertEqual(p.locator('[data-accion=usr-permisos][data-uid=empP]').count(), 0)
        p.click('[data-accion=usr-permisos][data-uid=opP]')
        casillas = p.locator('[data-form=usr-permisos] input[type=checkbox]')
        self.assertEqual(casillas.count(), 1); self.assertTrue(casillas.first.is_checked())
        if CAPTURA:
            p.screenshot(path=CAPTURA)
        p.click('[data-form=usr-permisos] [type=submit]')
        p.wait_for_selector('[data-form=usr-permisos]', state='detached')
        u = p.evaluate("window.__DB.usuarios.opP")
        self.assertEqual(u['permisos'], {'ocultos': [], 'planillasOcultas': [], 'habilitados': ['appPerfilado']}); self.assertNotIn('perfilado', u)
        p.click('[data-accion=usr-permisos][data-uid=opP]')
        p.uncheck('[data-form=usr-permisos] input[value=appPerfilado]'); p.click('[data-form=usr-permisos] [type=submit]')
        p.wait_for_selector('[data-form=usr-permisos]', state='detached')
        self.assertEqual(p.evaluate("window.__DB.usuarios.opP.permisos.habilitados"), [])
        # El supervisor tiene las dos casillas de perfilado en su grupo
        p.click('[data-accion=usr-permisos][data-uid=uS2]')
        g = p.locator('.grupos-permisos fieldset', has_text='Perfilado de aisladores')
        self.assertEqual(g.locator('input').count(), 2)

    def test_maquetas(self):
        # El administrador carga una maqueta (en dos archivos), la abre y ve una foto desde un equipo; los demás no la ven
        import base64
        jpg = base64.b64decode('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAA//EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AN//Z')
        foto = {'i': 0, 'n': 0, 'h': '10:00:00', 'v': 'DEMO_V.JPG', 't': 'DEMO_T.JPG', 'c': 'Viga <b>demo</b>', 'z': ['Pórtico demo'],
                'p': [-10, 0, 20], 'q': [0, 0, 8], 'F': 1, 'o': 'Nido en la viga.'}
        meta = {'nombre': 'E.T. DEMO <i>', 'fecha': '2027-01-05', 'nota': 'Datos inventados', 'base': [-30, 30, -20, 20], 'carteles': ['Pórtico demo'],
                'vistas': {'General': [[-40, 30, 40], [0, 2, 0]]}, 'fotos': [foto]}
        modelo = json.dumps({'E': [{'n': 'Pórtico demo', 'g': 'port', 'u': 0, 'v': 0, 'h': 8, 'txt': 'Inventado'}],
                             'P': [{'t': 'box', 'c': [0, 0, 8], 's': [20, 4, 2], 'm': 'viga', 'g': 'port', 'id': 0},
                                   {'t': 'cyl', 'a': [-9, 0, 0], 'b': [-9, 0, 8], 'r0': .4, 'r1': .3, 'm': 'horm', 'g': 'port', 'id': 0},
                                   {'t': 'ais', 'a': [0, 0, 7], 'b': [0, 0, 5], 'r': .2, 'm': 'porc', 'g': 'port', 'id': 0},
                                   {'t': 'hilo', 'a': [-9, 0, 7], 'b': [9, 0, 7], 'f': 1, 'g': 'cond', 'id': 0}]}).encode()

        def paquete(parte, conts):
            ix = json.dumps({'id': 'et-demo', 'parte': parte, 'de': 2, 'meta': meta,
                             'archivos': [{'k': k, 't': t, 'n': len(b)} for k, t, b in conts]}).encode()
            return {'name': f'demo_{parte}.maqueta', 'mimeType': 'application/octet-stream', 'buffer': b'MAQ1\n%010d\n' % len(ix) + ix + b''.join(b for *_, b in conts)}
        uno = paquete(1, [('modelo', 'json', modelo), ('suelo', 'jpg', jpg), ('mini', 'jpg', jpg)])
        dos = paquete(2, [('v000', 'jpg', jpg), ('t000', 'jpg', jpg + b'\0' * 1100000)])   # la segunda va en más de un pedazo
        p = self.abrir()
        self.ir(p, '#/sup/maquetas', '.vacio')
        p.set_input_files('[data-maq-cargar]', files=[uno])
        p.wait_for_selector('text=Falta cargar 1 archivo de 2')
        p.set_input_files('[data-maq-cargar]', files=[dos, uno])
        p.wait_for_function("Object.keys((window.__DB.maquetas['et-demo'] || {}).partes || {}).length === 2")
        p.wait_for_function("!document.querySelector('.maq-tarjeta').innerText.includes('Falta')")
        self.assertGreater(p.evaluate("Object.keys(window.__DB.maquetas_archivos).filter(k => k.includes('t000')).length"), 1)
        self.assertIn('E.T. DEMO <i>', p.inner_text('.maq-tarjeta'))
        p.click('.maq-tarjeta .btn-primario')
        m = p.frame_locator('.maq-marco')
        m.locator('#pines button').first.wait_for(state='attached', timeout=20000)
        self.assertEqual(m.locator('h1').inner_text(), 'E.T. DEMO <i>')
        m.locator('#pines button').first.evaluate('b => b.click()')
        m.locator('figure[data-estado=lista] #ft').wait_for()
        m.locator('figure[data-estado=lista] #fv').wait_for()
        self.assertEqual(m.locator('#ptit').inner_text(), 'Viga <b>demo</b>')
        self.assertIn('Nido', m.locator('#pobs').inner_text())
        m.locator('#pcer').click(); m.locator('#llena').click()
        self.assertIn('maq-llena', p.get_attribute('.maq-marco', 'class'))
        m.locator('#llena').click()
        self.ir(p, '#/sup/maquetas', '[data-maq-borrar]')
        p.click('[data-maq-borrar]')
        p.wait_for_function("!Object.keys(window.__DB.maquetas_archivos).length && !Object.keys(window.__DB.maquetas).length")
        # Sin el permiso no aparece en el menú ni se entra por la dirección; con el permiso se ve, pero no se carga
        s = self.abrir(usuario={'uid': 'uS2', 'email': 'funes.c@cuadrillas.app'})
        self.ir(s, '#/sup/maquetas')
        self.assertIn('Sin acceso', s.inner_text('#panel-main'))
        self.assertNotIn('Maquetas', s.inner_text('.panel-nav'))
        s.evaluate("window.__DB.usuarios.uS2.permisos = { habilitados: ['maquetas'] }; window.__emitir();")
        self.ir(s, '#/sup/maquetas', '.vacio')
        self.assertEqual(s.locator('[data-maq-cargar]').count(), 0)

    def test_recordatorio_para_otro_y_registro(self):
        # El administrador le manda un recordatorio a un operario (no a sí mismo)
        p = self.abrir()
        self.ir(p, '#/sup/recordatorios', '[data-rec-para]')
        p.fill('.rec-form [name=texto]', 'Llevar la pértiga a ensayo')
        p.click('[data-rec-para] summary')
        p.wait_for_selector('[data-rec-para-lista] input[value=uO1]')
        p.uncheck('[data-rec-para] input[value=yo]')
        p.check('[data-rec-para-lista] input[value=uO1]')
        self.assertIn('Gustavo Rojo', p.inner_text('[data-rec-para-resumen]'))
        p.click('.rec-form [type=submit]')
        p.wait_for_function("Object.values(window.__DB['usuarios/uO1/recordatorios'] || {}).length > 0")
        r = p.evaluate("Object.values(window.__DB['usuarios/uO1/recordatorios'])[0]")
        self.assertEqual(r['texto'], 'Llevar la pértiga a ensayo')
        self.assertEqual(r['de']['uid'], DUENO['uid'])
        self.assertFalse(p.evaluate(f"Object.keys(window.__DB['usuarios/{DUENO['uid']}/recordatorios'] || {{}}).length"), 'sin tildar "Yo" no se guarda para mí')
        # Queda en el registro de actividad
        self.ir(p, '#/sup/registro', '.tabla-reg')
        self.assertIn('Recordatorio enviado', p.inner_text('.tabla-reg'))
        self.assertIn('Gustavo Rojo', p.inner_text('.tabla-reg'))

    def test_informe_a_cargo_y_orden_avance(self):
        # Informe en PDF de lo que tiene una persona, y avance de poda ordenado de mayor a menor
        p = self.abrir()
        self.ir(p, '#/sup/cargo', '.cargo-grilla')
        self.assertGreaterEqual(p.locator('.kpi-color').count(), 3)
        p.click('.cargo-item >> nth=0')
        p.wait_for_selector('[data-accion=cargo-pdf]')
        with p.expect_download() as d:
            p.click('[data-accion=cargo-pdf]')
        self.assertTrue(d.value.suggested_filename.startswith('A cargo de '))
        with open(d.value.path(), 'rb') as f:
            self.assertEqual(f.read(5), b'%PDF-')
        self.ir(p, '#/sup/avance', '[data-avance-orden]')
        p.select_option('[data-avance-orden]', 'pct-mayor')
        p.wait_for_timeout(300)
        pcts = [int(x.strip('%')) for x in p.locator('.av-tabla td.av-pct').all_inner_texts()]
        self.assertEqual(pcts, sorted(pcts, reverse=True))

    def test_mensaje_para_todos(self):
        # El administrador escribe un mensaje y queda en el Inicio
        p = self.abrir()
        self.ir(p, '#/sup/inicio', '.inicio-hero')
        p.click('[data-accion=mensaje-editar]')
        p.fill('[data-form=mensaje] textarea', 'Mañana no hay salida de cuadrillas.')
        p.click('[data-form=mensaje] [type=submit]')
        p.wait_for_selector('.ini-mensaje')
        self.assertIn('Mañana no hay salida', p.inner_text('.ini-mensaje'))
        self.assertEqual(p.evaluate("window.__DB.avisos.mensaje.texto"), 'Mañana no hay salida de cuadrillas.')

    def test_aviso_de_version_nueva(self):
        # Si la versión publicada es más nueva que la abierta, aparece el aviso de Ctrl + F5
        p = self.abrir()
        self.ir(p, '#/sup/inicio', '.inicio-hero')
        self.assertEqual(p.locator('.aviso-version').count(), 0)
        q = self.abrir()
        def nueva(route):
            texto = route.fetch().text()
            route.fulfill(body=re.sub(r"VERSION_APP = '[\d.]+'", "VERSION_APP = '99.0.0'", texto), content_type='text/javascript')
        q.route(re.compile(r'.*/js/config\.js\?v=\d+'), nueva)
        self.ir(q, '#/sup/inicio', '.aviso-version')
        self.assertIn('Ctrl', q.inner_text('.aviso-version'))
        self.assertIn('99.0.0', q.inner_text('.aviso-version'))

    def test_remitos_en_una_sola_pantalla(self):
        # Un solo "Remitos" en el menú; adentro se elige entre los del portal y los históricos
        p = self.abrir()
        self.ir(p, '#/sup/remitosp', '.seg-remitos')
        textos = p.locator('.panel-nav a').all_inner_texts()
        self.assertEqual(len([t for t in textos if t.strip().startswith('Remitos')]), 1)
        self.assertNotIn('Remitos históricos', ' '.join(textos))
        p.click('.seg-remitos a:has-text("Históricos")')
        p.wait_for_selector('.seg-remitos .activo:has-text("Históricos")')
        self.assertIn('/sup/remitos', p.url)
        self.assertEqual(p.locator('.panel-nav a[aria-current="page"]').inner_text().strip()[:7], 'Remitos')

    def test_ayuda_actualizado_y_calidad(self):
        # "?" con la ayuda, la línea de "Actualizado" y la pantalla de calidad de datos
        p = self.abrir()
        self.ir(p, '#/sup/avance', '.btn-ayuda')
        p.click('.btn-ayuda')
        p.wait_for_selector('.ayuda-pantalla')
        self.assertIn('De dónde sale', p.inner_text('.ayuda-pantalla'))
        p.wait_for_selector('.actualizado')
        self.assertIn('APP_Poda', p.inner_text('.actualizado'))
        self.ir(p, '#/sup/calidad', '.cal-control')
        self.assertGreaterEqual(p.locator('.cal-control').count(), 3)
        self.assertIn('Calidad de datos', ' '.join(p.locator('.panel-nav a').all_inner_texts()))

    def test_tendencia_dt_y_consumo(self):
        # Gráfico del ΔT en la ficha de termografía y consumo del plan gratis en el panel técnico
        p = self.abrir()
        self.ir(p, '#/sup/termo/T3ea32bdf5ebb', '.grafico-dt')
        self.assertIn('Apoyo/vano 41', p.inner_text('.tarjeta:has(.grafico-dt)'))
        self.ir(p, '#/sup/tecnico', '.cons-fila')
        self.assertIn('podaAppSincronizar', p.inner_text('.tarjeta:has(.cons-fila)'))

    def test_menu_celular(self):
        # En el celular el menú está guardado: se abre con el botón de arriba y se cierra al elegir algo
        p = self.abrir(ancho=390, alto=844)
        self.ir(p, '#/sup/inicio', '.nav-movil')
        self.assertFalse(p.is_visible('.panel-nav a[href="#/sup/vehiculos"]') and p.evaluate("document.querySelector('.panel-nav').getBoundingClientRect().right > 10"))
        p.click('[data-accion=menu-movil]')
        p.wait_for_timeout(350)
        self.assertGreater(p.evaluate("document.querySelector('.panel-nav').getBoundingClientRect().right"), 200)
        p.click('.panel-nav a[href="#/sup/vehiculos"]')
        p.wait_for_selector('.tabla-caja')
        self.assertIn('Vehículos', p.inner_text('.nav-movil strong'))
        self.assertFalse(p.evaluate("document.querySelector('.panel').classList.contains('menu-abierto')"))

    def test_supervisor_sin_permiso_no_ve_remitos(self):
        p = self.abrir(usuario={'uid': 'uS2', 'email': 'funes.c@cuadrillas.app'})
        self.ir(p, '#/sup/g-herramientas', '.hub-grilla')
        tarjetas = p.locator('.hub-tarjeta strong').all_inner_texts()
        self.assertNotIn('Emitir remito', tarjetas)
        self.assertNotIn('Remitos históricos', tarjetas, 'Remitos históricos ahora se habilita uno por uno')
        self.ir(p, '#/sup/remito')
        self.assertIn('Sin acceso', p.inner_text('#panel-main'))

    def test_trabajos_tct(self):
        import base64
        p = self.abrir()
        self.ir(p, '#/sup/tct', '.tct-lista')
        texto = p.inner_text('#panel-main')
        self.assertIn('LÍNEA DEMO A', texto)
        self.assertNotIn('E.T. DEMO', texto, 'por defecto solo los pendientes')
        # Trabajo nuevo con una foto
        p.click('[data-tct=nuevo]')
        p.fill('[data-form=tct] [name=linea]', 'LÍNEA DEMO C')
        p.fill('[data-form=tct] [name=ubicacion]', 'Apoyo 45')
        p.fill('[data-form=tct] [name=descripcion]', 'Nido en ménsula fase superior')
        p.fill('[data-form=tct] [name=maps]', '-31.5, -64.2')
        png = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8z8DAwMDAxMDAwMDAAAANBgEBJ2bVUgAAAABJRU5ErkJggg==')
        p.set_input_files('[data-tct-fotos]', files=[{'name': 'foto.png', 'mimeType': 'image/png', 'buffer': png}])
        p.wait_for_selector('.tct-foto-form img')
        p.click('[data-form=tct] [type=submit]')
        p.wait_for_function("Object.values(window.__DB.tct).some(t => t.linea === 'LÍNEA DEMO C')")
        nuevo = p.evaluate("Object.values(window.__DB.tct).find(t => t.linea === 'LÍNEA DEMO C')")
        self.assertEqual(nuevo['tipo'], 'Nido', 'el tipo sale de la descripción')
        self.assertEqual(nuevo['estado'], 'pendiente')
        self.assertEqual(nuevo['maps'], 'https://www.google.com/maps?q=-31.5,-64.2')
        self.assertEqual(len(nuevo['fotos']), 1)
        self.assertEqual(len(p.evaluate('Object.keys(window.__DB.tct_fotos || {})')), 1)
        # La foto se ve al abrir la línea
        p.wait_for_selector('.tct-linea[open] .tct-foto img')
        # Marcar realizado: desaparece de los pendientes y queda en Realizados
        p.locator('.tct-linea[open] [data-tct=realizado]').first.click()
        p.wait_for_function("Object.values(window.__DB.tct).find(t => t.linea === 'LÍNEA DEMO C').estado === 'realizado'")
        p.select_option('[data-tct-filtro=estado]', 'realizado')
        p.wait_for_selector('.tct-lista >> text=LÍNEA DEMO C')   # la pantalla se entera un instante después que la base

    def test_trabajos_tct_permisos(self):
        p = self.abrir(usuario={'uid': 'uS2', 'email': 'funes.c@cuadrillas.app'})
        self.ir(p, '#/sup/tct', '.tct-lista')
        self.assertEqual(p.locator('[data-tct=nuevo]').count(), 0, 'ver sí, cargar no')
        self.assertEqual(p.locator('[data-tct=realizado]').count(), 0)
        p.evaluate("window.__DB.usuarios.uS2.permisos = { habilitados: ['tctCargar'] }; window.__emitir();")
        self.ir(p, '#/sup/tct', '.tct-lista')
        self.assertEqual(p.locator('[data-tct=nuevo]').count(), 1)
        self.assertEqual(p.locator('[data-tct=borrar]').count(), 0, 'borrar es solo del administrador')

    def test_tema_oscuro_se_recuerda(self):
        p = self.abrir()
        self.ir(p, '#/sup/ots')
        self.assertEqual(p.get_attribute('html', 'data-tema'), 'claro')
        p.click('.panel-tema')
        p.wait_for_timeout(200)
        self.assertEqual(p.get_attribute('html', 'data-tema'), 'oscuro')
        p.reload(); p.wait_for_selector('#panel-main')
        self.assertEqual(p.get_attribute('html', 'data-tema'), 'oscuro')

    def test_celular(self):
        p = self.abrir(ancho=390, alto=844)
        for s in ('ots', 'inv', 'remitosp', 'vehiculos'):
            with self.subTest(seccion=s):
                self.ir(p, f'#/sup/{s}')
                ancho = p.evaluate('document.documentElement.scrollWidth')
                self.assertLessEqual(ancho, 400, f'La pantalla {s} se sale de los costados en el celular')

    def test_entorno_de_prueba(self):
        p = self.abrir(vacio=True)
        p.goto(self.base + 'ot-cuadrillas-prueba/#/sup/demo')
        p.wait_for_selector('[data-accion=demo-cargar]')
        self.assertTrue(p.title().startswith('PRUEBA'))
        self.assertIn('es-prueba', p.get_attribute('html', 'class') or '')
        p.click('[data-accion=demo-cargar]')
        p.wait_for_function("Object.keys(window.__DB.reclamos || {}).length > 50", timeout=15000)
        p.wait_for_timeout(500)
        self.assertTrue(all(d.get('demo') for d in p.evaluate("Object.values(window.__DB.reclamos)")))
        p.click('[data-accion=demo-vaciar]')
        p.wait_for_function("!Object.keys(window.__DB.reclamos || {}).length", timeout=15000)
        self.assertIn('u-angelsridi27@gmail.com', p.evaluate('Object.keys(window.__DB.usuarios)'))


if __name__ == '__main__':
    unittest.main()
