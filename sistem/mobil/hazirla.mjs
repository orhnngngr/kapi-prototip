// Web uygulamasını Capacitor projelerine kopyalar: node hazirla.mjs [musteri|kurye]
// app/<ad>.html -> <ad>/www/index.html; ortak dosyalar ve araç görselleri yanına.
import { cpSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
const kok = new URL('../../', import.meta.url).pathname;
for (const ad of (process.argv[2] ? [process.argv[2]] : ['musteri', 'kurye'])) {
  const www = new URL('./' + ad + '/www/', import.meta.url).pathname;
  rmSync(www, { recursive: true, force: true }); mkdirSync(www + 'img/arac', { recursive: true });
  let h = readFileSync(kok + 'app/' + ad + '.html', 'utf8').replaceAll('../app.css', 'app.css').replaceAll('../araclar.js', 'araclar.js').replaceAll('../icon-192.png', 'icon-192.png');
  h = h.replace('<script src="config.js"></script>', '<script src="config.js"></script>\n<script>window.KAPI_AYAR.mobil=true</script>');
  writeFileSync(www + 'index.html', h);
  for (const f of ['app.css', 'araclar.js', 'icon-192.png', 'icon-512.png']) cpSync(kok + f, www + f);
  for (const f of ['config.js', 'ortak.js', ad + '.js']) cpSync(kok + 'app/' + f, www + f);
  cpSync(kok + 'img/arac', www + 'img/arac', { recursive: true });
  console.log(ad + ': www hazır');
}
