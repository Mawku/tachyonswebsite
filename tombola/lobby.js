import { randomInt, randomUUID } from 'node:crypto';
import { awardPrizes, deal, draw, mark, reset } from './game.js';

export function createLobby(lan) {
  const rooms = new Map();
  const clients = new Map();
  const maxPlayers = 50;
  let lobbySnapshot = JSON.stringify({ type: 'lobby', rooms: [] });

  function code() {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    return Array.from({length: 5}, () => alphabet[randomInt(alphabet.length)]).join('');
  }
  function createRoom() {
    let id;
    do { id = code(); } while (rooms.has(id));
    const room = { id, round: 0, players: new Map(), interval: 5 };
    reset(room);
    rooms.set(id, room);
    return room;
  }
  function send(ws, data) {
    if (ws.readyState === 1) ws.send(JSON.stringify(data));
  }
  function error(ws, message) {
    send(ws, { type: 'error', message });
  }
  function broadcastLobby() {
    const listings = Array.from(rooms.values()).reverse().map(room => {
      const host = room.players.get(room.host);
      return {
        id: room.id,
        host: host.name,
        hostOnline: !!host.ws,
        players: Array.from(room.players.values()).filter(p => p !== host && p.ws).length,
        full: room.players.size > maxPlayers,
        phase: room.awards.Tombola ? 'finished' : room.drawn.length ? 'playing' : 'waiting'
      };
    });
    const snapshot = JSON.stringify({ type: 'lobby', rooms: listings });
    if (snapshot === lobbySnapshot) return;
    lobbySnapshot = snapshot;
    for (const [ws, connection] of clients) {
      if (!connection.player && ws.readyState === 1) ws.send(snapshot);
    }
  }
  function showLobby(ws) {
    ws.send(lobbySnapshot);
  }
  function broadcast(room) {
    const {id, host, drawn, awards, auto, interval, round} = room;
    const players = Array.from(room.players.values(), p =>
      ({ id: p.id, name: p.name, count: p.cards.length, online: !!p.ws }));
    for (const p of room.players.values()) {
      if (p.ws) send(p.ws, {type: 'state', id, round, host, drawn, awards, auto, interval,
        players, me: p.id, cards: p.cards, marked: [...p.marked]});
    }
    broadcastLobby();
  }
  function schedule(room) {
    clearTimeout(room.timer);
    if (!room.auto) return;
    room.timer = setTimeout(() => {
      draw(room);
      broadcast(room);
      schedule(room);
    }, room.interval * 1000);
  }
  function closeRoom(room, leavingSocket) {
    clearTimeout(room.timer);
    clearTimeout(room.expire);
    rooms.delete(room.id);
    broadcastLobby();
    for (const player of room.players.values()) {
      if (!player.ws) continue;
      const ws = player.ws;
      clients.set(ws, {});
      send(ws, { type: ws === leavingSocket ? 'left' : 'closed' });
      showLobby(ws);
    }
  }
  function disconnect(ws, leave = false) {
    const {room, player} = clients.get(ws);
    if (!player || player.ws !== ws) return;
    if (leave && room.host === player.id) return closeRoom(room, ws);
    player.ws = null;
    clients.set(ws, {});
    if (leave) room.players.delete(player.id);
    if (room.host === player.id) {
      room.auto = false;
      schedule(room);
      room.expire = setTimeout(() => closeRoom(room), 30000);
    }
    broadcast(room);
    if (leave) {
      send(ws, { type: 'left' });
      showLobby(ws);
    }
  }
  const clean = value => typeof value === 'string' ? value.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 20) : '';
  function join(ws, msg, hosting) {
    if (clients.get(ws).player) return;
    const room = hosting ? createRoom() : rooms.get(msg.id);
    if (!room) return send(ws, { type: 'missing' });
    let player = [...room.players.values()].find(p => p.token === msg.token);
    if (!player) {
      if (!hosting && !room.players.get(room.host).ws) return error(ws, 'Chi conduce si sta riconnettendo. Riprova tra poco.');
      if (room.players.size > maxPlayers) return error(ws, 'La sala è piena.');
      const name = clean(msg.name) || (hosting ? 'Babbo Natale' : 'Giocatore ' + room.players.size);
      player = {name, id: randomUUID(), token: randomUUID()};
      deal(player, !hosting && !room.awards.Tombola);
      if (player.cards.length && room.drawn.length) {
        const numbers = new Set(player.cards[0].flat());
        const earlierNumbers = room.drawn.filter(number => numbers.has(number));
        player.marked = new Set(earlierNumbers);
        if (earlierNumbers.length) awardPrizes(room, player, earlierNumbers.at(-1));
        if (room.awards.Tombola) schedule(room);
      }
      room.players.set(player.id, player);
    }
    const old = player.ws;
    player.ws = ws;
    if (old) old.close(4001, 'Sessione trasferita');
    clients.set(ws, {room, player});
    if (hosting) room.host = player.id;
    if (room.host === player.id) clearTimeout(room.expire);
    send(ws, { type:'joined', id:room.id, token:player.token, lan });
    broadcast(room);
  }

  function handle(ws, msg) {
    if (!msg || typeof msg.type !== 'string') return;
    if (msg.type === 'host' || msg.type === 'join') return join(ws, msg, msg.type === 'host');
    const {room, player} = clients.get(ws);
    if (!player || player.ws !== ws) return;
    const host = room.host === player.id;
    if (msg.type === 'leave') return disconnect(ws, true);
    if (msg.type === 'name') {
      const name = clean(msg.name);
      if (!name) return error(ws, 'Inserisci un nome.');
      player.name = name;
    } else if (msg.type === 'mark') {
      if (msg.round !== room.round || !mark(room, player, msg.number, msg.pressed)) return;
      if (room.awards.Tombola) schedule(room);
    } else if (msg.type === 'cards') {
      return error(ws, 'Ogni giocatore può avere una sola cartella.');
    } else {
      if (!host) return error(ws, 'Solo chi conduce può farlo.');
      const finished = room.awards.Tombola || room.drawn.length >= 90;
      switch (msg.type) {
        case 'draw':
          if (finished || room.auto || msg.index !== room.drawn.length || msg.round !== room.round) return;
          draw(room);
          break;
        case 'auto':
          if (finished) return;
          room.auto = msg.enabled === true;
          schedule(room);
          break;
        case 'interval':
          if (![3,5,8,10,15].includes(msg.seconds)) return;
          room.interval = msg.seconds;
          schedule(room);
          break;
        case 'reset':
          reset(room);
          schedule(room);
          break;
        default: return;
      }
    }
    broadcast(room);
  }

  return {
    open(ws) {
      clients.set(ws, {});
      showLobby(ws);
    },
    message(ws, raw) {
      if (typeof raw !== 'string' || raw.length > 2048) return;
      let msg;
      try { msg = JSON.parse(raw); } catch { return; }
      handle(ws, msg);
    },
    close(ws) {
      if (!clients.has(ws)) return;
      disconnect(ws);
      clients.delete(ws);
    }
  };
}
