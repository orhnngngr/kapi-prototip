/* Canlı oda: her sipariş için bir Durable Object. Kurye konum gönderir, müşteri ve alıcı izler.
   'havuz' adlı oda, yeni işleri çevrimiçi kuryelere duyurur. Bağlantılar hibernasyonlu WebSocket. */
import { DurableObject } from 'cloudflare:workers';
import type { Env } from './ortak';

export class SiparisOdasi extends DurableObject<Env> {
  async fetch(req: Request) {
    const u = new URL(req.url);
    if (u.pathname === '/yayin') { this.yay(await req.text()); return new Response('ok') }
    if (req.headers.get('upgrade') !== 'websocket') return new Response('websocket bekleniyor', { status: 426 });
    const [istemci, sunucu] = Object.values(new WebSocketPair());
    const rol = u.searchParams.get('rol') || 'izleyici';
    this.ctx.acceptWebSocket(sunucu, [rol]);
    const son = await this.ctx.storage.get<string>('konum');
    if (son) sunucu.send(son);
    return new Response(null, { status: 101, webSocket: istemci });
  }
  async webSocketMessage(ws: WebSocket, mesaj: string | ArrayBuffer) {
    if (!this.ctx.getTags(ws).includes('kurye') || typeof mesaj !== 'string') return;
    let m: any; try { m = JSON.parse(mesaj) } catch { return }
    if (typeof m.lat !== 'number' || typeof m.lng !== 'number') return;
    const v = JSON.stringify({ tur: 'konum', lat: m.lat, lng: m.lng, yon: m.yon ?? null, hiz: m.hiz ?? null, z: Date.now() });
    await this.ctx.storage.put('konum', v);
    this.yay(v, ws);
  }
  webSocketClose(ws: WebSocket) { try { ws.close() } catch { } }
  private yay(v: string, haric?: WebSocket) {
    for (const w of this.ctx.getWebSockets()) if (w !== haric) try { w.send(v) } catch { }
  }
}
