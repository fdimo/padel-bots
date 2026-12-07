import test from 'node:test';
import assert from 'node:assert/strict';
import { calcola } from '../punti.js';

const punti = t => [...t].map(Number);
const game = (chi, n = 1) => Array(4 * n).fill(chi);
const c = (...eventi) => calcola({ primo: 0, eventi: eventi.flat() });
const seiPari = [...game(0, 5), ...game(1, 5), ...game(0), ...game(1)];

test('punti classici, un vantaggio e poi star point', () => {
  assert.deepEqual(c(punti('001')).testo, ['30', '15']);
  assert.deepEqual(c(punti('000111')).testo, ['40', '40']);
  assert.deepEqual(c(punti('0001110')).testo, ['AD', '40']);
  assert.deepEqual(c(punti('00011100')).game, [1, 0]);
  const s = c(punti('00011101'));
  assert.deepEqual([s.testo, s.star], [['40', '40'], true]);
  assert.deepEqual(c(punti('000111011')).game, [0, 1]);
  assert.deepEqual(c(punti('000111100')).game, [1, 0]);
});
test('set: 6 game, sul 5-5 si va a 7, sul 6-6 tie-break', () => {
  assert.deepEqual(c(game(0, 6)).set, [[6, 0]]);
  assert.deepEqual(c(game(0, 5), game(1, 5), game(0)).set, []);
  assert.deepEqual(c(game(0, 5), game(1, 5), game(0, 2)).set, [[7, 5]]);
  assert.equal(c(seiPari).tb, true);
});
test('tie-break a 7 con due punti di scarto', () => {
  assert.deepEqual(c(seiPari, punti('0000000')).set, [[7, 6]]);
  const s = c(seiPari, punti('0000001111110'));
  assert.deepEqual([s.set, s.testo], [[], ['7', '6']]);
  assert.deepEqual(c(seiPari, punti('00000011111100')).set, [[7, 6]]);
  assert.equal(c(seiPari, punti('000111')).cambio, true);
});
test('si giocano sempre tre set, poi la partita è finita', () => {
  assert.equal(c(game(0, 12)).finita, false);
  const s = c(game(0, 12), game(1, 6), punti('00'));
  assert.deepEqual([s.finita, s.set], [true, [[6, 0], [6, 0], [0, 6]]]);
});
test('tempo scaduto nel terzo set', () => {
  assert.deepEqual(c(game(0, 12), game(1, 2), 'T').set[2], [0, 2]);
  const pari = c(game(0, 12), game(1), game(0), 'T');
  assert.deepEqual([pari.decisivo, pari.finita], [true, false]);
  assert.deepEqual(c(game(0, 12), game(1), game(0), 'T', game(1)).set[2], [1, 2]);
  assert.deepEqual(c(game(0), 'T').set, []);
});
test('servizio e cambio campo', () => {
  assert.equal(c().serve, 0);
  assert.equal(c(game(0)).serve, 1);
  assert.deepEqual([c(game(0)).cambio, c(game(0, 2)).cambio, c(game(0, 3)).cambio], [true, false, true]);
  assert.deepEqual(['', '0', '00', '000', '0000'].map(t => c(seiPari, punti(t)).serve), [0, 1, 1, 0, 0]);
  assert.equal(c(seiPari, punti('0000000')).serve, 1);
});
