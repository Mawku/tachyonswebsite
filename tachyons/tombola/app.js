import { felt } from "./felt.js";
import { icon } from './icons.js';
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const prizes = ['Ambo','Terno','Quaterna','Cinquina','Tombola'];
const escape = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const localName = () => localStorage.getItem('nome') || '';
const session = id => 'tombola.' + id;
const baseUrl = new URL('./', import.meta.url);
let roomId = new URLSearchParams(location.search).get('sala')?.toUpperCase() || '';
let socket, state, lan, sound = localStorage.getItem('suono') !== 'off';
let timer, audio, dialogType, retry = 500;
let finishEntry;
const dialog = $('dialog');
const isHost = () => state && state.host === state.me;
const done = () => Boolean(state.awards.Tombola);
const exhausted = () => state.drawn.length === 90;
const me = () => state.players.find(p => p.id === state.me);
const current = () => state?.drawn.at(-1);

function notify(text) {
  clearTimeout(timer);
  $('#toast').textContent = text;
  $('#toast').hidden = false;
  timer = setTimeout(() => $('#toast').hidden = true, 3200);
}
function modal(title, content, type = '') {
  dialogType = type;
  $('#modalTitle').textContent = title;
  $('#details').innerHTML = content;
  if (!dialog.open) dialog.showModal();
  dialog.querySelector('input:not([readonly])')?.focus();
}
dialog.oncancel = e => { if (finishEntry) e.preventDefault(); };
dialog.onclick = e => { if (e.target === dialog && !finishEntry) dialog.close(); };
$('.close').onclick = () => dialog.close();

function send(type, extra = {}) {
  if (socket?.readyState !== WebSocket.OPEN) return notify('In attesa della connessione…');
  socket.send(JSON.stringify({type, ...extra}));
}
function enter(id, name) {
  send('join', {id, token:sessionStorage.getItem(session(id)), name});
}
function entryForm(id, phase) {
  const hosting = !id;
  modal(hosting ? 'Crea una sala pubblica' : 'Entra nella sala', `
    ${phase === 'playing' ? '<p>Entri subito con una cartella senza segni. Apri <b>Precedenti</b> per controllare i numeri già usciti.</p>' : ''}
    ${phase === 'finished' ? '<p>Riceverai la tua cartella all’inizio della rivincita.</p>' : ''}
    <form>
    <label>Il tuo nome<input required maxlength="20" name="player" autocomplete="nickname" value="${escape(localName())}" placeholder="Es. Sofia"></label>
    <p id="joinError" role="alert" hidden></p>
    <button class="gold" type="submit">${hosting ? 'Crea sala' : 'Entra come giocatore'}</button></form>`, 'entry');
  const form = $('#details form');
  form.onsubmit = e => {
    e.preventDefault();
    if (finishEntry) return;
    const name = form.elements.player.value.trim();
    if (!name) return entryError('Scrivi il tuo nome.');
    if (socket?.readyState !== WebSocket.OPEN) {
      return entryError('Connessione al server in corso. Riprova tra poco.');
    }
    localStorage.setItem('nome', name);
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    form.setAttribute('aria-busy', 'true');
    $('#joinError').hidden = true;
    $('.close').disabled = true;
    const label = submit.textContent;
    submit.textContent = hosting ? 'Creazione in corso…' : 'Ingresso in corso…';
    const timeout = setTimeout(() => {
      finishEntry();
      entryError('Il server non ha risposto. Riprova tra poco.');
      socket.close();
    }, 10000);
    finishEntry = () => {
      clearTimeout(timeout);
      finishEntry = undefined;
      submit.disabled = false;
      submit.textContent = label;
      form.removeAttribute('aria-busy');
      $('.close').disabled = false;
    };
    if (hosting) send('host', { name });
    else enter(id, name);
  };
}
function entryError(message) {
  const error = $('#joinError');
  error.textContent = message;
  error.hidden = false;
}
function showGame(inGame) {
  $('#lobby').hidden = inGame;
  $('#game').hidden = $('#gameTools').hidden = $('#gameFooter').hidden = !inGame;
}
function returnToLobby() {
  const wasInGame = Boolean(state);
  if (roomId) sessionStorage.removeItem(session(roomId));
  state = null;
  roomId = '';
  history.replaceState(null, '', baseUrl.pathname);
  if (dialog.open) dialog.close();
  if (document.body.classList.contains('full')) $('#expand').click();
  showGame(false);
  if (wasInGame) $('#host').focus();
}
function renderLobby(rooms) {
  const phases = { waiting: 'In attesa', playing: 'In corso', finished: 'In attesa della rivincita' };
  const focused = document.activeElement?.dataset.join;
  $('#rooms').innerHTML = rooms.map(room => {
    const status = !room.hostOnline ? 'Host in riconnessione' : room.full ? 'Sala piena' : phases[room.phase];
    return `
      <li class="lobby-room">
        <div class="lobby-room-icon">${felt(8)}</div>
        <div class="lobby-room-info">
          <h3>Sala di ${escape(room.host)}</h3>
          <p>${room.id} <span aria-hidden="true">·</span> ${room.players} ${room.players === 1 ? 'giocatore' : 'giocatori'}</p>
          <span class="room-phase" data-phase="${room.hostOnline && !room.full ? room.phase : 'unavailable'}">${status}</span>
        </div>
        <button class="join-room" data-join="${room.id}" data-phase="${room.phase}"
          aria-label="Entra nella sala di ${escape(room.host)} (${room.id})" ${!room.hostOnline || room.full ? 'disabled' : ''}>
          Entra ${icon('right')}
        </button>
      </li>`;
  }).join('');
  $('#roomsCount').textContent = rooms.length ? String(rooms.length) : '';
  $('#lobbyStatus').textContent = rooms.length ? '' : 'Nessuna sala aperta. Crea una sala per iniziare.';
  $('#lobbyStatus').hidden = rooms.length > 0;
  if (focused) ($$('button[data-join]').find(b => b.dataset.join === focused && !b.disabled) || $('#host')).focus();
}
$('#host').onclick = () => entryForm();
$('#rooms').onclick = e => {
  const button = e.target.closest('button[data-join]');
  if (button && !button.disabled) entryForm(button.dataset.join, button.dataset.phase);
};
function connect() {
  const socketUrl = new URL('socket', baseUrl);
  socketUrl.protocol = baseUrl.protocol === 'https:' ? 'wss:' : 'ws:';
  socket = new WebSocket(socketUrl);
  socket.onopen = () => {
    retry = 500;
    $('#status').hidden = true;
    if (roomId && sessionStorage.getItem(session(roomId))) enter(roomId);
    else if (roomId && !dialog.open) entryForm(roomId);
  };
  socket.onmessage = ({data}) => {
    const msg = JSON.parse(data);
    switch (msg.type) {
      case 'missing':
        finishEntry?.();
        returnToLobby();
        return notify('Questa sala non è più disponibile.');
      case 'error':
        finishEntry?.();
        if (dialog.open && dialogType === 'entry') entryError(msg.message);
        else notify(msg.message);
        return;
      case 'lobby':
        return renderLobby(msg.rooms);
      case 'joined':
        finishEntry?.();
        lan = msg.lan;
        roomId = msg.id;
        sessionStorage.setItem(session(roomId), msg.token);
        history.replaceState(null, '', baseUrl.pathname + '?sala=' + roomId);
        if (dialog.open) dialog.close();
        return;
      case 'left':
        return returnToLobby();
      case 'closed':
        returnToLobby();
        return notify('La sala è stata chiusa.');
      case 'state':
        update(msg);
    }
  };
  socket.onclose = e => {
    if (finishEntry) {
      finishEntry();
      entryError('La connessione si è interrotta. Riprova tra poco.');
    }
    $('#rooms').replaceChildren();
    $('#roomsCount').textContent = '';
    $('#lobbyStatus').hidden = false;
    $('#lobbyStatus').textContent = 'Server non raggiungibile. Riconnessione alla lobby…';
    $('#draw').disabled = true;
    $$('.ticket button').forEach(button => { button.disabled = true; });
    $('#status').hidden = false;
    if (e.code === 4001) {
      $('#status').textContent = 'Hai aperto la partita in un’altra scheda. Ricarica per riprenderla qui.';
      return;
    }
    $('#status').textContent = 'Connessione interrotta. Riconnessione…';
    setTimeout(connect, retry);
    retry = Math.min(8000, retry * 2);
  };
}
document.addEventListener('pointerdown', () => {
  if (!window.AudioContext) return;
  audio ??= new AudioContext();
  if (audio.state === 'suspended') audio.resume();
});
function chime(win) {
  if (!sound || !audio) return;
  (win ? [523,659,784,1047] : [659,880]).forEach((freq,i) => {
    const osc = audio.createOscillator(), gain = audio.createGain(), t = audio.currentTime + i * .12;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(.08, t);
    gain.gain.exponentialRampToValueAtTime(.001,t+.7);
    osc.connect(gain).connect(audio.destination);
    osc.start(t); osc.stop(t+.75);
  });
}
function renderSound() {
  $('#sound').innerHTML = icon(sound ? 'sound' : 'mute');
  $('#sound').title = sound ? 'Disattiva suoni' : 'Attiva suoni';
  $('#sound').setAttribute('aria-label', $('#sound').title);
}
$('#sound').onclick = () => {
  sound = !sound;
  localStorage.setItem('suono', sound ? 'on' : 'off');
  renderSound();
  if (sound) chime(false);
};
function view(name) {
  $$('[data-view]').forEach(button => {
    const selected = name === button.dataset.view;
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', selected);
    $('#' + button.dataset.view).hidden = !selected;
  });
}
$$('[data-view]').forEach(b => b.onclick = () => view(b.dataset.view));
$('#expand').onclick = () => {
  const full = document.body.classList.toggle('full');
  $('#expand').innerHTML = icon(full ? 'x' : 'expand');
  $('#expand').title = full ? 'Riduci' : 'Espandi';
  $('#expand').setAttribute('aria-label', $('#expand').title);
};
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !dialog.open && document.body.classList.contains('full')) $('#expand').click();
});
$('#cards').onclick = e => {
  const button = e.target.closest('button[data-number]');
  if (!button || button.disabled) return;
  const number = Number(button.dataset.number);
  if (!state.drawn.includes(number)) return notify(`Il ${number} non è ancora uscito.`);
  send('mark', {
    number,
    pressed: button.getAttribute('aria-pressed') === 'false',
    round: state.round
  });
};
function renderCard() {
  const card = state.cards[0];
  if (!card) {
    $('#cards').innerHTML = isHost() ? '' : '<p>Partita conclusa. Riceverai una cartella alla prossima partita.</p>';
    return;
  }
  const tiles = card.flat().map(number => {
    if (number === null) return '<i aria-hidden="true"></i>';
    return `<button type="button" data-number="${number}" aria-pressed="false">${number}</button>`;
  }).join('');
  $('#cards').innerHTML = `<article>
    <div class="line"><h3>La mia cartella</h3><span id="markCount" aria-live="polite"></span></div>
    <div class="ticket" aria-label="Numeri della tua cartella">${tiles}</div>
    <p>Tocca i numeri estratti per segnarli. Tocca di nuovo per togliere il segno.</p>
    </article>`;
}
function updateMarks() {
  if (!state.cards.length) return;
  const marked = new Set(state.marked);
  $('#markCount').textContent = `${marked.size} / 15`;
  for (const button of $$('.ticket button')) {
    const pressed = marked.has(Number(button.dataset.number));
    button.classList.toggle('hit', pressed);
    button.setAttribute('aria-pressed', String(pressed));
    button.disabled = done();
  }
}
function renderPlayers() {
  $('#players').innerHTML = `<div class="line"><h3>Giocatori</h3></div>` +
    state.players.map(p => `<div class="line person">
    <span><span class="dot ${p.online?'':'offline'}" title="${p.online?'Online':'Disconnesso'}"></span>
    ${escape(p.name)} ${p.id === state.me?'(tu)':''} ${p.id === state.host?'<small>Conduce</small>':''}</span>
    ${p.id === state.host ? '' : `<span>${p.count ? '1 cartella' : 'Spettatore'}</span>`}</div>`).join('');
}
function winningNames(key) {
  const awards = state.awards[key] || [];
  return [...new Set(awards.map(a => state.players.find(p => p.id === a.id)?.name || a.name))].join(', ');
}
function renderResult() {
  $('#number').textContent = current() || '?';
  $('#progress').innerHTML = '<strong>' + state.drawn.length + '</strong> / 90 estratti';
  $('#recent').innerHTML = Array.from({length:5}, (_,i) => {
    const n = state.drawn.at(-i-2);
    return n ? '<b>'+ n +'</b>' : '<span>–</span>';
  }).join('');
  $('#prizes').innerHTML = prizes.map((key,i) => `
    <button data-prize="${key}" class="${state.awards[key]?'won':''}">${felt(i+3)}
    <span>${key}<small>${escape(winningNames(key)) || 'In palio'}</small></span></button>`).join('');
  $('#draw').disabled = !isHost() || (exhausted() && !done());
  $('#draw').innerHTML = done() ? (isHost() ? icon('reset')+'Nuova partita' : 'Partita conclusa') :
    exhausted() ? 'Segnate gli ultimi numeri' : !isHost() ? 'Estrae chi conduce' :
    state.auto ? icon('pause')+'Pausa' : icon('shuffle')+'Estrai numero';
  $('#auto').setAttribute('aria-checked', state.auto);
  $('#auto').disabled = $('#speed select').disabled = !isHost() || done() || exhausted();
  $('#speed select').value = state.interval;
}
function update(next) {
  const old = state;
  state = next;
  showGame(true);
  if (!old) {
    view(isHost() ? 'board' : 'cards');
    $('#game').focus();
  }
  const drawn = new Set(state.drawn);
  $('#code').textContent = roomId;
  $('#numPlayers').textContent = state.players.length - 1;
  $('[data-view="cards"]').hidden = isHost();
  $('#username').textContent = me().name;
  $('#role').textContent = isHost() ? 'Conduci tu' : state.cards.length ? 'Giocatore' : 'Spettatore';
  $('#reset').hidden = !isHost();
  $$('#board b').forEach((tile, i) => {
    tile.classList.toggle('hit',drawn.has(i+1));
    tile.classList.toggle('last',current() === i+1);
    tile.setAttribute('aria-label', (i+1) + (drawn.has(i+1)?' estratto':''));
  });
  if (!old || old.round !== state.round || old.me !== state.me) renderCard();
  updateMarks();
  renderPlayers();
  renderResult();
  if (dialog.open && dialogType === 'history') showHistory();
  if (!old || old.round !== state.round) {
    if (old) notify('Nuova partita! Cartelle distribuite.');
    return;
  }
  const wins = prizes.filter(key => state.awards[key] && !old.awards[key]);
  if (wins.length) {
    chime(true);
    if (wins.includes('Tombola')) showPrize('Tombola');
    else notify(wins.map(key => key + '! ' + winningNames(key)).join(' · '));
  }
  if (current() && current() !== old.drawn.at(-1)) {
    chime(false);
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      $('#bauble').animate([{transform:'scale(.83) rotate(-8deg)'},{transform:'scale(1.05)'},{transform:'scale(1)'}],{duration:420});
    if (exhausted()) notify('Tutti i numeri sono usciti. Puoi ancora completare la cartella.');
  }
}
$('#draw').onclick = () => {
  if (done()) confirmReset();
  else if (state.auto) send('auto',{enabled:false});
  else send('draw',{index:state.drawn.length, round:state.round});
};
$('#auto').onclick = () => send('auto',{enabled:!state.auto});
$('#speed select').onchange = e => send('interval',{seconds:Number(e.target.value)});
function showPrize(key) {
  const i = prizes.indexOf(key);
  const items = state.awards[key];
  const rule = i === 4 ? 'Completa tutti i 15 numeri di una cartella.' : 'Completa ' + (i+2) + ' numeri sulla stessa riga.';
  modal(key + (items ? '!' : ''), `
    ${felt(i+3, "present")}
    ${items ? items.map(a => `<p><b>${escape(state.players.find(p=>p.id === a.id)?.name || a.name)}</b> · Numero ${a.number}</p>`).join('') : '<p>Premio in palio. '+rule+'</p>'}
    ${i===4 && done() && isHost()?'<button class="red" id="again">Nuova partita</button>':''}`);
  if ($('#again')) $('#again').onclick = confirmReset;
}
$('#prizes').onclick = e => {
  const key = e.target.closest('button')?.dataset.prize;
  if (key) showPrize(key);
};
function showHistory() {
  if (!state) return;
  modal('Cronologia', state.drawn.length ? '<p>Dal più recente al primo estratto</p><div class="history">' +
    state.drawn.toReversed().map(n=>'<b>'+n+'</b>').join('') + '</div>' : '<p>Nessun numero estratto.</p>', 'history');
}
$('#history').onclick = showHistory;
function confirmReset() {
  modal('Nuova partita', '<p>Vuoi azzerare il tabellone e distribuire nuove cartelle a tutti i giocatori della sala?</p><button class="red" id="confirm">Inizia nuova partita</button>');
  $('#confirm').onclick = () => { send('reset'); dialog.close(); };
}
$('#reset').onclick = confirmReset;
async function copy(value, message) {
  try {
    await navigator.clipboard.writeText(value);
    notify(message);
    return true;
  } catch {
    const input = document.createElement('textarea');
    (dialog.open ? dialog : document.body).append(input);
    input.value = value;
    input.select();
    const result = document.execCommand('copy');
    input.remove();
    if (result) notify(message);
    return result;
  }
}
$('#room').onclick = async () => {
  if (state && !await copy(roomId, 'Codice sala copiato')) $('#invite').click();
};
$('#invite').onclick = () => {
  if (!state) return;
  const url = new URL(location.href);
  if (lan && ['localhost','127.0.0.1','[::1]'].includes(url.hostname)) url.hostname = lan;
  modal('Invita a giocare', `
    <p>Condividi il link o il codice della sala.</p><div class="bigcode">${roomId}</div>
    <input aria-label="Link di invito" readonly value="${escape(url.href)}">
    <button class="gold" id="copy">${icon('copy')}Copia link</button>
    <p>Per giocare in rete locale, collegatevi allo stesso Wi-Fi.</p>`);
  $('#details input').onclick = e => e.target.select();
  $('#copy').onclick = async () => {
    if (await copy(url.href,'Link copiato')) dialog.close();
    else $('#details input').select();
  };
};
function settings() {
  if (!state) return;
  modal('Impostazioni', `<form><label>Il tuo nome<input required maxlength="20" name="player" value="${escape(me().name)}"></label><button class="gold">Salva nome</button></form>`);
  $('#details form').onsubmit = e => {
    e.preventDefault();
    const name = e.target.player.value.trim();
    if (!name) return;
    localStorage.setItem('nome',name);
    send('name',{name});
    dialog.close();
  };
}
$('#backToLobby').onclick = () => {
  const hosting = isHost();
  modal(hosting ? 'Chiudi la sala' : 'Esci dalla sala',
    hosting
      ? '<p>La partita terminerà e tutti torneranno alla lobby.</p><button class="red" id="exit">Chiudi sala</button>'
      : '<p>Uscirai dalla partita e perderai la tua cartella.</p><button class="red" id="exit">Torna alla lobby</button>');
  $('#exit').onclick = () => send('leave');
};
$('#profile').onclick = $('#settings').onclick = settings;
$('#help').onclick = () => modal('Come si gioca', `
  <p>Entra in una sala dalla lobby oppure usa il link condiviso da <b>Invita</b>.</p>
  <p>Ogni giocatore riceve una sola cartella. Tocca i numeri già estratti per segnarli e tocca di nuovo per togliere un segno.</p>
  <p>Chi conduce usa il tabellone per estrarre a mano o automaticamente.</p>
  <p>Due, tre, quattro o cinque numeri sulla stessa riga valgono ambo, terno, quaterna e cinquina. Una cartella completa fa <b>tombola</b> e chiude la partita!</p>
  <p>Ogni premio va a chi completa per primo i segni richiesti. Se entri a partita iniziata, apri <b>Precedenti</b> e segna a mano i numeri già usciti.</p>`);
$('#board').innerHTML = Array.from({length:90}, (_,i) => '<b>'+(i+1)+'</b>').join('');
renderSound();
view('board');
connect();
