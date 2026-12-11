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
        sip = api('/siparis', jeton=json.loads(await pg.evaluate("localStorage.getItem('kapi-oturum-musteri')"))['jeton'])[0]
        ok(sip['gecis'] == 'avr', 'sipariş Avrasya ile açılmalı')
        print('Kurye: sunucudan kabul ve konum')
        k = gir('054' + str(int(time.time()))[-8:], 'kurye', 'Kurye Bir')
        api('/kurye/basvuru', {'arac': 'motor'}, k['jeton']); sql(f"UPDATE kurye SET basvuru='onayli' WHERE kullanici_id='{k['kullanici']['id']}'")
        ok(api('/siparis/' + sip['id'] + '/kabul', {}, k['jeton']).get('tamam'), 'kurye kabul')
        await pg.wait_for_function("document.querySelector('#scr').textContent.includes('Kurye alışa geliyor')", timeout=10000)
        ok(True, '')
        await pg.evaluate("document.querySelectorAll('.toast').forEach(t=>t.style.opacity=0)"); await pg.screenshot(path='/tmp/m4.png')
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

        ad0 = gir('057' + str(int(time.time()))[-8:], 'musteri', 'Bonus Yönetici'); sql(f"UPDATE kullanici SET rol='admin' WHERE id='{ad0['kullanici']['id']}'")
        api('/panel/bonus', {'ad': 'Hafta sonu 3 sefer', 'tur': 'sefer', 'hedef': 3, 'odul': 150, 'baslangic': int(time.time()*1000) - 1000}, ad0['jeton'])
        print('Kurye uygulaması: başvuru, çevrimiçi, iş, teslim')
        kp = await cx.new_page(); kp.on('pageerror', lambda e: hatalar_js.append('kurye: ' + str(e))); await ag(kp)
        await kp.goto(WEB + 'kurye.html'); ktel = '055' + str(int(time.time()))[-8:]
        await kp.fill('#tel', ktel); await kp.fill('#ad', 'Arayüz Kurye'); await kp.click('#kodiste')
        await kp.fill('#kod', await kp.text_content('.note.y b')); await kp.click('#dogrula')
        await kp.wait_for_selector('[data-arac=motor]'); await kp.click('[data-arac=motor]'); await kp.fill('#plaka', '34 ABC 12'); await kp.fill('#iban', 'TR330006100519786457841326'); await kp.click('#basvur')
        await kp.wait_for_selector('[data-belge]'); await tasma(kp, 'kurye belgeler'); await kp.screenshot(path='/tmp/k1.png')
        for t in await kp.eval_on_selector_all('[data-belge]', 'e=>e.map(x=>x.dataset.belge)'):
            async with kp.expect_file_chooser() as fc: await kp.click('[data-belge=' + t + ']')
            await (await fc.value).set_files(files=[{'name': 'b.jpg', 'mimeType': 'image/jpeg', 'buffer': open('/home/claude/kapi-prototip/og.png', 'rb').read()}])
            await kp.wait_for_timeout(500)
        kid = json.loads(await kp.evaluate("localStorage.getItem('kapi-oturum-kurye')"))['kullanici']['id']
        sql(f"UPDATE belge SET durum='onayli' WHERE kullanici_id='{kid}'"); sql(f"UPDATE kurye SET basvuru='onayli' WHERE kullanici_id='{kid}'")
        await kp.click('[data-act=yenile]'); await kp.wait_for_selector('[data-act=cevrimici]'); await kp.click('.ksheet [data-act=cevrimici]')
        mj = json.loads(await pg.evaluate("localStorage.getItem('kapi-oturum-musteri')"))['jeton']
        s2 = api('/siparis', {'alis': {'metin': 'Altunizade, Üsküdar', 'lat': 41.0222, 'lng': 29.0436}, 'teslim': {'metin': 'Moda, Kadıköy', 'lat': 40.9867, 'lng': 29.0273}, 'kg': 2, 'tur': 'Evrak', 'arac': 'motor', 'odeme': 'kart', 'yasakliYok': True}, mj)
        await kp.wait_for_selector('[data-kabul="' + s2['id'] + '"]', timeout=20000); await tasma(kp, 'kurye havuz'); await kp.evaluate("document.querySelectorAll('.toast').forEach(t=>t.style.opacity=0)"); await kp.screenshot(path='/tmp/k2.png')
        await kp.click('[data-kabul="' + s2['id'] + '"]'); await kp.wait_for_selector('[data-asama=alista]', timeout=8000)
        await kp.click('[data-asama=alista]'); await kp.wait_for_selector('[data-foto=alis]')
        async with kp.expect_file_chooser() as fc: await kp.click('[data-foto=alis]')
        await (await fc.value).set_files(files=[{'name': 'p.jpg', 'mimeType': 'image/jpeg', 'buffer': open('/home/claude/kapi-prototip/og.png', 'rb').read()}])
        await kp.wait_for_timeout(800); await kp.click('[data-asama=alindi]'); await kp.wait_for_selector('[data-asama=teslimde]'); await kp.click('[data-asama=teslimde]')
        await kp.wait_for_selector('[data-foto=teslim]')
        async with kp.expect_file_chooser() as fc: await kp.click('[data-foto=teslim]')
        await (await fc.value).set_files(files=[{'name': 't.jpg', 'mimeType': 'image/jpeg', 'buffer': open('/home/claude/kapi-prototip/og.png', 'rb').read()}])
        await kp.wait_for_timeout(800); await tasma(kp, 'kurye teslim'); await kp.screenshot(path='/tmp/k3.png')
        api('/siparis/' + s2['id'] + '/mesaj', {'metin': 'Kapı kodu 1234, numaram 05551234567'}, mj)
        await kp.click('[data-act=mesaj]'); await kp.wait_for_selector('#msjlist'); ok('[numara gizlendi]' in await kp.text_content('#msjlist'), 'kurye mesajı görür, numara gizli')
        await kp.click('[data-hazir="Kapıdayım"]'); await kp.click('#msjGonder'); await kp.wait_for_timeout(700); await kp.evaluate("document.querySelectorAll('.toast').forEach(t=>t.style.opacity=0)"); await kp.screenshot(path='/tmp/k5.png'); await kp.click('.foot [data-close], .shd [data-close]')
        await kp.fill('#pin', s2['pin']); await kp.click('#teslim'); await kp.wait_for_selector('[data-puan]', timeout=8000)
        ok('Teslim edildi' in await kp.text_content('#scr'), 'kurye teslim ekranı')
        await kp.click('[data-go=ana]'); await kp.click('[data-go=siparislerim]'); await kp.wait_for_selector('[data-sf=bitti]'); await kp.click('[data-sf=bitti]'); await kp.wait_for_function("document.querySelector('#scr').textContent.includes('Teslim edildi')", timeout=8000)
        ok('180 gün' in await kp.text_content('#scr'), 'siparişlerim 180 gün notu'); await tasma(kp, 'siparişlerim'); await kp.evaluate("document.querySelectorAll('.toast').forEach(t=>t.style.opacity=0)"); await kp.screenshot(path='/tmp/k6.png')
        await kp.click('[data-go=bonus]'); await kp.wait_for_function("!document.querySelector('#scr .spin')", timeout=8000); await tasma(kp, 'bonus'); await kp.evaluate("document.querySelectorAll('.toast').forEach(t=>t.style.opacity=0)"); await kp.screenshot(path='/tmp/k7.png')
        await kp.click('[data-go=cuzdan]'); await kp.wait_for_function("document.querySelector('#scr').textContent.includes('Alacağın')", timeout=8000)
        await tasma(kp, 'kurye kazanç'); await kp.screenshot(path='/tmp/k4.png')

        print('Panel')
        pp = await b.new_page(viewport={'width': 1280, 'height': 860}); pp.on('pageerror', lambda e: hatalar_js.append('panel: ' + str(e))); await ag(pp)
        a = gir('056' + str(int(time.time()))[-8:], 'musteri', 'Yönetici'); sql(f"UPDATE kullanici SET rol='admin' WHERE id='{a['kullanici']['id']}'"); a['kullanici']['rol'] = 'admin'
        await pp.goto(WEB + 'panel.html'); await pp.evaluate("o=>localStorage.setItem('kapi-oturum-panel',JSON.stringify(o))", a); await pp.reload()
        await pp.wait_for_selector('.kp'); await pp.screenshot(path='/tmp/p1.png')
        for sk in ['siparis', 'kurye', 'hasar', 'yol', 'kurallar', 'muhasebe']:
            await pp.click('[data-sek=' + sk + ']'); await pp.wait_for_selector('.pm h1'); await pp.wait_for_timeout(300)
        ok('dengede' in await pp.text_content('.pm'), 'panel muhasebe dengede')
        await pp.screenshot(path='/tmp/p2.png')
        await pp.click('[data-sek=siparis]'); await pp.wait_for_selector('tr.t'); await pp.click('tr.t'); await pp.wait_for_selector('.cek')
        ok('zincir sağlam' in await pp.text_content('.cek'), 'panel kara kutu zinciri'); await pp.screenshot(path='/tmp/p3.png')
        await pp.goto(WEB + 'panel.html'); await pp.wait_for_selector('.kp'); await pp.click('[data-sek=bonus]'); await pp.wait_for_selector('#bad')
        ok('Hafta sonu 3 sefer' in await pp.text_content('.pm'), 'panel bonus listesi')
        await pp.fill('#bad', 'Yağmur 2 sefer'); await pp.select_option('#btur', 'yagmur'); await pp.fill('#bhedef', '2'); await pp.fill('#bodul', '40')
        await pp.click('[data-act=bonusEkle]'); await pp.wait_for_function("document.querySelector('.pm').textContent.includes('Yağmur 2 sefer')")
        ok('Yağmurda sefer' in await pp.text_content('.pm'), 'panelden bonus açıldı'); await pp.screenshot(path='/tmp/p4.png')
        pp.once('dialog', lambda d: asyncio.ensure_future(d.accept()))
        n0 = await pp.locator('[data-bkapat]').count(); await pp.locator('[data-bkapat]').first.click()
        await pp.wait_for_function(f"document.querySelectorAll('[data-bkapat]').length=={n0-1}"); ok(True, 'panelden bonus kapatıldı')
        ok(not hatalar_js, 'sayfa hataları: ' + str(hatalar_js[:3]))
        await b.close()
    print(f'\n{kontroller} kontrol, {len(hatalar)} hata.')
    sys.exit(1 if hatalar else 0)

import urllib.parse
asyncio.run(main())
