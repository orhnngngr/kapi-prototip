import sys,base64,os
from playwright.sync_api import sync_playwright
keys=sys.argv[1].split(',') if len(sys.argv)>1 else None
os.makedirs('out',exist_ok=True)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    pg=b.new_page();e=[];pg.on('pageerror',lambda x:e.append(str(x)));pg.on('console',lambda m:m.type=='error' and e.append(m.text))
    pg.goto('http://localhost:8765/studio.html');pg.wait_for_function('window.ready',timeout=20000)
    ks=keys or pg.evaluate('KEYS')
    for k in ks:
        d=pg.evaluate('k=>renderKey(k)',k);open('out/'+k+'.webp','wb').write(base64.b64decode(d.split(',')[1]))
    print(e[:5])
