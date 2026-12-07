import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as L from '../logic.js';
import { creaStore, trovaRepo } from '../store.js';

const partita = (id, data, ora, altro = {}) => ({ id, data, ora, casa: true, avversario: id, presenze: {}, ...altro });
const P = [
  partita('a', '2026-12-02', '20:00', { casa: false, avversario: 'Villach', giocato: ['x'], risultato: { totali: { set: [0, 3], game: [10, 18] } } }),
  partita('b', '2026-12-10', '19:30'),
  partita('c', '2026-12-17', ''),
  partita('d', '2027-03-11', '19:30', { avversario: ' villach ' }),
];

test('la prossima partita avanza da sola', () => {
  assert.equal(L.prossima(P, new Date(2026, 11, 7)).id, 'b');
  assert.equal(L.prossima(P, new Date(2026, 11, 10, 22, 0)).id, 'b');
  assert.equal(L.prossima(P, new Date(2026, 11, 10, 22, 31)).id, 'c');
  assert.equal(L.prossima(P, new Date(2026, 11, 17, 23, 59)).id, 'c');
  assert.equal(L.prossima(P, new Date(2026, 11, 18, 0, 1)).id, 'd');
  assert.equal(L.prossima(P, new Date(2027, 3, 1)), null);
  assert.equal(L.stato(P[1], new Date(2026, 11, 11)), 'senza-risultato');
  assert.equal(L.giorniMancanti(P[1], new Date(2026, 11, 7, 23, 59)), 3);
  assert.equal(L.precedente(P, P[3]).id, 'a');
});
test('risultati e statistiche con le regole AWT', () => {
  const b = { ...P[1], giocato: ['x', 'y'], risultato: { set: [[6, 4], [3, 6], [7, 6]] } };
  assert.deepEqual(L.punteggio(b), [2, 1]);
  const s = L.statistiche([P[0], b, P[2]]);
  assert.deepEqual([s.totale, s.casa, s.fuori, s.set, s.game], [[1, 1], [1, 0], [0, 1], [2, 4], [26, 34]]);
  assert.deepEqual(s.giocatori, { x: 2, y: 1 });
});
test('punteggi sbagliati rifiutati', () => {
  assert.equal(L.controlla({ set: [[6, 4], [3, 6], [4, 3]] }), '');
  assert.match(L.controlla({ set: [[6, 4], [6, 3]] }), /tutti e tre/);
  assert.match(L.controlla({ set: [[6, 4], [6, NaN], [6, 1]] }), /set 2 è incompleto/);
  assert.match(L.controlla({ set: [[6, 6], [6, 1], [6, 1]] }), /parità/);
  assert.match(L.controlla({ set: [[64, 6], [6, 1], [6, 1]] }), /massimo/);
  assert.match(L.controlla({ totali: { set: [2, 0], game: [12, 3] } }), /tre in totale/);
});
test('il calendario pubblicato è completo', () => {
  const { partite } = JSON.parse(readFileSync(new URL('../partite.json', import.meta.url)));
  assert.equal(new Set(partite.map(p => p.id)).size, partite.length);
  for (const p of partite) { assert.match(p.data, /^\d{4}-\d\d-\d\d$/); if (p.risultato) assert.equal(L.controlla(p.risultato), ''); }
});
test('repo ricavato dall’indirizzo', () => {
  assert.equal(trovaRepo({ hostname: 'tizio.github.io', pathname: '/padel/' }), 'tizio/padel');
  assert.equal(trovaRepo({ hostname: 'localhost', pathname: '/' }), null);
});

function finto({ conflitti = 0, stato = 0 } = {}) {
  const enc = o => Buffer.from(JSON.stringify(o)).toString('base64');
  const s = { sha: 1, dati: { nomi: ['Niccolò'] }, put: 0 };
  s.fetch = async (u, o) => {
    if (stato) return { ok: false, status: stato };
    if (o.method !== 'PUT') return { ok: true, json: async () => ({ sha: s.sha, content: enc(s.dati) }) };
    s.put++;
    if (conflitti-- > 0) { s.dati.nomi.push('altro'); s.sha++; return { ok: false, status: 409 }; }
    const b = JSON.parse(o.body);
    assert.equal(b.sha, s.sha);
    s.dati = JSON.parse(Buffer.from(b.content, 'base64').toString());
    return { ok: true, json: async () => ({}) };
  };
  return s;
}
const memoria = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) }; };

test('due salvataggi insieme: nessuna modifica persa, accenti intatti', async () => {
  const g = finto({ conflitti: 1 });
  const st = creaStore({ repo: 'a/b', fetch: g.fetch, memoria: memoria() });
  await st.collega('x');
  await st.salva(d => d.nomi.push('mio'), 'm');
  assert.deepEqual(g.dati.nomi, ['Niccolò', 'altro', 'mio']);
  assert.equal(g.put, 2);
});
test('chiave errata non viene ricordata', async () => {
  const st = creaStore({ repo: 'a/b', fetch: finto({ stato: 401 }).fetch, memoria: memoria() });
  await assert.rejects(st.collega('x'), /non è valida/);
  assert.equal(st.puoScrivere(), false);
});
