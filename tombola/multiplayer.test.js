import { test, expect } from 'bun:test';

let url;
const clients = [];
async function connect() {
  const ws = new WebSocket(url);
  clients.push(ws);
  const messages = [];
  ws.onmessage = ({data}) => messages.push(JSON.parse(data));
  async function next(type, condition = () => true) {
    for (let tries = 0; tries < 1000; tries++) {
      const i = messages.findIndex(msg => msg.type === type && condition(msg));
      if (i !== -1) return messages.splice(i,1)[0];
      await Bun.sleep(5);
    }
    throw new Error('Messaggio mancante ' + type);
  }
  function send(type, args = {}) { ws.send(JSON.stringify({type, ...args})); }
  await new Promise((ok,fail) => {ws.onopen=ok;ws.onerror=fail;});
  async function enter(type, args) {
    send(type, args);
    const joined = await next('joined');
    const state = await next('state');
    return { ws, next, send, joined, state };
  }
  return { ws, next, send, enter };
}
async function player(id, name, token) {
  const client = await connect();
  return client.enter('join', { id, name, token });
}
test('Lobby pubblica, cartella unica, segni manuali, ingresso tardivo e rivincita', async () => {
  url = process.env.TEST_TOMBOLA_SOCKET;
  let server;
  if (!url) {
    process.env.HOST = '127.0.0.1';
    process.env.PORT = '0';
    ({ server } = await import('./server.js'));
    url = 'ws://127.0.0.1:' + server.port + '/tombola/socket';
  }
  try {
    const lobby = await connect();
    expect((await lobby.next('lobby')).rooms).toEqual([]);
    const creator = await connect();
    creator.send('join', { name: 'Anna' });
    await creator.next('missing');
    const a = await creator.enter('host', { name: 'Anna' });
    const id = a.state.id;
    expect(a.state.host).toBe(a.state.me);
    expect(a.state.cards).toEqual([]);
    expect((await lobby.next('lobby')).rooms).toEqual([
      { id, host: 'Anna', hostOnline: true, players: 0, full: false, phase: 'waiting' }
    ]);
    const b = await player(id, 'Pietro');
    const listing = await lobby.next('lobby', msg => msg.rooms[0]?.players === 1);
    expect(listing.rooms[0].id).toBe(id);
    expect(b.state.players).toHaveLength(2);
    expect(b.state.players[0].cards).toBeUndefined();
    expect(b.state.cards).toHaveLength(1);
    expect(b.state.marked).toEqual([]);
    b.send('draw',{index:0,round:1});
    await b.next('error');
    b.send('cards',{id:a.state.me,count:5});
    await b.next('error');
    a.send('cards',{id:b.state.me,count:3});
    await a.next('error');
    a.send('interval',{seconds:3});
    a.send('auto',{enabled:true});
    const first = await b.next('state',s=>s.drawn.length===1);
    await lobby.next('lobby', msg => msg.rooms[0]?.phase === 'playing');
    a.send('auto',{enabled:false});
    expect((await a.next('state',s=>!s.auto && s.drawn.length===1)).drawn).toEqual(first.drawn);
    let midGame;
    for (let i = 1; i < 76; i++) {
      a.send('draw', { index: i, round: 1 });
      midGame = await b.next('state', s => s.drawn.length === i + 1);
    }
    expect(midGame.marked).toEqual([]);
    expect(midGame.awards).toEqual({});
    const d = await player(id,'Marco');
    expect(d.state.cards).toHaveLength(1);
    const lateNumbers = d.state.cards[0].flat().filter(Boolean);
    const earlierNumber = lateNumbers.find(number => midGame.drawn.includes(number));
    expect(d.state.marked).toEqual([]);
    expect(d.state.awards).toEqual({});
    d.send('mark', { number: earlierNumber, pressed: true, round: 1 });
    const marked = await d.next('state', s => s.marked.length === 1);
    expect(marked.marked).toEqual([earlierNumber]);
    a.send('draw', { index: 76, round: 1 });
    expect((await d.next('state', s => s.drawn.length === 77)).marked).toEqual([earlierNumber]);
    expect((await b.next('state', s => s.drawn.length === 77)).marked).toEqual([]);
    a.send('reset');
    const clean = await b.next('state', s => s.round === 2);
    await d.next('state', s => s.round === 2);
    expect(clean.marked).toEqual([]);
    for (let i = 0; i < 90; i++) {
      a.send('draw', { index: i, round: 2 });
      const state = await b.next('state', s => s.drawn.length === i + 1 && s.round === 2);
      expect(state.marked).toEqual([]);
      expect(state.awards).toEqual({});
    }
    expect((await d.next('state', s => s.round === 2 && s.drawn.length === 90)).marked).toEqual([]);
    const numbers = clean.cards[0].flat().filter(Boolean);
    b.send('mark', { number: numbers[0], pressed: true, round: 2 });
    await b.next('state', s => s.marked.length === 1);
    b.ws.close();
    const c = await player(id, '', b.joined.token);
    expect(c.state.cards).toEqual(clean.cards);
    expect(c.state.me).toBe(b.state.me);
    expect(c.state.marked).toEqual([numbers[0]]);
    for (const number of numbers.slice(1)) c.send('mark', { number, pressed: true, round: 2 });
    const last = await a.next('state', s => s.awards.Tombola);
    expect(last.awards.Tombola[0].id).toBe(c.state.me);
    expect(last.drawn).toEqual((await d.next('state',s=>s.awards.Tombola)).drawn);
    await lobby.next('lobby', msg => msg.rooms[0]?.phase === 'finished');
    a.send('reset');
    expect((await d.next('state',s=>s.round===3)).cards).toHaveLength(1);
    expect((await a.next('state', s => s.round === 3)).cards).toEqual([]);
    await lobby.next('lobby', msg => msg.rooms[0]?.phase === 'waiting' && msg.rooms[0]?.players === 2);
    a.ws.close();
    await lobby.next('lobby', msg => msg.rooms[0]?.hostOnline === false);
    const resumed = await player(id, '', a.joined.token);
    expect(resumed.state.host).toBe(a.state.me);
    expect(resumed.state.cards).toEqual([]);
    await lobby.next('lobby', msg => msg.rooms[0]?.hostOnline === true);
    c.send('leave');
    await c.next('left');
    await lobby.next('lobby', msg => msg.rooms[0]?.players === 1);
    resumed.send('leave');
    await d.next('closed');
    await lobby.next('lobby', msg => msg.rooms.length === 0);
    const returnedLobby = await resumed.next('lobby', msg => msg.rooms.length === 0);
    expect(returnedLobby.rooms).toEqual([]);
  } finally {clients.forEach(ws=>ws.close()); server?.stop(true);}
},15000);
