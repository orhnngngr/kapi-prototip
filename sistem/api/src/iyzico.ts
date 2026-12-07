/* iyzico istemcisi (IYZWSv2 imzası). Anahtar tanımlı değilse ve ortam geliştirme ise
   "deneme kipi" çalışır: gerçek istek atılmaz, başarılı yanıt üretilir. Canlıda anahtarsız ödeme reddedilir.
   Akış: kartta bloke (ön provizyon) -> teslimde tahsil (postauth) -> gerekirse iade / iptal.
   Pazaryeri: her sepet kaleminde kuryenin alt üye işyeri anahtarı ve payı yazılır; iyzico payı kuryeye aktarır. */
import { Env, hmacHex, hata, kimlik } from './ortak';

const kp = (k: number) => (k / 100).toFixed(2);   // kuruş -> "123.45"

export const denemeKipi = (env: Env) => !env.IYZICO_ANAHTAR;

async function istek(env: Env, yol: string, govde: Record<string, unknown>) {
  if (denemeKipi(env)) {
    if (env.ORTAM === 'canli') throw hata(503, 'Ödeme servisi tanımlı değil.');
    return { status: 'success', deneme: true, paymentId: kimlik('dp_'), token: kimlik('dt_'), paymentStatus: 'SUCCESS', itemTransactions: [], checkoutFormContent: '' } as any;
  }
  const rnd = kimlik(), metin = JSON.stringify(govde);
  const imza = await hmacHex(env.IYZICO_GIZLI!, rnd + yol + metin);
  const yetki = 'IYZWSv2 ' + btoa('apiKey:' + env.IYZICO_ANAHTAR + '&randomKey:' + rnd + '&signature:' + imza);
  const r = await fetch((env.IYZICO_ADRES || 'https://sandbox-api.iyzipay.com') + yol, { method: 'POST', body: metin, headers: { 'content-type': 'application/json', authorization: yetki, 'x-iyzi-rnd': rnd } });
  const j: any = await r.json();
  if (j.status !== 'success') throw hata(402, 'Ödeme: ' + (j.errorMessage || 'reddedildi'));
  return j;
}

export interface Alici { id: string; ad: string; telefon: string; adres: string; ip: string }
export interface Kalem { id: string; ad: string; tutar: number; altUye?: string | null; altUyeTutar?: number }

/** Kartta bloke için iyzico ödeme formunu başlatır (3D Secure dahil). Yanıttaki form içeriği uygulamada gösterilir. */
export async function blokeBaslat(env: Env, o: { siparisId: string; tutar: number; alici: Alici; kalemler: Kalem[]; donus: string; kartAnahtari?: string | null }) {
  const [ad, ...soy] = (o.alici.ad || 'KAPI Müşteri').split(' ');
  const adres = { contactName: o.alici.ad || 'KAPI Müşteri', city: 'Istanbul', country: 'Turkey', address: o.alici.adres };
  return istek(env, '/payment/iyzipos/checkoutform/initialize/preauth/ecom', {
    locale: 'tr', conversationId: o.siparisId, price: kp(o.tutar), paidPrice: kp(o.tutar), currency: 'TRY', basketId: o.siparisId,
    paymentGroup: 'PRODUCT', callbackUrl: o.donus, enabledInstallments: [1], cardUserKey: o.kartAnahtari || undefined,
    buyer: { id: o.alici.id, name: ad, surname: soy.join(' ') || ad, gsmNumber: o.alici.telefon, email: o.alici.id + '@musteri.kapi', identityNumber: '11111111111', registrationAddress: o.alici.adres, ip: o.alici.ip, city: 'Istanbul', country: 'Turkey' },
    shippingAddress: adres, billingAddress: adres,
    basketItems: o.kalemler.map(k => ({ id: k.id, name: k.ad, category1: 'Kurye', itemType: 'VIRTUAL', price: kp(k.tutar), subMerchantKey: k.altUye || undefined, subMerchantPrice: k.altUye ? kp(k.altUyeTutar || 0) : undefined })),
  });
}

/** Ödeme formu dönüşünde sonucu iyzico'dan doğrular. */
export const formSonucu = (env: Env, token: string) => istek(env, '/payment/iyzipos/checkoutform/auth/ecom/detail', { locale: 'tr', token });

/** Blokeyi tahsile çevirir (teslimde). Tutar blokeden az olabilir, fazla olamaz. */
export const tahsil = (env: Env, odemeId: string, tutar: number) => istek(env, '/payment/postauth', { locale: 'tr', paymentId: odemeId, paidPrice: kp(tutar), currency: 'TRY' });

/** Tahsil edilmemiş blokeyi tamamen bırakır (iptal). */
export const blokeBirak = (env: Env, odemeId: string) => istek(env, '/payment/cancel', { locale: 'tr', paymentId: odemeId });

/** Tahsil edilmiş ödemeden kısmi ya da tam iade. */
export const iade = (env: Env, odemeId: string, tutar: number) => istek(env, '/v2/payment/refund', { locale: 'tr', paymentId: odemeId, price: kp(tutar), currency: 'TRY' });

/** Kayıtlı kartla, kullanıcı onayı uygulamada alınmış ek tahsilat (adres farkı, sapma). */
export async function ekTahsilat(env: Env, o: { siparisId: string; tutar: number; alici: Alici; kartAnahtari: string; kartJetonu: string; aciklama: string }) {
  const adres = { contactName: o.alici.ad, city: 'Istanbul', country: 'Turkey', address: o.alici.adres };
  return istek(env, '/payment/auth', {
    locale: 'tr', conversationId: o.siparisId + '-ek', price: kp(o.tutar), paidPrice: kp(o.tutar), currency: 'TRY', installment: 1, paymentChannel: 'MOBILE', paymentGroup: 'PRODUCT',
    paymentCard: { cardUserKey: o.kartAnahtari, cardToken: o.kartJetonu },
    buyer: { id: o.alici.id, name: o.alici.ad, surname: o.alici.ad, gsmNumber: o.alici.telefon, email: o.alici.id + '@musteri.kapi', identityNumber: '11111111111', registrationAddress: o.alici.adres, ip: o.alici.ip, city: 'Istanbul', country: 'Turkey' },
    shippingAddress: adres, billingAddress: adres,
    basketItems: [{ id: o.siparisId + '-ek', name: o.aciklama, category1: 'Kurye', itemType: 'VIRTUAL', price: kp(o.tutar) }],
  });
}

/** Kuryeyi alt üye işyeri olarak kaydeder (bireysel). */
export async function altUyeKaydet(env: Env, k: { id: string; ad: string; telefon: string; iban: string; tckn: string; adres: string }) {
  const [ad, ...soy] = k.ad.split(' ');
  return istek(env, '/onboarding/submerchant', { locale: 'tr', conversationId: k.id, subMerchantExternalId: k.id, subMerchantType: 'PERSONAL', address: k.adres, contactName: ad, contactSurname: soy.join(' ') || ad, email: k.id + '@kurye.kapi', gsmNumber: k.telefon, name: k.ad, iban: k.iban, identityNumber: k.tckn, currency: 'TRY' });
}

/** Pazaryerinde kalemi onaylar: kuryenin payı onaydan sonra hesabına aktarılır. */
export const kalemOnayla = (env: Env, kalemIslemId: string) => istek(env, '/payment/iyzipos/item/approve', { locale: 'tr', paymentTransactionId: kalemIslemId });
