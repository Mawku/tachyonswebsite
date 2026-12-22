import { test, expect } from 'bun:test';
import { makeCard, draw, mark, reset, prizes } from './game.js';

test('ogni cartella contiene 15 numeri distinti, cinque per riga, ordinati per decina', () => {
  for (let i=0; i<500; i++) {
    const card = makeCard();
    expect(card.length).toBe(3);
    for (const row of card) {
      expect(row.length).toBe(9);
      expect(row.filter(Boolean)).toHaveLength(5);
    }
    expect(new Set(card.flat().filter(Boolean)).size).toBe(15);
    for (let c=0; c<9; c++) {
      const col = card.map(row=>row[c]).filter(Boolean);
      expect(col.length).toBeGreaterThan(0);
      expect(col).toEqual(col.toSorted((a,b)=>a-b));
      for (const n of col) {
        expect(n).toBeGreaterThanOrEqual(Math.max(1,c*10));
        expect(n).toBeLessThanOrEqual(c===8 ? 90 : c*10+9);
      }
    }
  }
});
test('solo i segni manuali validi assegnano premi e la rivincita cancella i segni', () => {
  const players = new Map([1, 2].map(id => [id, { id, name: String(id) }]));
  const room = {players, round:0};
  reset(room);
  const player = players.get(1);
  const numbers = player.cards[0].flat().filter(Boolean);
  expect(mark(room, player, numbers[0], true)).toBe(false);
  room.auto = true;
  for (let i = 0; i < 100; i++) draw(room);
  expect(room.auto).toBe(false);
  expect(new Set(room.drawn).size).toBe(90);
  expect(room.awards).toEqual({});
  expect(player.marked.size).toBe(0);
  expect(mark(room, player, room.drawn.find(n => !numbers.includes(n)), true)).toBe(false);
  expect(mark(room, player, numbers[0], true)).toBe(true);
  expect(mark(room, player, numbers[0], true)).toBe(false);
  expect(mark(room, player, numbers[0], false)).toBe(true);
  expect(player.marked.size).toBe(0);
  for (const number of numbers) expect(mark(room, player, number, true)).toBe(true);
  expect(Object.keys(room.awards)).toEqual(prizes);
  for (const [i, key] of prizes.entries()) {
    expect(room.awards[key]).toEqual([{ id: player.id, name: player.name, number: numbers[i === 4 ? 14 : i + 1] }]);
  }
  expect(mark(room, player, numbers[0], false)).toBe(false);
  reset(room);
  expect(room.round).toBe(2);
  expect(room.drawn).toHaveLength(0);
  expect(room.awards).toEqual({});
  expect(player.marked.size).toBe(0);
  expect(player.cards).toHaveLength(1);
});
