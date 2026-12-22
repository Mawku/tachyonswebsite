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

export function deal(player) {
  player.cards = Array.from({ length: player.count }, makeCard);
}

export function reset(room) {
  room.drawn = [];
  room.awards = {};
  room.auto = false;
  room.round++;
  for (const p of room.players.values()) deal(p);
}

export function draw(room) {
  if (room.awards.Tombola || room.drawn.length >= 90) return;
  const marked = new Set(room.drawn);
  const remaining = Array.from({ length: 90 }, (_, i) => i + 1).filter(n => !marked.has(n));
  const number = remaining[randomInt(remaining.length)];
  room.drawn.push(number);
  marked.add(number);
  const wins = {};
  for (const p of room.players.values()) {
    p.cards.forEach((card, index) => {
      const hits = card.map(row => row.filter(n => marked.has(n)).length);
      for (const [i, prize] of prizes.entries()) {
        if (room.awards[prize]) continue;
        const won = i === 4 ? hits.every(h => h === 5) : hits.includes(i + 2);
        if (won) (wins[prize] ??= []).push({ id: p.id, name: p.name, card: index + 1, number });
      }
    });
  }
  Object.assign(room.awards, wins);
  if (wins.Tombola || room.drawn.length === 90) room.auto = false;
}
