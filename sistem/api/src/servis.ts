/* Sunucu servisleri: kara kutu, defter, kurallar, Google rota, hava, SMS, bildirim. */
import { Env, kimlik, ozet, simdi, hata, avrupaMi, kusUcusu, telefonDuzelt } from './ortak';
import { VARSAYILAN, Kurallar, birlestir } from './kural';
import { Gecis } from './fiyat';

/* ---------- Kara kutu: siparişe bağlı, zincirli, silinemez olay kaydı ---------- */
export async function olayYaz(env: Env, siparisId: string, tur: string, veri: unknown = {}, kim: string | null = null) {
  const onceki = await env.DB.prepare('SELECT ozet FROM olay WHERE siparis_id=? ORDER BY sira DESC LIMIT 1').bind(siparisId).first<{ ozet: string }>();
  const z = simdi(), v = JSON.stringify(veri ?? {}), o = onceki?.ozet || 'baslangic';
  const h = await ozet([o, siparisId, z, tur, kim || '', v].join('|'));
  await env.DB.prepare('INSERT INTO olay (siparis_id,zaman,tur,kim,veri,onceki,ozet) VALUES (?,?,?,?,?,?,?)').bind(siparisId, z, tur, kim, v, o, h).run();
  return h;
}
/** Zincir sağlam mı? Panel ve itirazlarda kullanılır. */
export async function zincirKontrol(env: Env, siparisId: string) {
  const r = await env.DB.prepare('SELECT * FROM olay WHERE siparis_id=? ORDER BY sira').bind(siparisId).all<any>();
  let o = 'baslangic';
  for (const x of r.results) {
    if (x.onceki !== o) return { saglam: false, sira: x.sira };
    const h = await ozet([o, siparisId, x.zaman, x.tur, x.kim || '', x.veri].join('|'));
    if (h !== x.ozet) return { saglam: false, sira: x.sira };
    o = h;
  }
  return { saglam: true, adet: r.results.length };
}

/* ---------- Defter: çift kayıt. Kalemlerin toplamı sıfır olmak zorunda ---------- */
export type Kalem = [hesap: string, tutar: number];
export function defterIfadeleri(env: Env, kalemler: Kalem[], aciklama: string, siparisId: string | null = null) {
  const top = kalemler.reduce((s, [, t]) => s + t, 0);
  if (top !== 0) throw hata(500, 'Defter dengesiz: ' + top);
  const islem = kimlik('i_'), z = simdi();
  return kalemler.filter(([, t]) => t !== 0).map(([h, t]) => env.DB.prepare('INSERT INTO defter (islem,hesap,tutar,siparis_id,aciklama,zaman) VALUES (?,?,?,?,?,?)').bind(islem, h, t, siparisId, aciklama, z));
}
export async function bakiye(env: Env, hesap: string) {
  const r = await env.DB.prepare('SELECT COALESCE(SUM(tutar),0) b FROM defter WHERE hesap=?').bind(hesap).first<{ b: number }>();
  return r?.b || 0;
}

/* ---------- Kurallar: panelden değişen sürüm veritabanında ---------- */
let onbellek: { z: number; k: Kurallar } | null = null;
export async function kurallar(env: Env): Promise<Kurallar> {
  if (onbellek && simdi() - onbellek.z < 30_000) return onbellek.k;
  const r = await env.DB.prepare('SELECT veri FROM kural ORDER BY surum DESC LIMIT 1').first<{ veri: string }>();
  const k = r ? birlestir(VARSAYILAN, JSON.parse(r.veri)) : VARSAYILAN;
  onbellek = { z: simdi(), k };
  return k;
}
export function kuralOnbellekSil() { onbellek = null }

/* ---------- Konum ve rota: Google Routes; anahtar yoksa kuş uçuşu tahmin ---------- */
export type Nokta = { lat: number; lng: number };
/* Boğaz geçişlerinin yol üzerindeki ara noktaları (Avrupa tarafı, Anadolu tarafı). */
export const GECIS_NOKTA: Record<Gecis, [Nokta, Nokta]> = {
  t15: [{ lat: 41.0476, lng: 29.0223 }, { lat: 41.0436, lng: 29.0428 }],
  fsm: [{ lat: 41.0889, lng: 29.0482 }, { lat: 41.0947, lng: 29.0722 }],
  yss: [{ lat: 41.2015, lng: 29.1013 }, { lat: 41.2035, lng: 29.1218 }],
  avr: [{ lat: 40.9996, lng: 28.9696 }, { lat: 40.9935, lng: 29.0300 }],
  vap: [{ lat: 41.0158, lng: 28.9775 }, { lat: 41.0127, lng: 29.0118 }],
};
export const GECIS_SIRA: Gecis[] = ['t15', 'fsm', 'yss', 'avr', 'vap'];

export interface Rota { km: number; dk: number; kaynak: 'google' | 'tahmin'; gecis: Gecis | null; sinirGecisi: number; cizgi?: string }

export async function rota(env: Env, noktalar: Nokta[], gecis: Gecis | null, agir: boolean): Promise<Rota> {
  let sinir = 0;
  for (let i = 1; i < noktalar.length; i++) if (avrupaMi(noktalar[i - 1].lat, noktalar[i - 1].lng) !== avrupaMi(noktalar[i].lat, noktalar[i].lng)) sinir++;
  const g = sinir ? gecis : null;
  // Geçiş noktalarını her yaka değişiminde araya koy
  const yol: Nokta[] = [noktalar[0]];
  for (let i = 1; i < noktalar.length; i++) {
    const a = noktalar[i - 1], b = noktalar[i];
    if (g && avrupaMi(a.lat, a.lng) !== avrupaMi(b.lat, b.lng)) {
      const [eu, as] = GECIS_NOKTA[g];
      if (avrupaMi(a.lat, a.lng)) yol.push(eu, as); else yol.push(as, eu);
    }
    yol.push(b);
  }
  if (env.GOOGLE_MAPS_ANAHTAR) {
    try {
      const govde = {
        origin: { location: { latLng: { latitude: yol[0].lat, longitude: yol[0].lng } } },
        destination: { location: { latLng: { latitude: yol.at(-1)!.lat, longitude: yol.at(-1)!.lng } } },
        intermediates: yol.slice(1, -1).map(p => ({ via: true, location: { latLng: { latitude: p.lat, longitude: p.lng } } })),
        travelMode: 'DRIVE', routingPreference: 'TRAFFIC_AWARE', languageCode: 'tr-TR', units: 'METRIC',
        routeModifiers: { avoidFerries: g !== 'vap' }, polylineQuality: 'OVERVIEW',
      };
      const r = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
        method: 'POST', body: JSON.stringify(govde),
        headers: { 'content-type': 'application/json', 'X-Goog-Api-Key': env.GOOGLE_MAPS_ANAHTAR, 'X-Goog-FieldMask': 'routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline' },
      });
      const j: any = await r.json();
      const x = j.routes?.[0];
      if (x) return { km: Math.round(x.distanceMeters / 100) / 10, dk: Math.round(parseInt(x.duration) / 60), kaynak: 'google', gecis: g, sinirGecisi: sinir, cizgi: x.polyline?.encodedPolyline };
    } catch { /* tahmine düş */ }
  }
  let d = 0; for (let i = 1; i < yol.length; i++) d += kusUcusu([yol[i - 1].lat, yol[i - 1].lng], [yol[i].lat, yol[i].lng]);
  const km = Math.max(1, Math.round(d * 1.3 * 10) / 10);
  return { km, dk: Math.round(km / (agir ? 30 : 35) * 60), kaynak: 'tahmin', gecis: g, sinirGecisi: sinir };
}

/* ---------- Hava: Open-Meteo, 5 dk önbellek ---------- */
let hava: { z: number; v: { tur: 'acik' | 'yagmur' | 'kar'; derece: number; ruzgar: number } } | null = null;
export async function havaDurumu() {
  if (hava && simdi() - hava.z < 300_000) return hava.v;
  try {
    const r = await fetch('https://api.open-meteo.com/v1/forecast?latitude=41.02&longitude=29.03&current=weather_code,temperature_2m,wind_speed_10m&timezone=Europe%2FIstanbul');
    const c: any = (await r.json() as any).current; const k = c.weather_code;
    const tur = [71, 73, 75, 77, 85, 86].includes(k) ? 'kar' : ((k >= 51 && k <= 67) || (k >= 80 && k <= 82) || k >= 95) ? 'yagmur' : 'acik';
    hava = { z: simdi(), v: { tur, derece: Math.round(c.temperature_2m), ruzgar: Math.round(c.wind_speed_10m) } };
  } catch { hava = hava || { z: simdi(), v: { tur: 'acik', derece: 15, ruzgar: 10 } } }
  return hava.v;
}

/* ---------- SMS: Netgsm. Geliştirmede gönderilmez, kod yanıtta döner ---------- */
export async function smsGonder(env: Env, telefon: string, mesaj: string) {
  if (!env.NETGSM_KULLANICI) { if (env.ORTAM === 'canli') throw hata(503, 'SMS servisi tanımlı değil.'); return false }
  const u = new URL('https://api.netgsm.com.tr/sms/send/get');
  u.search = new URLSearchParams({ usercode: env.NETGSM_KULLANICI, password: env.NETGSM_SIFRE || '', gsmno: telefonDuzelt(telefon).slice(1), message: mesaj, msgheader: env.NETGSM_BASLIK || 'KAPI', dil: 'TR' }).toString();
  const r = await fetch(u); const t = await r.text();
  if (!/^(00|01|02)/.test(t.trim())) throw hata(502, 'SMS gönderilemedi.');
  return true;
}

/* ---------- Anlık bildirim: Firebase Cloud Messaging HTTP v1 (hizmet hesabı JSON'u FCM_HESAP'ta) ---------- */
let fcmJeton: { z: number; t: string } | null = null;
const b64u = (b: ArrayBuffer | string) => btoa(typeof b === 'string' ? b : String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function fcmErisim(hesap: any) {
  if (fcmJeton && simdi() < fcmJeton.z) return fcmJeton.t;
  const now = Math.floor(simdi() / 1000);
  const ust = b64u(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const yuk = b64u(JSON.stringify({ iss: hesap.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }));
  const pem = hesap.private_key.replace(/-----[^-]+-----/g, '').replace(/\s/g, '');
  const anahtar = await crypto.subtle.importKey('pkcs8', Uint8Array.from(atob(pem), c => c.charCodeAt(0)), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const imza = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', anahtar, new TextEncoder().encode(ust + '.' + yuk));
  const r: any = await (await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=' + ust + '.' + yuk + '.' + b64u(imza) })).json();
  fcmJeton = { z: simdi() + 3000_000, t: r.access_token };
  return r.access_token as string;
}
export async function bildir(env: Env, kullaniciId: string, baslik: string, govde: string, veri: Record<string, string> = {}) {
  const r = await env.DB.prepare('SELECT jeton FROM bildirim_cihaz WHERE kullanici_id=?').bind(kullaniciId).all<{ jeton: string }>();
  if (!env.FCM_HESAP || !r.results.length) return 0;
  const hesap = JSON.parse(env.FCM_HESAP), t = await fcmErisim(hesap);
  let n = 0;
  for (const { jeton } of r.results) {
    const x = await fetch('https://fcm.googleapis.com/v1/projects/' + hesap.project_id + '/messages:send', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + t }, body: JSON.stringify({ message: { token: jeton, notification: { title: baslik, body: govde }, data: veri } }) }).catch(() => null);
    if (x?.ok) n++;
  }
  return n;
}

/* ---------- Canlı oda (Durable Object) ile konuşma ---------- */
export async function odaYayini(env: Env, siparisId: string, mesaj: unknown) {
  const o = env.ODA.get(env.ODA.idFromName(siparisId));
  await o.fetch('https://oda/yayin', { method: 'POST', body: JSON.stringify(mesaj) }).catch(() => null);
}
