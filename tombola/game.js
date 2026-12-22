import { randomInt } from 'node:crypto';

export const prizes = ['Ambo', 'Terno', 'Quaterna', 'Cinquina', 'Tombola'];

function shuffle(items) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

export function makeCard() {
  const rows = Array.from({ length: 3 }, () => Array(9).fill(null));
  const columns = shuffle(Array.from({ length: 9 }, (_, i) => i));
  // Give every column at least one cell, then complete each row to five.
  for (const [i, col] of columns.entries()) rows[i % 3][col] = true;
  for (const row of rows) {
    for (const col of shuffle(columns.filter(c => !row[c])).slice(0, 2)) row[col] = true;
  }
  for (const c of columns) {
    const min = c === 0 ? 1 : c * 10;
    const max = c === 8 ? 90 : c * 10 + 9;
    const count = rows.filter(row => row[c]).length;
    const values = shuffle(Array.from({ length: max - min + 1 }, (_, i) => min + i))
      .slice(0, count).sort((a, b) => a - b);
    for (const row of rows) if (row[c]) row[c] = values.shift();
  }
  return rows;
}

export function deal(player, eligible) {
  player.cards = eligible ? [makeCard()] : [];
  player.marked = new Set();
}

export function reset(room) {
  room.drawn = [];
  room.awards = {};
  room.auto = false;
  room.round++;
  for (const player of room.players.values()) deal(player, player.id !== room.host);
}

export function draw(room) {
  if (room.awards.Tombola || room.drawn.length >= 90) return;
  const drawn = new Set(room.drawn);
  const remaining = Array.from({ length: 90 }, (_, i) => i + 1).filter(n => !drawn.has(n));
  room.drawn.push(remaining[randomInt(remaining.length)]);
  if (room.drawn.length === 90) room.auto = false;
}

export function mark(room, player, number, pressed) {
  const card = player.cards[0];
  if (room.awards.Tombola || !card || typeof pressed !== 'boolean') return false;
  if (!room.drawn.includes(number) || !card.some(row => row.includes(number))) return false;
  if (player.marked.has(number) === pressed) return false;
  if (!pressed) {
    player.marked.delete(number);
    return true;
  }

  player.marked.add(number);
  awardPrizes(room, player, number);
  return true;
}

export function awardPrizes(room, player, number) {
  const card = player.cards[0];
  const hits = card.map(row => row.filter(n => player.marked.has(n)).length);
  for (const [i, prize] of prizes.entries()) {
    if (room.awards[prize]) continue;
    const won = prize === 'Tombola' ? hits.every(h => h === 5) : hits.some(h => h >= i + 2);
    if (won) room.awards[prize] = [{ id: player.id, name: player.name, number }];
  }
  if (room.awards.Tombola) room.auto = false;
}
