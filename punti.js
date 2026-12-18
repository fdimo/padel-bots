// Regole del punteggio. La partita è l'elenco di quello che succede, e si ricalcola da capo:
// così annullare vuol dire togliere l'ultimo elemento.
//   0 / 1              punto nostro / loro
//   'T'                tempo scaduto (solo nel terzo set)
//   { s: 0|1 }         chi serve per primo nel set che comincia
//   { c: [id, id] }    chi dei nostri è in campo da qui in avanti
//   { b: id }          chi dei nostri serve nel nostro turno in corso o nel prossimo; poi si alternano
//   { g: 0|1 }         game vinto da noi / loro senza sapere i punti (quelli già segnati nel game si scartano)
// Un inizio set è un oggetto unico: { s, c, b }.
// Con { s, c, game: [noi, loro] } del set si sanno solo i game: niente punti, quindi niente storia.

export const testoPunti = (a, b, tb) => tb ? [String(a), String(b)]
  : a >= 3 && b >= 3 ? [a > b ? 'AD' : '40', b > a ? 'AD' : '40']
  : [a, b].map(n => ['0', '15', '30', '40'][n]);

export function calcola({ eventi }) {
  const s = { set: [], game: [0, 0], punti: [0, 0], tb: false, decisivo: false, finita: false, evento: null, cambio: false, campo: [], servizi: [], batte: '', storia: [] };
  let corrente = [], inizio = null;

  // Chi serve per primo in un set: quello scelto, altrimenti la normale alternanza dal set prima.
  const primo = k => s.servizi[k] ?? (k ? (primo(k - 1) + s.set[k - 1][0] + s.set[k - 1][1]) % 2 : 0);
  const serveOra = () => {
    const [a, b] = s.punti;
    return (primo(s.set.length) + s.game[0] + s.game[1] + (s.tb ? Math.floor((a + b + 1) / 2) : 0)) % 2;
  };

  const compagno = id => s.campo.find(x => x !== id) || '';

  const chiudiSet = () => {
    const vince = s.game[0] > s.game[1] ? 0 : 1;
    s.set.push(s.game);
    s.evento = { tipo: 'set', chi: vince, numero: s.set.length, game: s.game };
    s.game = [0, 0];
    s.punti = [0, 0];
    s.tb = s.decisivo = false;
    s.batte = ''; // a ogni set si può cambiare l'ordine
    corrente = [];
    s.finita = s.set.length === 3;
    if (s.finita) s.cambio = false;
  };

  const iniziaGame = () => { inizio = { serve: serveOra(), campo: [...s.campo], batte: s.batte }; };
  const chiudiGame = e => {
    const { serve, campo, batte: allora } = inizio, altro = 1 - e;
    const nostro = serve === 0 && !s.tb, batte = nostro && (campo.includes(s.batte) ? s.batte : allora);
    s.storia.push({ set: s.set.length + 1, n: s.game[0] + s.game[1] + 1, serve, campo, ...(batte ? { batte } : {}), punti: corrente, chi: e, tb: s.tb, decisivo: s.decisivo,
      dopo: s.game.map((g, i) => g + (i === e ? 1 : 0)) });
    if (nostro && s.batte) s.batte = compagno(s.batte);
    corrente = [];
    s.game[e]++;
    s.punti = [0, 0];
    s.evento = { tipo: 'game', chi: e };
    s.cambio = (s.game[0] + s.game[1]) % 2 === 1;
    if (s.tb || s.decisivo || (s.game[e] >= 6 && s.game[e] - s.game[altro] >= 2)) chiudiSet();
    else s.tb = s.game[0] === 6 && s.game[1] === 6;
  };

  for (const e of eventi) {
    if (s.finita) break;
    if (e && typeof e === 'object') {
      if (e.s === 0 || e.s === 1) s.servizi[s.set.length] = e.s;
      if (Array.isArray(e.c)) s.campo = [...e.c];
      if (e.b) s.batte = e.b;
      if (!s.campo.includes(s.batte)) s.batte = '';
      if (e.g === 0 || e.g === 1) {
        corrente = [];
        s.punti = [0, 0];
        iniziaGame();
        chiudiGame(e.g);
      }
      if (Array.isArray(e.game)) { s.game = [...e.game]; chiudiSet(); }
      continue;
    }
    s.evento = null;
    s.cambio = false;
    if (e === 'T') {
      if (!puoScadere(s)) continue;
      if (s.game[0] === s.game[1]) s.decisivo = true; else chiudiSet();
      continue;
    }
    if (e !== 0 && e !== 1) continue;
    if (!corrente.length) iniziaGame();
    corrente.push(e);
    const p = s.punti, altro = 1 - e;
    p[e]++;
    const scarto = p[e] - p[altro];
    // Nel game il quinto punto si raggiunge solo dopo il vantaggio o allo star point (4-4).
    const vinto = s.tb ? p[e] >= 7 && scarto >= 2 : (p[e] >= 4 && scarto >= 2) || p[e] === 5;
    if (!vinto) {
      s.cambio = s.tb && (p[0] + p[1]) % 6 === 0;
      continue;
    }
    chiudiGame(e);
  }

  const [a, b] = s.punti;
  s.star = !s.tb && a === 4 && b === 4;
  s.testo = testoPunti(a, b, s.tb);
  s.serve = serveOra();
  // Nel tie-break il servizio passa ogni due punti, e tra noi due si alterna a ogni nostro turno.
  const turno = s.tb ? Math.floor(Math.floor((a + b + 1) / 2) / 2) : 0;
  s.batteOra = s.serve || !s.batte ? '' : turno % 2 ? compagno(s.batte) : s.batte;
  s.chiedi = !s.finita && s.servizi[s.set.length] === undefined;
  s.suggerito = primo(s.set.length);
  return s;
}

export const puoScadere = s => s.set.length === 2 && !s.tb && !s.decisivo && !s.finita;
