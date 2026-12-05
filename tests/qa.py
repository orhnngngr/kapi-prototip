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
const inScroll=e=>!!e.closest('.scroll,.chips,.tabs')||(e.closest('#nav')&&mobile);
const name=e=>(e.tagName.toLowerCase()+(e.id?'#'+e.id:'')+(typeof e.className==='string'&&e.className?'.'+e.className.trim().split(/\s+/).join('.'):'')+' "'+(e.textContent||e.value||'').trim().replace(/\s+/g,' ').slice(0,40)+'"');
const all=[...root.querySelectorAll('*')].filter(vis);
for(const e of all){const r=e.getBoundingClientRect();
 if(r.right>right+1&&!inScroll(e)&&!e.closest('svg'))out.push(['taşma',name(e),Math.round(r.right-right)+'px']);
 const s=getComputedStyle(e);
 if(['hidden','clip'].includes(s.overflowX)&&e.scrollWidth>e.clientWidth+2&&!e.matches('.body,.scr,.map,.photo,body,html,.phone')&&!e.closest('svg'))out.push(['kesilen yazı',name(e),e.scrollWidth-e.clientWidth+'px']);
 if(e.childElementCount===0&&e.textContent.trim().length>3&&r.width>0&&r.width<34&&r.height>(parseFloat(s.lineHeight)||parseFloat(s.fontSize)*1.3)*2.5&&!e.closest('svg'))out.push(['harf harf kırılan yazı',name(e),Math.round(r.width)+'px genişlik']);
 if(e.matches('button.go')&&r.height>58)out.push(['buton yazısı iki satıra taştı',name(e),Math.round(r.height)+'px']);
 if(s.textOverflow==='ellipsis'&&e.scrollWidth>e.clientWidth+1)out.push(['kesilen yazı',name(e),'...']);
}
const modal=e=>e.closest('.job,.sheet,.drawer,dialog,.login');
const clipOk=e=>{const r=e.getBoundingClientRect();let p=e.parentElement;while(p&&p!==document.body){const st=getComputedStyle(p);if(['auto','scroll','hidden'].includes(st.overflowY)){const q=p.getBoundingClientRect();if(r.top<q.top-1||r.bottom>q.bottom+1)return false}p=p.parentElement}return true};
const topModal=[...document.querySelectorAll('.job,.sheet,.drawer,dialog[open],.crash')].filter(vis).pop();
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
    h = await pg.evaluate("()=>{const b=document.querySelector('#scr .body');return b?b.scrollHeight:0}")
    y = 0
    while True:
        await pg.evaluate(f"()=>{{const b=document.querySelector('#scr .body');if(b)b.scrollTop={y}}}")
        await snap(pg, page, screen, mobile)
        y += 400
        if y >= h:
            break

async def click(s, sel):
    await s.locator(sel).first.click()

async def musteri(b, mobile):
    pg = await new(b, mobile, "musteri.html")
    s = pg.locator('#scr')
    await scroll_all(pg, "müşteri", "ana", mobile)
    await click(s, '.foot .go'); await scroll_all(pg, "müşteri", "paket", mobile)
    await s.locator('#nb').check(); await pg.wait_for_timeout(100)
    await click(s, '#own'); await scroll_all(pg, "müşteri", "paket teklif", mobile); await click(s, '#own')
    await click(s, 'button.go'); await scroll_all(pg, "müşteri", "araç", mobile)
    await click(s, '#hvt'); await scroll_all(pg, "müşteri", "araç ağır vasıta açık", mobile)
    await click(s, '#hvt')
    await click(s, 'button.go'); await scroll_all(pg, "müşteri", "fiyat", mobile)
    await click(s, '[data-mode=teklif]'); await scroll_all(pg, "müşteri", "fiyat teklif", mobile)
    await click(s, 'button.go'); await pg.wait_for_timeout(4300); await scroll_all(pg, "müşteri", "teklifler", mobile)
    await click(s, '[data-pick="1"]'); await scroll_all(pg, "müşteri", "eşleşti", mobile)
    await pg.wait_for_timeout(3400)
    for i in range(2):
        await click(s, '#fast'); await pg.wait_for_timeout(150)
    await scroll_all(pg, "müşteri", "takip", mobile)
    await click(s, '#chg'); await snap(pg, "müşteri", "adres değiştir", mobile); await click(s, '#xno')
    await click(s, '#fast'); await pg.wait_for_timeout(200); await scroll_all(pg, "müşteri", "teslim", mobile)
    await click(s, '#kayit'); await scroll_all(pg, "müşteri", "kara kutu", mobile); await click(s, '[data-go=teslim]')
    await click(s, '#claim'); await scroll_all(pg, "müşteri", "hasar bildir", mobile)
    await pg.close()
    pg = await new(b, mobile, "musteri.html")
    s = pg.locator('#scr')
    await click(s, '#n11'); await scroll_all(pg, "müşteri", "1.1 yenilikler", mobile); await click(s, '[data-go=home]')
    await click(s, '#wa'); await s.locator('#wain').fill("Kuzguncuk'tan Levent'e evrak"); await click(s, '#wasend'); await scroll_all(pg, "müşteri", "whatsapp sohbet", mobile)
    await click(s, '[data-waok]'); await click(s, '#phm'); await scroll_all(pg, "müşteri", "fotoğrafla ölç", mobile)
    await click(s, '.hd button, .back'); await click(s, '[data-bkt="2"]'); await scroll_all(pg, "müşteri", "adres defteri", mobile)
    await click(s, '#ucak'); await scroll_all(pg, "müşteri", "uçak kargo", mobile); await click(s, '#ucok')
    await click(s, '#ozel'); await scroll_all(pg, "müşteri", "özel kurye", mobile)
    await click(s, '[data-ozh="8"]'); await click(s, '#ozok'); await click(s, '#ozadd'); await scroll_all(pg, "müşteri", "özel kurye ayarlandı", mobile)
    await click(s, '#again')
    await click(s, '#vadd'); await scroll_all(pg, "müşteri", "çoklu durak", mobile)
    await click(s, '[data-vdel="0"]'); await s.locator('#to').select_option('Levent, Beşiktaş')
    await click(s, '.foot .go'); await s.locator('#nb').check(); await click(s, '.foot .go')
    await click(s, '[data-spd=pool]'); await scroll_all(pg, "müşteri", "havuz", mobile)
    await click(s, '.foot .go'); await click(s, '[data-ext=kat]'); await scroll_all(pg, "müşteri", "ek hizmet + bloke", mobile)
    await pg.close()
    pg = await new(b, mobile, "musteri.html")
    s = pg.locator('#scr')
    await click(s, '[data-biz="1"]'); await scroll_all(pg, "müşteri", "işletme ana", mobile)
    await click(s, '[data-again="0"]'); await scroll_all(pg, "müşteri", "dünkünün aynısı", mobile)
    await pg.close()
    pg = await new(b, mobile, "musteri.html")
    s = pg.locator('#scr')
    await click(s, '#makine'); await scroll_all(pg, "müşteri", "iş makinesi", mobile)
    await click(s, '[data-mkm=kepce]'); await click(s, '[data-mkh="8"]'); await scroll_all(pg, "müşteri", "kepçe tam gün", mobile)
    await click(s, '#mkreq'); await scroll_all(pg, "müşteri", "makine teklifleri", mobile)
    await click(s, '[data-mkctr="1"]'); await s.locator('#mkcv').fill('12500'); await snap(pg, "müşteri", "karşı teklif yaz", mobile)
    await click(s, '[data-mksend="1"]'); await scroll_all(pg, "müşteri", "operatör yanıtı", mobile)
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
    await click(s, 'button.go'); await pg.wait_for_timeout(2900); await scroll_all(pg, "kurye", "ana", mobile)
    await click(s, '#on'); await pg.wait_for_timeout(2600); await snap(pg, "kurye", "iş teklifi", mobile)
    await click(s, '#acc'); await pg.wait_for_timeout(300); await scroll_all(pg, "kurye", "alışa", mobile)
    await click(s, '#vardim'); await scroll_all(pg, "kurye", "alış noktası", mobile)
    await click(s, '#snap'); await click(s, '#aldim'); await pg.wait_for_timeout(2300)
    await snap(pg, "kurye", "adres değişikliği", mobile); await click(s, '[data-a=ok]')
    await click(s, '#vardim'); await click(s, '#bump'); await snap(pg, "kurye", "kaza algılama", mobile); await click(s, '.crash [data-ok]'); await click(s, '#devx'); await snap(pg, "kurye", "adres sapması", mobile); await click(s, '.sheet [data-g]'); await click(s, '#sig'); await scroll_all(pg, "kurye", "teslim noktası (sinyal yok)", mobile)
    if await s.locator('#cashok').count():
        await click(s, '#cashok'); await snap(pg, "kurye", "nakit tahsil", mobile)
        pin = (await s.locator('p.tip', has_text='Örnek PIN').inner_text()).split(':')[1].strip()
        for i, d in enumerate(pin): await s.locator('[data-pin]').nth(i).fill(d)
        await click(s, '#teslim')
    else:
        await click(s, '#emanet'); await snap(pg, "kurye", "emanet", mobile); await click(s, '[data-a=ok]')
    await scroll_all(pg, "kurye", "teslim edildi", mobile)
    await click(s, '[data-mr="2"]'); await click(s, '[data-mrt="Beklettiler"]'); await scroll_all(pg, "kurye", "müşteriyi puanla", mobile)
    await click(s, '#bbx'); await snap(pg, "kurye", "kara kutu", mobile); await click(s, '[data-x]')
    await click(s, '#cont'); await click(s, '[data-tab=kazanc]'); await scroll_all(pg, "kurye", "kazanç", mobile)
    await click(s, '[data-tab=is]'); await scroll_all(pg, "kurye", "mola zamanı", mobile)
    await s.locator('#darkOn').check(); await s.locator('#voiceOn').check(); await s.locator('#lang').select_option('en'); await scroll_all(pg, "kurye", "karanlık + ingilizce", mobile)
    await s.locator('#lang').select_option('ar'); await snap(pg, "kurye", "arapça", mobile); await s.locator('#lang').select_option('tr'); await s.locator('#darkOn').uncheck()
    await click(s, '#molaBas'); await scroll_all(pg, "kurye", "molada", mobile)
    await click(s, '#molaBit'); await click(s, '#saatIleri'); await scroll_all(pg, "kurye", "günlük sınır", mobile)
    await pg.close()
    pg = await new(b, mobile, "kurye.html")
    s = pg.locator('#scr')
    await click(s, '[data-veh="Forklift"]'); await scroll_all(pg, "kurye", "forklift başvuru", mobile)
    await click(s, 'button.go'); await scroll_all(pg, "kurye", "operatör belgeleri", mobile)
    await click(s, '#fill'); await click(s, 'button.go')
    for i in range(3):
        await s.locator(f'input[name=q{i}][value="1"]').check()
    await click(s, 'button.go'); await pg.wait_for_timeout(2900); await scroll_all(pg, "kurye", "operatör ana", mobile)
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
