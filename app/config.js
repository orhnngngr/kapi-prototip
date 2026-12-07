/* Uygulama ayarları. Yayında bu dosyadaki iki satır değişir (YAYIN.md). */
window.KAPI_AYAR = {
  api: ((location.hostname === 'localhost' || location.hostname === '127.0.0.1') && location.port) ?   // yerel geliştirme (mobil uygulamada port yok)
       'http://127.0.0.1:8787' : 'https://kapi-api.orhnngngr.workers.dev',   // Alan adı alınınca: https://api.<alanadın>
  haritaAnahtari: ''   // ADIM 2: Google Maps tarayıcı anahtarı (yalnız kendi alan adına kısıtlı). Boşsa OpenStreetMap kullanılır.
};
