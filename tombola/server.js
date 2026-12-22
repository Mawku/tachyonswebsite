import { networkInterfaces } from 'node:os';
import { createLobby } from './lobby.js';

let interfaces = [];
try { interfaces = Object.values(networkInterfaces()).flat(); } catch { // LAN discovery may be unavailable in containers.
}
const addresses = interfaces.filter(n => n.family === 'IPv4' && !n.internal)
  .sort((a,b) => Number(b.address.startsWith('192.168.')) - Number(a.address.startsWith('192.168.')));
const lan = addresses[0]?.address;

const lobby = createLobby(lan);

export const server = Bun.serve({
  hostname: process.env.HOST || '0.0.0.0',
  port: Number(process.env.PORT ?? 3000),
  fetch(req, server) {
    const url = new URL(req.url);
    if (url.pathname === '/tombola') {
      url.pathname += '/';
      return Response.redirect(url, 308);
    }
    const path = url.pathname.startsWith('/tombola/') ? url.pathname.slice('/tombola'.length) : url.pathname;
    if (path === '/socket') {
      const origin = req.headers.get('origin');
      if (origin && !['http://' + url.host, 'https://' + url.host].includes(origin))
        return new Response('Origine non consentita', { status: 403 });
      if (server.upgrade(req, {data:{}})) return;
      return new Response('WebSocket richiesto', {status:426});
    }
    const file = path === '/' ? 'index.html' : path.slice(1);
    if (!/^[\w-]+\.(html|js|css|png|webp|woff2|txt)$/.test(file)) return new Response(null, {status:404});
    return new Response(Bun.file(import.meta.dir + '/../tachyons/tombola/' + file), {
      headers: {'Content-Security-Policy': "default-src 'self'; connect-src 'self' ws: wss:; object-src 'none'; frame-ancestors 'none'"}});
  },
  websocket: {
    idleTimeout: 120, sendPings:true, maxPayloadLength: 2048,
    ...lobby
  }
});
console.log('Tombola di Natale · http://localhost:' + server.port);
if (lan && (!process.env.HOST || process.env.HOST === '0.0.0.0')) console.log('Rete locale · http://' + lan + ':' + server.port);
