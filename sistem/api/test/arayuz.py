"""Arayüz testi: gerçek uygulamalar (app/) yerel API'ye bağlı. Harita ve adres arama ağ istekleri sahte yanıtla döner.
Çalıştır: yerel API (8787) ve kökte `python3 -m http.server 8799` açıkken  python3 sistem/api/test/arayuz.py"""
import asyncio, json, re, subprocess, sys, time, urllib.request
from playwright.async_api import async_playwright

WEB = 'http://localhost:8799/app/'
API = 'http://127.0.0.1:8787'
LF = '/tmp/lf/node_modules/leaflet/dist/'
YER = {'Altunizade': (41.0222, 29.0436, 'Altunizade, Üsküdar'), 'Moda': (40.9867, 29.0273, 'Moda, Kadıköy'), 'Levent': (41.0786, 29.0110, 'Levent, Beşiktaş')}
hatalar, kontroller = [], 0

def ok(k, m):
    global kontroller
    kontroller += 1
    if not k: hatalar.append(m); print('  ✗', m)

def api(yol, govde=None, jeton=None, yontem=None):
    r = urllib.request.Request(API + yol, data=json.dumps(govde).encode() if govde is not None else None, method=yontem or ('POST' if govde is not None else 'GET'), headers={'content-type': 'application/json', **({'authorization': 'Bearer ' + jeton} if jeton else {})})
    try:
        with urllib.request.urlopen(r) as x: return json.loads(x.read())
    except urllib.error.HTTPError as e: return {'_hata': e.code, **json.loads(e.read() or b'{}')}

def sql(k): subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'kapi', '--local', '--command', k], cwd='sistem/api', capture_output=True)

def gir(tel, rol, ad):
    k = api('/giris/kod', {'telefon': tel})
    return api('/giris/dogrula', {'telefon': tel, 'kod': k['gelistirmeKodu'], 'rol': rol, 'ad': ad})

async def ag(pg):
    async def nom(route):
        q = route.request.url.split('q=')[-1]
        q = urllib.parse.unquote(q)
        sonuc = [{'display_name': v[2] + ', İstanbul', 'lat': str(v[0]), 'lon': str(v[1])} for k, v in YER.items() if k.lower() in q.lower()]
        await route.fulfill(status=200, content_type='application/json', body=json.dumps(sonuc), headers={'access-control-allow-origin': '*'})
    await pg.route('**/nominatim.openstreetmap.org/**', nom)
    await pg.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.js', lambda r: r.fulfill(path=LF + 'leaflet.js', content_type='application/javascript'))
    await pg.route('**/unpkg.com/leaflet@1.9.4/dist/leaflet.css', lambda r: r.fulfill(path=LF + 'leaflet.css', content_type='text/css'))
    await pg.route('**/basemaps.cartocdn.com/**', lambda r: r.fulfill(status=204))
    await pg.route('**/fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body=''))

async def adres_sec(pg, alan, ara):
    await pg.click('[data-adr=' + alan + ']')
    await pg.fill('#ara', ara)
    await pg.wait_for_selector('[data-sec="0"]', timeout=5000)
    await pg.click('[data-sec="0"]')

async def tasma(pg, ad):
    r = await pg.evaluate('''() => { const o = []; for (const e of document.querySelectorAll('#scr *')) { const s = getComputedStyle(e); if (s.display === 'none' || !e.offsetParent) continue;
        if (e.children.length === 0 && e.scrollWidth > e.clientWidth + 2 && s.overflow === 'visible' && !e.closest('.vlist,.chips,.qrow,.seg,.svc,.leaflet-container')) o.push(e.tagName + ':' + (e.textContent || '').slice(0, 30)) } return o.slice(0, 5) }''')
    ok(not r, ad + ' taşma: ' + str(r))

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        cx = await b.new_context(viewport={'width': 390, 'height': 844}, geolocation={'latitude': 41.0222, 'longitude': 29.0436}, permissions=['geolocation'])
        pg = await cx.new_page(); hatalar_js = []
        pg.on('pageerror', lambda e: hatalar_js.append(str(e)))
        await ag(pg)
        print('Müşteri: giriş')
        await pg.goto(WEB + 'musteri.html')
        tel = '053' + str(int(time.time()))[-8:]
        await pg.fill('#tel', tel); await pg.fill('#ad', 'Test Müşteri'); await pg.click('#kodiste')
        kod = await pg.text_content('.note.y b'); await pg.fill('#kod', kod); await pg.click('#dogrula')
        await pg.wait_for_selector('[data-adr=alis]')
        await pg.screenshot(path='/tmp/m1.png')
        print('Müşteri: adres ve fiyat')
        await adres_sec(pg, 'alis', 'Altunizade'); await adres_sec(pg, 'teslim', 'Levent')
        await pg.wait_for_timeout(1500); await pg.screenshot(path='/tmp/m2a.png')
        await pg.wait_for_selector('.vr', timeout=8000)
        ok(await pg.locator('[data-arac=bisiklet].off').count() == 1, 'bisiklet Boğaz için kapalı olmalı')
        await pg.click('[data-arac=motor]'); await pg.wait_for_timeout(300)
        await pg.click('[data-ov=gecis]'); await pg.click('[data-gecis=avr]'); await pg.wait_for_timeout(900)
        ok('Avrasya' in await pg.text_content('#scr'), 'Avrasya seçimi görünmeli')
        await tasma(pg, 'ana'); await pg.screenshot(path='/tmp/m2.png')
        await pg.click('[data-go=detay]'); await pg.fill('#aad', 'Selin'); await pg.fill('#atel', '05551112233')
        ok(await pg.is_disabled('#siparisVer'), 'yasaklı onayı olmadan sipariş düğmesi kapalı')
        await pg.click('[data-act=yasakli]'); await tasma(pg, 'detay'); await pg.screenshot(path='/tmp/m3.png')
        await pg.click('#siparisVer'); await pg.wait_for_selector('.pinbox', timeout=8000)
        ok('Kurye aranıyor' in await pg.text_content('#scr'), 'takipte kurye aranıyor')
        pin = re.sub(r'\D', '', await pg.text_content('.pinbox b'))
        sip = api('/siparis', jeton=json.loads(await pg.evaluate("localStorage.getItem('kapi-oturum')"))['jeton'])[0]
        ok(sip['gecis'] == 'avr', 'sipariş Avrasya ile açılmalı')
        print('Kurye: sunucudan kabul ve konum')
        k = gir('054' + str(int(time.time()))[-8:], 'kurye', 'Kurye Bir')
        api('/kurye/basvuru', {'arac': 'motor'}, k['jeton']); sql(f"UPDATE kurye SET basvuru='onayli' WHERE kullanici_id='{k['kullanici']['id']}'")
        ok(api('/siparis/' + sip['id'] + '/kabul', {}, k['jeton']).get('tamam'), 'kurye kabul')
        await pg.wait_for_function("document.querySelector('#scr').textContent.includes('Kurye alışa geliyor')", timeout=10000)
        ok(True, '')
        await pg.screenshot(path='/tmp/m4.png')
        print('Müşteri: adres değişikliği')
        await pg.click('[data-ov=adres]'); await pg.fill('#ara', 'Moda'); await pg.wait_for_selector('[data-sec="0"]'); await pg.click('[data-sec="0"]')
        await pg.wait_for_selector('#adresGonder', timeout=8000); await tasma(pg, 'adres'); await pg.screenshot(path='/tmp/m5.png')
        await pg.click('#adresGonder'); await pg.wait_for_timeout(800)
        ad = api('/siparis/' + sip['id'], jeton=k['jeton'])['adresDegisim']
        ok(ad and ad['durum'] == 'bekliyor', 'adres isteği kuryeye gitmeli')
        api('/siparis/' + sip['id'] + '/adres/' + ad['id'] + '/karar', {'onay': True}, k['jeton'])
        print('Teslim ve puan')
        import io
        def foto(tur):
            sinir = 'x1'; govde = ('--' + sinir + '\r\nContent-Disposition: form-data; name="tur"\r\n\r\n' + tur + '\r\n--' + sinir + '\r\nContent-Disposition: form-data; name="dosya"; filename="a.jpg"\r\nContent-Type: image/jpeg\r\n\r\n').encode() + b'\xff\xd8\xff\xd9' + ('\r\n--' + sinir + '--\r\n').encode()
            r = urllib.request.Request(API + '/siparis/' + sip['id'] + '/foto', data=govde, method='POST', headers={'content-type': 'multipart/form-data; boundary=' + sinir, 'authorization': 'Bearer ' + k['jeton']})
            return json.loads(urllib.request.urlopen(r).read())
        api('/siparis/' + sip['id'] + '/asama', {'asama': 'alista'}, k['jeton']); foto('alis'); api('/siparis/' + sip['id'] + '/asama', {'asama': 'alindi'}, k['jeton'])
        api('/siparis/' + sip['id'] + '/asama', {'asama': 'teslimde'}, k['jeton']); foto('teslim')
        r = api('/siparis/' + sip['id'] + '/teslim', {'pin': pin}, k['jeton']); ok(r.get('tamam'), 'PIN ile teslim ' + str(r))
        await pg.wait_for_selector('[data-puan="5"]', timeout=25000); await pg.click('[data-puan="5"]')
        await tasma(pg, 'teslim'); await pg.screenshot(path='/tmp/m6.png')
        ok(not hatalar_js, 'müşteri sayfa hataları: ' + str(hatalar_js[:3]))
        await b.close()
    print(f'\n{kontroller} kontrol, {len(hatalar)} hata.')
    sys.exit(1 if hatalar else 0)

import urllib.parse
asyncio.run(main())
