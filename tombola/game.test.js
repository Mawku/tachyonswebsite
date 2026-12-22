import { test, expect } from 'bun:test';
import { makeCard, draw, reset, prizes } from './game.js';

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
test('tutti i premi, pari merito, stop e rivincita', () => {
  const players = new Map([1,2].map(id=>[id,{id,count:1,name:String(id)}]));
  const room = {players, round:0};
  reset(room);
  players.get(2).cards = players.get(1).cards;
  room.auto = true;
  for (let i=0; i<100; i++) draw(room);
  expect(Object.keys(room.awards)).toEqual(prizes);
  expect(room.auto).toBe(false);
  expect(new Set(room.drawn).size).toBe(room.drawn.length);
  for (const [i,key] of prizes.entries()) {
    const winners = room.awards[key];
    expect(winners.map(w => w.id)).toEqual([1,2]);
    const n = room.drawn.indexOf(winners[0].number);
    const hits = len => players.get(1).cards[0].map(row => row.filter(x=>room.drawn.slice(0,len).includes(x)).length);
    const score = len => i===4 ? Math.min(...hits(len)) : Math.max(...hits(len));
    expect(score(n)).toBeLessThan(Math.min(5,i+2));
    expect(score(n+1)).toBe(Math.min(5,i+2));
  }
  reset(room);
  expect(room.round).toBe(2);
  expect(room.drawn).toHaveLength(0);
  expect(room.awards).toEqual({});
});
