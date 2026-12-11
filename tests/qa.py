"""KAPI prototipi tasarım kontrolü.

Her ekranı telefon (360 px) ve bilgisayar (1280 px) genişliğinde gezer ve şunları raporlar:
  - taşma: kapsayıcısının (uygulama ekranı ya da sayfa) dışına çıkan öğe
  - kesilen yazı: içeriği kutusuna sığmayan ve gizlenen öğe
  - çakışma: üst üste binen dokunulabilir öğeler (düğme, bağlantı, alan)
  - küçük dokunma alanı: telefonda 36 px'ten kısa düğme
  - sayfa hatası: JavaScript hatası
Kullanım: python3 tests/qa.py [klasör]   (varsayılan: deponun kökü)
"""
import asyncio, json, sys, pathlib
from playwright.async_api import async_playwright

ROOT = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else pathlib.Path(__file__).resolve().parent.parent)
URL = lambda f: ROOT.joinpath(f).resolve().as_uri()

CHECK = r"""(mobile)=>{
const out=[];const sc=document.querySelector('#scr');
const root=sc||document.body;const R=(sc||document.documentElement).getBoundingClientRect();
const right=sc?R.right:document.documentElement.clientWidth;
const vis=e=>{const s=getComputedStyle(e);if(s.visibility==='hidden'||s.display==='none'||+s.opacity===0)return false;const r=e.getBoundingClientRect();return r.width>0&&r.height>0};
const inScroll=e=>!!e.closest('.scroll,.chips,.tabs,.strip,.vlist,.qrow,.svc,.gstrip')||(e.closest('#nav')&&mobile);
const name=e=>(e.tagName.toLowerCase()+(e.id?'#'+e.id:'')+(typeof e.className==='string'&&e.className?'.'+e.className.trim().split(/\s+/).join('.'):'')+' "'+(e.textContent||e.value||'').trim().replace(/\s+/g,' ').slice(0,40)+'"');
const all=[...root.querySelectorAll('*')].filter(vis);
for(const e of all){const r=e.getBoundingClientRect();
 if(r.right>right+1&&!inScroll(e)&&!e.closest('svg'))out.push(['taşma',name(e),Math.round(r.right-right)+'px']);
 const s=getComputedStyle(e);
 if(['hidden','clip'].includes(s.overflowX)&&e.scrollWidth>e.clientWidth+2&&!e.matches('.body,.scr,.map,.photo,body,html,.phone,.sbody,.strip,.qrow,.svc,.mapw,.mstage,.ksheet,.chips,.ka,.gstrip')&&!e.closest('svg'))out.push(['kesilen yazı',name(e),e.scrollWidth-e.clientWidth+'px']);
 if(e.childElementCount===0&&e.textContent.trim().length>3&&r.width>0&&r.width<34&&r.height>(parseFloat(s.lineHeight)||parseFloat(s.fontSize)*1.3)*2.5&&!e.closest('svg')&&s.writingMode.indexOf('vertical')<0)out.push(['harf harf kırılan yazı',name(e),Math.round(r.width)+'px genişlik']);
 if(e.matches('button.go')&&r.height>58)out.push(['buton yazısı iki satıra taştı',name(e),Math.round(r.height)+'px']);
 if(s.textOverflow==='ellipsis'&&e.scrollWidth>e.clientWidth+1)out.push(['kesilen yazı',name(e),'...']);
}
const modal=e=>e.closest('.job,.sheet,.drawer,dialog,.login');
const clipOk=e=>{const r=e.getBoundingClientRect();let p=e.parentElement;while(p&&p!==document.body){const st=getComputedStyle(p);if(['auto','scroll','hidden'].includes(st.overflowY)){const q=p.getBoundingClientRect();if(r.top<q.top-1||r.bottom>q.bottom+1)return false}p=p.parentElement}return true};
const topModal=[...document.querySelectorAll('.job,.sheet,.drawer,dialog[open],.crash,.ovl')].filter(vis).pop();
const tap=all.filter(e=>e.matches('button,a,input:not([type=hidden]),select,textarea,label.chip,label.up')&&!e.closest('svg')&&clipOk(e)&&(!topModal||topModal.contains(e)));
for(let i=0;i<tap.length;i++){const a=tap[i].getBoundingClientRect();
 if(mobile&&tap[i].matches('button,select')&&a.height<36&&!tap[i].closest('.links2,.stars'))out.push(['küçük dokunma alanı',name(tap[i]),Math.round(a.height)+'px']);
 for(let j=i+1;j<tap.length;j++){if(tap[i].contains(tap[j])||tap[j].contains(tap[i]))continue;const b=tap[j].getBoundingClientRect();
  const w=Math.min(a.right,b.right)-Math.max(a.left,b.left),h=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top);
  if(w>4&&h>4){const top=document.elementFromPoint(Math.max(a.left,b.left)+w/2,Math.max(a.top,b.top)+h/2);
   if(top&&(top===tap[i]||top===tap[j]||tap[i].contains(top)||tap[j].contains(top)))out.push(['çakışma',name(tap[i])+' × '+name(tap[j]),Math.round(w)+'×'+Math.round(h)]);}}}
return out}"""

results = []

async def snap(pg, page, screen, mobile):
    issues = await pg.evaluate(CHECK, mobile)
    for k, what, extra in issues:
        results.append({"sayfa": page, "ekran": screen, "genişlik": "telefon" if mobile else "bilgisayar", "sorun": k, "öğe": what, "ayrıntı": extra})

async def scroll_all(pg, page, screen, mobile):
    """Uygulama ekranını aşağı kaydırarak her bölümü kontrol et."""
    h = await pg.evaluate("()=>{const b=document.querySelector('#scr .ovl .sbody')||document.querySelector('#scr .body')||document.querySelector('#scr .ksheet .sbody');return b?b.scrollHeight:0}")
    y = 0
    while True:
        await pg.evaluate(f"()=>{{const b=document.querySelector('#scr .ovl .sbody')||document.querySelector('#scr .body')||document.querySelector('#scr .ksheet .sbody');if(b)b.scrollTop={y}}}")
        await snap(pg, page, screen, mobile)
        y += 400
        if y >= h:
            break

async def click(s, sel):
    await s.locator(sel).first.click()

async def musteri(b, mobile):
    pg = await new(b, mobile, "musteri.html")
    s = pg.locator('#scr')
    await scroll_all(pg, "müşteri", "ana harita", mobile)
    await click(s, '#kosul'); await scroll_all(pg, "müşteri", "yol durumu", mobile); await click(s, '.foot [data-close]'); await snap(pg, "müşteri", "yol durumu kapandı", mobile)
    await click(s, '[data-ov=paket]'); await scroll_all(pg, "müşteri", "paket", mobile); await click(s, '#phm'); await click(s, '.foot [data-close]')
    await click(s, '[data-ov=hiz]'); await snap(pg, "müşteri", "teslim hızı", mobile); await click(s, '.foot [data-close]')
    await click(s, '[data-veh=panelxl]'); await snap(pg, "müşteri", "uzun panelvan", mobile); await click(s, '[data-veh=frigo]'); await snap(pg, "müşteri", "frigorifik", mobile)
    await click(s, '[data-veh=tir]'); await click(s, '[data-veh=oto]'); await snap(pg, "müşteri", "otomobil seçili", mobile)
    await click(s, '#vadd'); await scroll_all(pg, "müşteri", "çoklu durak", mobile); await click(s, '[data-vdel="0"]')
    await click(s, '[data-adr=to]'); await scroll_all(pg, "müşteri", "adres son kullanılanlar", mobile)
    if mobile: await pg.screenshot(path='/tmp/mq1.png')
    await click(s, '[data-go=harsec]'); await pg.wait_for_timeout(200)
    box = await s.locator('.mapw svg').first.bounding_box(); await pg.mouse.click(box['x'] + box['width'] * 0.3, box['y'] + box['height'] * 0.3); await pg.wait_for_timeout(200)
    await snap(pg, "müşteri", "haritadan seç", mobile)
    if mobile: await pg.screenshot(path='/tmp/mq2.png')
    await click(s, '[data-go=adres]')
    await s.locator('#aq').fill('lev'); await snap(pg, "müşteri", "adres ara", mobile)
    await click(s, '[data-pick-adr="Levent, Beşiktaş"]'); await scroll_all(pg, "müşteri", "köprü rotası", mobile)
    await click(s, '[data-ov=gecis]'); await scroll_all(pg, "müşteri", "boğaz geçişi seç", mobile); await click(s, '[data-gec=avr]'); await click(s, '.foot [data-close]')
    await click(s, '[data-veh=panel]'); await snap(pg, "müşteri", "tünel panelvanda yok", mobile); await click(s, '[data-ov=gecis]'); await click(s, '[data-gec=vap]'); await click(s, '.foot [data-close]'); await snap(pg, "müşteri", "vapur rotası", mobile)
    await click(s, '[data-veh=oto]'); await click(s, '[data-ov=gecis]'); await click(s, '[data-gec=fsm]'); await click(s, '.foot [data-close]')
    await click(s, 'button.go[data-go=detay]'); await scroll_all(pg, "müşteri", "sipariş detayları", mobile)
    await click(s, '[data-gec=yss]'); await snap(pg, "müşteri", "detayda 3. köprü", mobile); await click(s, '[data-gec=oto]')
    await click(s, '#nb'); await click(s, '[data-ext=kat]'); await click(s, '[data-pm=nakit-alici]'); await scroll_all(pg, "müşteri", "nakit alıcı öder", mobile)
    await click(s, '[data-spd=ex]'); await click(s, '[data-mode=teklif]'); await snap(pg, "müşteri", "express teklif", mobile); await click(s, '[data-spd=std]')
    await click(s, '[data-pm=kart]'); await click(s, '[data-mode=teklif]'); await snap(pg, "müşteri", "teklif modu", mobile)
    await s.locator('#kod').fill('yanlis'); await click(s, '#kodok'); await s.locator('#kod').fill('kapi25'); await click(s, '#kodok'); await scroll_all(pg, "müşteri", "indirim kodu", mobile)
    await click(s, '#order'); await pg.wait_for_timeout(4300); await scroll_all(pg, "müşteri", "teklifler", mobile)
    await click(s, '[data-osrt=puan]'); await click(s, '[data-osrt=yakin]'); await snap(pg, "müşteri", "teklif karşılaştırma", mobile)
    if mobile: await pg.screenshot(path='/tmp/mq3.png')
    await click(s, '[data-osrt=fiyat]')
    await click(s, '[data-pick="1"]'); await scroll_all(pg, "müşteri", "takip başladı", mobile)
    await click(s, '[data-ov=mesaj]'); await snap(pg, "müşteri", "mesaj", mobile); await click(s, '.foot [data-close]')
    await click(s, '[data-ov=guv]'); await snap(pg, "müşteri", "güvenlik", mobile); await click(s, '#plate'); await scroll_all(pg, "müşteri", "plaka uyuşmuyor", mobile); await click(s, '#plateok')
    for i in range(3):
        await click(s, '#fast'); await pg.wait_for_timeout(150)
    await scroll_all(pg, "müşteri", "yolda", mobile)
    await click(s, '[data-ans=emanet]'); await click(s, '[data-ov=adrchg]'); await pg.locator('#nto').select_option(index=2); await snap(pg, "müşteri", "adres değiştir", mobile); await click(s, '#xok'); await snap(pg, "müşteri", "adres onay bekliyor", mobile); await pg.wait_for_timeout(2500); await click(s, '[data-ov=adrchg]'); await snap(pg, "müşteri", "adres bir kez", mobile); await click(s, '.foot [data-close]')
    await click(s, '#fast'); await pg.wait_for_timeout(200); await scroll_all(pg, "müşteri", "teslim", mobile)
    await click(s, '[data-rate="5"]'); await click(s, '#favadd')
    await click(s, '[data-go=kayit]'); await scroll_all(pg, "müşteri", "kara kutu", mobile); await click(s, '[data-go=teslim]')
    await click(s, '#claim'); await click(s, '[data-ck=hasar]'); await click(s, '#cphdemo'); await scroll_all(pg, "müşteri", "hasar bildir", mobile); await click(s, '#csend')
    await click(s, '#again'); await click(s, 'button.go[data-go=detay]'); await scroll_all(pg, "müşteri", "favori kurye", mobile)
    await pg.close()
    pg = await new(b, mobile, "musteri.html")
    s = pg.locator('#scr')
    await click(s, '[data-tab=siparis]'); await scroll_all(pg, "müşteri", "siparişlerim", mobile)
    await click(s, '[data-dkat=iade]'); await snap(pg, "müşteri", "sipariş sorun bildir", mobile); await click(s, '#dgonder'); await scroll_all(pg, "müşteri", "destek talebi açıldı", mobile)
    if mobile: await pg.screenshot(path='/tmp/mq5.png')
    await click(s, '[data-dkat=hasar]'); await click(s, '[data-dsip="2"]'); await s.locator('#dmsg').fill('Paket gelmedi'); await click(s, '#dgonder')
    await click(s, '[data-ov=canli]'); await s.locator('#cdm').fill('Merhaba'); await click(s, '#cdok'); await pg.wait_for_timeout(1700); await snap(pg, "müşteri", "canlı destek", mobile); await click(s, '.pan .back[data-close]')
    await click(s, '[data-tab=cuzdan]'); await click(s, '#topup'); await scroll_all(pg, "müşteri", "cüzdan", mobile); await click(s, '[data-fatura="0"]')
    if mobile: await pg.evaluate("document.querySelectorAll('.body').forEach(e=>e.scrollTop=e.scrollHeight)"); await pg.screenshot(path='/tmp/mq4.png')
    await click(s, '[data-tab=hesap]'); await s.locator('#biz').check(); await scroll_all(pg, "müşteri", "hesap işletme", mobile)
    await click(s, '#wa'); await s.locator('#wain').fill("Kuzguncuk'tan Taksim'e evrak"); await click(s, '#wasend'); await scroll_all(pg, "müşteri", "whatsapp", mobile)
    await click(s, '[data-waok]'); await click(s, '#nb'); await click(s, '[data-go=home]'); await scroll_all(pg, "müşteri", "işletme ana", mobile)
    await click(s, '[data-again="0"]'); await scroll_all(pg, "müşteri", "dünkünün aynısı", mobile)
    await click(s, '[data-go=home]'); await click(s, '[data-svc=ucak]'); await scroll_all(pg, "müşteri", "uçak kargo", mobile); await click(s, '#ucok')
    await click(s, '[data-svc=ozel]'); await scroll_all(pg, "müşteri", "özel kurye", mobile)
    await click(s, '[data-ov=ozbilgi]'); await snap(pg, "müşteri", "özel kurye bilgi", mobile); await click(s, '.foot [data-close]')
    await click(s, '[data-ozh="8"]'); await click(s, '[data-ozv=minivan]'); await click(s, '#ozok'); await click(s, '#ozadd'); await scroll_all(pg, "müşteri", "özel kurye ayarlandı", mobile)
    await click(s, '#again'); await click(s, '[data-svc=makine]'); await scroll_all(pg, "müşteri", "iş makinesi", mobile)
    await click(s, '[data-mkm=kepce]'); await click(s, '[data-mkh="8"]'); await click(s, '#mkreq'); await scroll_all(pg, "müşteri", "makine teklifleri", mobile)
    await click(s, '[data-mkctr="1"]'); await s.locator('#mkcv').fill('12500'); await click(s, '[data-mksend="1"]'); await scroll_all(pg, "müşteri", "operatör yanıtı", mobile)
    await click(s, '[data-mkacc="1"]'); await scroll_all(pg, "müşteri", "makine anlaşma", mobile)
    await pg.close()

async def kurye(b, mobile):
    pg = await new(b, mobile, "kurye.html")
    s = pg.locator('#scr')
    await scroll_all(pg, "kurye", "başvuru", mobile)
    await click(s, 'button.go'); await scroll_all(pg, "kurye", "belgeler", mobile)
    await click(s, '#fill'); await click(s, 'button.go')
    for i in range(3):
        await s.locator(f'input[name=q{i}][value="1"]').check()
    await scroll_all(pg, "kurye", "eğitim", mobile)
    await click(s, 'button.go'); await pg.wait_for_timeout(2900); await scroll_all(pg, "kurye", "ana çevrimdışı", mobile)
    await click(s, '#goon'); await scroll_all(pg, "kurye", "sipariş havuzu", mobile)
    if mobile: await pg.evaluate("document.querySelectorAll('.sbody,.body').forEach(e=>e.scrollTop=0)"); await pg.wait_for_timeout(300); await pg.screenshot(path='/tmp/pk1.png')
    await click(s, '[data-ov=evedon]'); await snap(pg, "kurye", "eve dönüş", mobile); await click(s, '[data-home=""]'); await click(s, '.foot [data-close]')
    await click(s, '[data-job=B]'); await scroll_all(pg, "kurye", "express iş", mobile)
    await click(s, '#acc'); await pg.wait_for_timeout(300); await scroll_all(pg, "kurye", "alışa git", mobile)
    await click(s, '#vardim'); await scroll_all(pg, "kurye", "alış noktası", mobile)
    await click(s, '#refuse'); await snap(pg, "kurye", "reddet", mobile); await click(s, '.foot [data-close]')
    await click(s, '#snap'); await click(s, '#aldim'); await pg.wait_for_timeout(1700); await snap(pg, "kurye", "yol üstü alım", mobile); await click(s, '#askok')
    await click(s, '#vardim'); await click(s, '#snap'); await click(s, '#aldim')
    await click(s, '#vardim'); await scroll_all(pg, "kurye", "express teslim", mobile)
    await click(s, '[data-ov=msj]'); await click(s, '[data-hz="Kapıdayım"]'); await click(s, '#msjok'); await s.locator('#msj').fill('beni 0555 111 22 33 ara'); await click(s, '#msjok')
    await pg.wait_for_timeout(2000); await snap(pg, "kurye", "mesajlar", mobile)
    if mobile: await pg.evaluate("document.querySelectorAll('.toast').forEach(t=>t.style.opacity=0)"); await pg.screenshot(path='/tmp/pk4.png')
    await click(s, '.pan .back[data-close]')
    await click(s, '#bump'); await snap(pg, "kurye", "kaza algılama", mobile); await click(s, '#crok')
    await click(s, '#devx'); await snap(pg, "kurye", "adres sapması", mobile); await click(s, '#devG')
    await click(s, '#susp'); await snap(pg, "kurye", "şüpheli paket", mobile); await click(s, '#suspok')
    await click(s, '#sig'); await scroll_all(pg, "kurye", "sinyal yok", mobile)
    pin = (await s.locator('p.tip', has_text='Örnek PIN').inner_text()).split(':')[1].strip()
    for i, d in enumerate(pin): await s.locator('[data-pin]').nth(i).fill(d)
    await click(s, '#teslim'); await scroll_all(pg, "kurye", "teslim edildi", mobile)
    await click(s, '[data-mr="2"]'); await click(s, '[data-mrt="Beklettiler"]')
    await click(s, '[data-ov=bb]'); await snap(pg, "kurye", "kara kutu", mobile); await click(s, '.foot [data-close]')
    await click(s, '#cont'); await click(s, '#vardim'); await click(s, '#emanet'); await snap(pg, "kurye", "emanet", mobile); await click(s, '#emok')
    await click(s, '#cont'); await click(s, '[data-job=A]'); await click(s, '[data-ct="150"]'); await click(s, '#acc'); await pg.wait_for_timeout(2700)
    await click(s, '#vardim'); await click(s, '#snap'); await click(s, '#aldim'); await pg.wait_for_timeout(2300); await click(s, '#askno')
    await click(s, '#vardim'); await click(s, '#cashok'); await snap(pg, "kurye", "nakit tahsil", mobile)
    for i, d in enumerate('4821'): await s.locator('[data-pin]').nth(i).fill(d)
    await click(s, '#teslim'); await click(s, '#cont')
    await click(s, '[data-tab=kaz]'); await scroll_all(pg, "kurye", "cüzdan", mobile); await click(s, '[data-fisdemo="1"]'); await click(s, '#paydebt')
    await click(s, '[data-tab=sip]'); await scroll_all(pg, "kurye", "siparişlerim", mobile)
    if mobile: await pg.evaluate("document.querySelectorAll('.toast').forEach(t=>t.style.opacity=0)"); await pg.evaluate("document.querySelectorAll('.sbody,.body').forEach(e=>e.scrollTop=0)"); await pg.screenshot(path='/tmp/pk2.png')
    await click(s, '[data-puanla]'); await snap(pg, "kurye", "puanla", mobile); await click(s, '[data-pz="5"]')
    for f in ['yolda', 'bitti', 'iptal']: await click(s, '[data-sf=' + f + ']'); await scroll_all(pg, "kurye", "siparişlerim " + f, mobile)
    await click(s, '[data-tab=bon]'); await scroll_all(pg, "kurye", "bonus", mobile)
    if mobile: await pg.evaluate("document.querySelectorAll('.toast').forEach(t=>t.style.opacity=0)"); await pg.evaluate("document.querySelectorAll('.sbody,.body').forEach(e=>e.scrollTop=0)"); await pg.screenshot(path='/tmp/pk3.png')
    await click(s, '[data-tab=hes]'); await scroll_all(pg, "kurye", "hesap", mobile)
    await s.locator('#darkOn').check(); await s.locator('#voiceOn').check(); await s.locator('#lang').select_option('en'); await scroll_all(pg, "kurye", "karanlık + ingilizce", mobile)
    await click(s, '[data-tab=is]'); await scroll_all(pg, "kurye", "karanlık harita", mobile)
    await click(s, '[data-tab=hes]'); await s.locator('#lang').select_option('ar'); await snap(pg, "kurye", "arapça", mobile); await s.locator('#lang').select_option('tr'); await s.locator('#darkOn').uncheck()
    await click(s, '[data-tab=is]'); await click(s, '#goff'); await click(s, '#saatIleri'); await click(s, '#saatIleri'); await scroll_all(pg, "kurye", "mola zamanı", mobile)
    await click(s, '#molaBas'); await click(s, '#molaBit')
    for i in range(6):
        if await s.locator('#saatIleri').count(): await click(s, '#saatIleri')
    await scroll_all(pg, "kurye", "günlük sınır", mobile)
    await pg.close()
    pg = await new(b, mobile, "kurye.html")
    s = pg.locator('#scr')
    await click(s, '[data-veh="Forklift"]'); await scroll_all(pg, "kurye", "forklift başvuru", mobile)
    await click(s, 'button.go'); await scroll_all(pg, "kurye", "operatör belgeleri", mobile)
    await click(s, '#skip') if await s.locator('#skip').count() else None
    await click(s, '[data-go=basvuru]'); await click(s, '#skip'); await click(s, '#goon')
    await s.locator('#mkp').fill('6500'); await click(s, '#mksend'); await pg.wait_for_timeout(1900); await scroll_all(pg, "kurye", "operatör karşı teklif", mobile)
    await click(s, '#mkkab'); await scroll_all(pg, "kurye", "operatör anlaşma", mobile)
    await pg.close()

async def panel(b, mobile):
    pg = await new(b, mobile, "panel/index.html")
    await snap(pg, "panel", "giriş", mobile)
    await pg.locator('[data-demo=yonetici]').click(); await pg.locator('#lform button[type=submit]').click(); await pg.wait_for_timeout(300)
    for h in ['canli', 'siparis', 'mahalle', 'kurye', 'destek', 'itiraz', 'muhasebe', 'gecis', 'fiyat', 'kural', 'rapor', 'ekip']:
        await pg.evaluate(f"location.hash='#{h}'"); await pg.wait_for_timeout(200)
        await snap(pg, "panel", h, mobile)
    for t in ['hak', 'mak', 'cari']:
        await pg.evaluate("location.hash='#muhasebe'"); await pg.wait_for_timeout(150)
        await pg.locator(f'[data-mt={t}]').click(); await snap(pg, "panel", "muhasebe " + t, mobile)
    await pg.evaluate("location.hash='#siparis'"); await pg.wait_for_timeout(150)
    await pg.locator('tr.click').first.click(); await snap(pg, "panel", "sipariş detayı", mobile)
    await pg.locator('.drawer [data-bb]').click(); await snap(pg, "panel", "kara kutu sipariş", mobile); await pg.locator('.drawer [data-close]').click()
    await pg.evaluate("location.hash='#destek'"); await pg.wait_for_timeout(150)
    await pg.locator('[data-bb^=claim]').click(); await snap(pg, "panel", "kara kutu hasar", mobile); await pg.locator('.drawer [data-close]').click()
    await pg.locator('[data-claim=yol]').click(); await snap(pg, "panel", "hasar karar", mobile)
    await pg.evaluate("location.hash='#itiraz'"); await pg.wait_for_timeout(150)
    await pg.locator('[data-bb^=obj]').first.click(); await snap(pg, "panel", "kara kutu itiraz", mobile); await pg.locator('.drawer [data-close]').click()
    await pg.evaluate("location.hash='#kural'"); await pg.wait_for_timeout(150)
    await pg.locator('[data-kr=bisiklet][data-kf=maxKm]').fill('6'); await pg.locator('[data-kr=bisiklet][data-kf=maxKm]').dispatch_event('change'); await snap(pg, "panel", "kural değişti", mobile)
    await pg.close()

async def pages(b, mobile):
    for f, n in [("alici.html", "alıcı"), ("yatirim.html", "birim ekonomisi")]:
        pg = await new(b, mobile, f)
        h = await pg.evaluate("document.documentElement.scrollHeight")
        y = 0
        while y < h:
            await pg.evaluate(f"scrollTo(0,{y})"); await snap(pg, n, "sayfa", mobile); y += 700
        if f == "alici.html":
            await pg.locator('[data-a=emanet]').click(); await pg.locator('#bitir').click(); await snap(pg, n, "teslim edildi", mobile)
        await pg.close()

async def giris(b, mobile):
    pg = await new(b, mobile, "index.html")
    await snap(pg, "giriş", "rol seçimi", mobile)
    await pg.close()

async def new(b, mobile, f):
    vp = {'width': 360, 'height': 760} if mobile else {'width': 1280, 'height': 860}
    pg = await b.new_page(viewport=vp, is_mobile=mobile, has_touch=mobile)
    pg.on('pageerror', lambda e: results.append({"sayfa": f, "ekran": "-", "genişlik": "telefon" if mobile else "bilgisayar", "sorun": "sayfa hatası", "öğe": str(e)[:120], "ayrıntı": ""}))
    await pg.goto(URL(f)); await pg.wait_for_timeout(300)
    return pg

async def main():
    async with async_playwright() as p:
        import shutil
        exe = shutil.which('google-chrome') or shutil.which('chromium')
        b = await p.chromium.launch(executable_path=exe) if exe else await p.chromium.launch()
        for mobile in (True, False):
            for fn in (giris, musteri, kurye, panel, pages):
                try:
                    await fn(b, mobile)
                except Exception as e:
                    results.append({"sayfa": fn.__name__, "ekran": "akış", "genişlik": "telefon" if mobile else "bilgisayar", "sorun": "akış kırıldı", "öğe": str(e).splitlines()[0][:160] + " @ " + next((l for l in __import__("traceback").format_exc().splitlines() if "qa.py" in l and "line" in l and "main" not in l), ""), "ayrıntı": ""})
        await b.close()
    seen = set(); uniq = []
    for r in results:
        k = (r["sayfa"], r["sorun"], r["öğe"], r["genişlik"])
        if k not in seen:
            seen.add(k); uniq.append(r)
    for r in uniq:
        print(f'[{r["genişlik"]}] {r["sayfa"]} / {r["ekran"]}: {r["sorun"]} — {r["öğe"]} {r["ayrıntı"]}')
    print(f'\nToplam {len(uniq)} sorun.')
    sys.exit(1 if uniq else 0)

asyncio.run(main())
