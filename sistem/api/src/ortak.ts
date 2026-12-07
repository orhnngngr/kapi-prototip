/* Ortak yardımcılar: ortam, kimlik, özet, hata, para. */
import type { Context } from 'hono';

export interface Env {
  DB: D1Database;
  FOTO: R2Bucket;
  ODA: DurableObjectNamespace;
  ORTAM: string;                 // 'gelistirme' | 'canli'
  WEB_KOK: string;               // https://kapi... (alıcı bağlantısı, iyzico dönüşü)
  GOOGLE_MAPS_ANAHTAR?: string;
  IYZICO_ANAHTAR?: string; IYZICO_GIZLI?: string; IYZICO_ADRES?: string;   // sandbox: https://sandbox-api.iyzipay.com
  NETGSM_KULLANICI?: string; NETGSM_SIFRE?: string; NETGSM_BASLIK?: string;
  WA_JETON?: string; WA_DOGRULAMA?: string; WA_NUMARA_ID?: string;
  FCM_HESAP?: string;            // Firebase hizmet hesabı JSON (gizli)
  IZINLI_KAYNAK?: string;        // CORS: virgülle ayrılmış adresler
}
export type Kul = { id: string; rol: 'musteri' | 'kurye' | 'operator' | 'admin'; ad: string; telefon: string };
export type Ctx = Context<{ Bindings: Env; Variables: { kul: Kul } }>;

export const simdi = () => Date.now();
export const kimlik = (on = '') => on + crypto.randomUUID().replace(/-/g, '').slice(0, 20);
export const TL = (k: number) => Math.round(k * 100);          // TL -> kuruş
export const kurus2tl = (k: number) => Math.round(k) / 100;

export async function ozet(metin: string) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(metin));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
export async function hmacHex(gizli: string, metin: string) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(gizli), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const s = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(metin));
  return [...new Uint8Array(s)].map(x => x.toString(16).padStart(2, '0')).join('');
}
export const rastgeleSayi = (n: number) => { const a = new Uint32Array(n); crypto.getRandomValues(a); return [...a].map(x => x % 10).join('') };

export class Hata extends Error { constructor(public kod: number, mesaj: string) { super(mesaj) } }
export const hata = (kod: number, mesaj: string) => new Hata(kod, mesaj);

export function telefonDuzelt(t: string) {
  const d = (t || '').replace(/\D/g, '');
  const n = d.startsWith('90') ? d.slice(2) : d.startsWith('0') ? d.slice(1) : d;
  if (!/^5\d{9}$/.test(n)) throw hata(400, 'Geçerli bir cep telefonu gir (5xx xxx xx xx).');
  return '+90' + n;
}

export const siparisKodu = () => 'KP-' + rastgeleSayi(4) + '-' + rastgeleSayi(4);

export async function json<T = any>(c: Ctx): Promise<T> {
  try { return await c.req.json() } catch { throw hata(400, 'Gövde JSON olmalı.') }
}

/** Istanbul'da Avrupa mı Anadolu yakası mı? Boğaz'ın yaklaşık orta hattına göre. */
const BOGAZ: [number, number][] = [[41.25, 29.13], [41.2, 29.115], [41.17, 29.08], [41.12, 29.07], [41.085, 29.058], [41.06, 29.045], [41.045, 29.033], [41.025, 29.008], [41.005, 28.995], [40.98, 28.99], [40.8, 28.99]];
export function avrupaMi(lat: number, lng: number) {
  for (let i = 1; i < BOGAZ.length; i++) {
    const [la1, ln1] = BOGAZ[i - 1], [la2, ln2] = BOGAZ[i];
    if (lat <= la1 && lat >= la2) { const t = (la1 - lat) / (la1 - la2); return lng < ln1 + (ln2 - ln1) * t }
  }
  return lng < (lat > 41.25 ? 29.13 : 28.99);
}
export function kusUcusu(a: [number, number], b: [number, number]) {
  const R = 6371, r = Math.PI / 180, dLa = (b[0] - a[0]) * r, dLn = (b[1] - a[1]) * r;
  const x = Math.sin(dLa / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLn / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
