/* Uygulama ayarları. Yayında bu dosyadaki iki satır değişir (YAYIN.md). */
window.KAPI_AYAR = {
  api: (location.hostname === 'localhost' || location.hostname === '127.0.0.1') ? 'http://127.0.0.1:8787' : 'https://api.kapi.example',   // ADIM 5: kendi alan adın
  haritaAnahtari: ''   // ADIM 2: Google Maps tarayıcı anahtarı (yalnız kendi alan adına kısıtlı). Boşsa OpenStreetMap kullanılır.
};
