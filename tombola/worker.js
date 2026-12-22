import { DurableObject } from 'cloudflare:workers';
import { createLobby } from './lobby.js';

const pagePath = '/tombola';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === pagePath) {
      url.pathname += '/';
      return Response.redirect(url, 308);
    }

    // The Cloudflare route also matches other paths beginning with "tombola".
    if (!url.pathname.startsWith(pagePath + '/')) return fetch(request);

    const path = url.pathname.slice(pagePath.length);
    if (path === '/socket') {
      const origin = request.headers.get('Origin');
      if (origin && origin !== url.origin) {
        return new Response('Origine non consentita', { status: 403 });
      }
      if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
        return new Response('WebSocket richiesto', { status: 426 });
      }
      return env.LOBBY.getByName('tombola').fetch(request);
    }

    url.pathname = path;
    return env.ASSETS.fetch(new Request(url, request));
  }
};

export class TombolaLobby extends DurableObject {
  lobby = createLobby();

  fetch() {
    const { 0: client, 1: server } = new WebSocketPair();
    server.accept();
    server.addEventListener('message', event => this.lobby.message(server, event.data));
    server.addEventListener('close', () => {
      this.lobby.close(server);
      server.close();
    });
    server.addEventListener('error', () => this.lobby.close(server));
    this.lobby.open(server);
    return new Response(null, { status: 101, webSocket: client });
  }
}
