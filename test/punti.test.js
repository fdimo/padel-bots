import test from 'node:test';
import assert from 'node:assert/strict';
import { calcola } from '../punti.js';
import { analisi, andamento, etichette } from '../logic.js';

const punti = t => [...t].map(Number);
const game = (chi, n = 1) => Array(4 * n).fill(chi);
const c = (...eventi) => calcola({ eventi: [{ s: 0 }, ...eventi.flat()] });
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
  assert.deepEqual(c(game(0, 12), game(1, 2), punti('0'), 'T').set[2], [0, 2]);
  const pari = c(game(0, 12), game(1), game(0), 'T');
  assert.deepEqual([pari.decisivo, pari.finita], [true, false]);
  assert.deepEqual(c(game(0, 12), game(1), game(0), 'T', game(1)).set[2], [1, 2]);
  assert.deepEqual(c(game(0), 'T').set, []);
  assert.equal(c(game(0, 12), game(1, 2), punti('0'), 'T').storia.length, 14);
});
test('servizio e cambio campo', () => {
  assert.equal(c().serve, 0);
  assert.equal(c(game(0)).serve, 1);
  assert.deepEqual([c(game(0)).cambio, c(game(0, 2)).cambio, c(game(0, 3)).cambio], [true, false, true]);
  assert.deepEqual(['', '0', '00', '000', '0000'].map(t => c(seiPari, punti(t)).serve), [0, 1, 1, 0, 0]);
});
test('a ogni set si chiede chi serve, con il suggerimento dell’alternanza', () => {
  assert.equal(calcola({ eventi: [] }).chiedi, true);
  assert.equal(c().chiedi, false);
  const dopo = c(seiPari, punti('0000000'));
  assert.deepEqual([dopo.chiedi, dopo.suggerito, dopo.serve], [true, 1, 1]);
  const scelto = c(seiPari, punti('0000000'), { s: 0 });
  assert.deepEqual([scelto.chiedi, scelto.serve], [false, 0]);
  assert.equal(c(seiPari, punti('0000000'), { s: 0 }, game(1)).serve, 1);
});
test('storia dei game con servizio e giocatori in campo', () => {
  const s = calcola({ eventi: [{ s: 1, c: ['a', 'b'] }, ...punti('00011100'), { c: ['a', 'c'] }, 1, 1, 0, 0, 0, 0] });
  assert.equal(s.storia.length, 2);
  assert.deepEqual(s.storia[0], { set: 1, n: 1, serve: 1, campo: ['a', 'b'], punti: punti('00011100'), chi: 0, tb: false, decisivo: false, dopo: [1, 0] });
  assert.deepEqual([s.storia[1].campo, s.storia[1].serve, s.storia[1].chi, s.storia[1].dopo], [['a', 'c'], 0, 0, [2, 0]]);
  assert.deepEqual(s.campo, ['a', 'c']);
});
test('analisi: chiusura dei game, servizio e coppie', () => {
  const a = analisi([[{ s: 0, c: ['a', 'b'] },
    ...punti('0000'),        // 40-0 chiuso subito, al servizio
    ...punti('00011111'),    // 40-0 ripreso e perso ai vantaggi, in risposta
    ...punti('00011100'),    // 40-0 finito ai vantaggi e vinto, al servizio
    ...punti('11101'),       // sotto 0-40, perso
  ]]);
  assert.deepEqual(a.avanti, { su: 3, subito: 1, vantaggi: 2, vantaggiVinti: 1, persi: 1 });
  assert.deepEqual(a.sotto, { su: 1, recuperati: 0 });
  assert.deepEqual([a.servizio, a.risposta], [[2, 0], [0, 2]]);
  assert.deepEqual(a.coppie['a|b'], { ids: ['a', 'b'], v: 2, p: 2 });
});

test('palle break, punti per situazione, primo punto e punti chiave', () => {
  const a = analisi([[{ s: 1, c: ['a', 'b'] },
    ...punti('100010'),    // servono loro: 0-15 15-15 30-15 40-15, palla break persa (40-30), seconda sfruttata
    ...punti('00111000'),  // serviamo noi: 15-0 30-0 30-15 30-30 30-40, palla break salvata, 40-40, AD, game
  ]]);
  assert.equal(a.game, 2);
  assert.deepEqual(a.punti, [9, 5]);
  assert.deepEqual(a.situazione, { avanti: [4, 3], pari: [3, 2], sotto: [2, 0] });
  assert.deepEqual([a.chiave, a.pallaBreak, a.pallaBreakContro], [[3, 2], [1, 1], [1, 0]]);
  assert.deepEqual(a.primo, { vinto: [1, 0], perso: [1, 0] });
  assert.deepEqual([a.servizio, a.risposta], [[1, 0], [1, 0]]);
  assert.deepEqual(a.avanti, { su: 1, subito: 1, vantaggi: 0, vantaggiVinti: 0, persi: 0 });
});
test('etichette dei game', () => {
  const g = (serve, t) => ({ serve, punti: punti(t), chi: Number(t.at(-1)), tb: false });
  assert.deepEqual(etichette(g(0, '00011111')), ['Perso da 40-0', 'Break subito']);
  assert.deepEqual(etichette(g(1, '11100000')), ['Recuperato da 0-40', 'Break']);
  assert.deepEqual(etichette(g(0, '000111100')), ['Star point vinto']);
  assert.deepEqual(etichette(g(1, '0010')), ['Break']);
  assert.deepEqual(etichette(g(0, '0010')), []);
});

test('set con i soli game: conta per i game vinti, non per i punti', () => {
  const primi = [{ s: 0, c: ['a', 'b'] }, ...game(0, 6), { s: 1 }, ...game(1, 6)];
  const tutti = [...primi, { s: 0, c: ['b', 'a'], game: [2, 6] }];
  const s = calcola({ eventi: tutti });
  assert.deepEqual(s.set, [[6, 0], [0, 6], [2, 6]]);
  assert.equal(s.finita, true);
  assert.equal(s.storia.length, 12);
  const prima = analisi([primi]), dopo = analisi([tutti]);
  assert.deepEqual(dopo.coppie, { 'a|b': { ids: ['a', 'b'], v: 8, p: 12 } });
  assert.deepEqual([dopo.vinti, dopo.singoli.a], [[8, 12], { ids: ['a'], v: 8, p: 12 }]);
  const senza = x => ({ ...x, coppie: 0, singoli: 0, vinti: 0 });
  assert.deepEqual(senza(dopo), senza(prima));
});

test('analisi per giocatore e per coppia: solo i game con loro in campo', () => {
  const e = [[{ s: 0, c: ['a', 'b'] }, ...game(0, 2), { c: ['c', 'a'] }, ...game(1), ...game(0), { c: ['b', 'c'] }, ...game(1)]];
  const conta = (...chi) => { const x = analisi(e, chi); return [x.game, x.vinti, x.punti]; };
  assert.deepEqual(conta(), [5, [3, 2], [12, 8]]);
  assert.deepEqual(conta('a'), [4, [3, 1], [12, 4]]);
  assert.deepEqual(conta('b'), [3, [2, 1], [8, 4]]);
  assert.deepEqual(conta('a', 'c'), [2, [1, 1], [4, 4]]);
  assert.deepEqual(conta('c', 'a'), conta('a', 'c'));
  assert.deepEqual(conta('a', 'd'), [0, [0, 0], [0, 0]]);
  assert.deepEqual(Object.keys(analisi(e, ['a']).coppie), ['a|b', 'a|c']);
  // Chi serve dipende dalla partita intera, non dal filtro: il terzo e il quarto game li apriamo noi e loro.
  assert.deepEqual([analisi(e, ['a', 'c']).servizio, analisi(e, ['a', 'c']).risposta], [[0, 1], [1, 0]]);
});

test('solo il game: conta per game e servizio, non per i punti', () => {
  const s = c({ c: ['a', 'b'] }, game(0), punti('011'), { g: 1 }, game(0));
  assert.deepEqual([s.game, s.testo, s.serve], [[2, 1], ['0', '0'], 1]);
  assert.deepEqual([s.storia[1].punti, s.storia[1].serve, s.storia[1].chi, s.storia[1].dopo], [[], 1, 1, [1, 1]]);
  const a = analisi([[{ s: 0, c: ['a', 'b'] }, ...game(0), ...punti('011'), { g: 1 }, ...game(0)]]);
  assert.deepEqual([a.vinti, a.punti, a.servizio, a.risposta], [[2, 1], [8, 0], [2, 0], [0, 1]]);
  assert.deepEqual([a.primo, a.avanti.su], [{ vinto: [2, 0], perso: [0, 0] }, 2]);
  assert.deepEqual(etichette(c({ g: 1 }).storia[0]), ['Break subito']);
});
test('solo il game chiude set, tie-break e game decisivo', () => {
  const g = (chi, n) => Array(n).fill({ g: chi });
  assert.deepEqual(c(g(0, 6)).set, [[6, 0]]);
  assert.deepEqual(c(seiPari, punti('01'), { g: 1 }).set, [[6, 7]]);
  assert.deepEqual(c(g(0, 12), g(1, 1), g(0, 1), 'T', { g: 1 }).set[2], [1, 2]);
  assert.equal(c(g(0, 18)).finita, true);
});
test('chi di noi serve: alternanza, cambi, tie-break e nuovo set', () => {
  const b = (...e) => calcola({ eventi: [{ s: 0, c: ['a', 'b'], b: 'a' }, ...e.flat()] });
  assert.deepEqual([b().batteOra, b(game(0)).batteOra, b(game(0, 2)).batteOra, b(game(0, 4)).batteOra], ['a', '', 'b', 'a']);
  assert.deepEqual(b(game(0, 3)).storia.map(g => g.batte), ['a', undefined, 'b']);
  // Se servono prima loro, il primo turno nostro resta di chi è stato scelto.
  assert.equal(calcola({ eventi: [{ s: 1, c: ['a', 'b'], b: 'b' }, ...game(1)] }).batteOra, 'b');
  // Esce chi non serve: il turno non cambia. Esce chi serve: lo dice l'evento.
  assert.equal(b(game(0), { c: ['b', 'd'] }, game(0)).batteOra, 'b');
  assert.equal(b(game(0), { c: ['a', 'd'] }, game(0)).batteOra, '');
  assert.equal(b(game(0), { c: ['a', 'd'], b: 'd' }, game(0)).batteOra, 'd');
  // Tie-break dopo 12 game: riparte da chi ha aperto il set, poi 2 loro, 2 compagno, 2 loro, 2 di nuovo lui.
  assert.deepEqual(['', '0', '010', '0101', '01010', '0101010'].map(t => b(seiPari, punti(t)).batteOra), ['a', '', 'b', 'b', '', 'a']);
  assert.equal(b(game(0, 6)).batte, '');
  // Corretto a metà game: vale per il game in corso.
  assert.equal(b(punti('00'), { b: 'b' }, punti('00')).storia[0].batte, 'b');
});
test('analisi: game e punti tenuti da chi serve', () => {
  const e = [{ s: 0, c: ['a', 'b'], b: 'a' }, ...punti('0100'), 0, ...game(1), { g: 1 }, ...game(1), ...game(0)];
  assert.deepEqual(analisi([e]).servizi, { a: { ids: ['a'], v: 2, p: 0, punti: [8, 1] }, b: { ids: ['b'], v: 0, p: 1, punti: [0, 0] } });
  assert.deepEqual(analisi([e.map(x => x?.b ? { s: 0, c: ['a', 'b'] } : x)]).servizi, {});
});
test('andamento: una riga per partita, il resto solo con il contapunti', () => {
  const p = (data, risultato) => ({ data, risultato });
  const l = andamento([p('2026-12-17', { set: [[6, 0], [0, 6], [2, 6]], cronaca: [{ s: 0 }, ...game(0, 6), { s: 1 }, ...game(1, 6)] }),
    p('2027-01-01'), p('2026-12-02', { set: [[4, 6], [4, 6], [2, 6]] })]);
  assert.deepEqual(l.map(x => [x.game, x.punti, x.servizio, x.chiave]), [[[10, 18], null, null, null], [[8, 12], [24, 24], [3, 3], [3, 3]]]);
});
