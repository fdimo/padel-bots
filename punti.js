// Regole del punteggio. La partita è l'elenco dei punti (0 = noi, 1 = loro) e si ricalcola da capo:
// così annullare un punto vuol dire togliere l'ultimo. 'T' = tempo scaduto, solo nel terzo set.

export function calcola({ primo, eventi }) {
  const s = { set: [], game: [0, 0], punti: [0, 0], tb: false, decisivo: false, finita: false, evento: null, cambio: false };
  let giocati = 0;

  const chiudiSet = () => {
    const vince = s.game[0] > s.game[1] ? 0 : 1;
    s.set.push(s.game);
    s.evento = { tipo: 'set', chi: vince, numero: s.set.length, game: s.game };
    s.game = [0, 0];
    s.punti = [0, 0];
    s.tb = s.decisivo = false;
    s.finita = s.set.length === 3;
    if (s.finita) s.cambio = false;
  };

  for (const e of eventi) {
    if (s.finita) break;
    s.evento = null;
    s.cambio = false;
    if (e === 'T') {
      if (!puoScadere(s)) continue;
      if (s.game[0] === s.game[1]) s.decisivo = true; else chiudiSet();
      continue;
    }
    const p = s.punti, altro = 1 - e;
    p[e]++;
    const scarto = p[e] - p[altro];
    // Nel game il quinto punto si raggiunge solo dopo il vantaggio o allo star point (4-4).
    const vinto = s.tb ? p[e] >= 7 && scarto >= 2 : (p[e] >= 4 && scarto >= 2) || p[e] === 5;
    if (!vinto) {
      s.cambio = s.tb && (p[0] + p[1]) % 6 === 0;
      continue;
    }
    s.game[e]++;
    giocati++;
    s.punti = [0, 0];
    s.evento = { tipo: 'game', chi: e };
    s.cambio = (s.game[0] + s.game[1]) % 2 === 1;
    if (s.tb || s.decisivo || (s.game[e] >= 6 && s.game[e] - s.game[altro] >= 2)) chiudiSet();
    else s.tb = s.game[0] === 6 && s.game[1] === 6;
  }

  const [a, b] = s.punti;
  s.star = !s.tb && a === 4 && b === 4;
  s.testo = s.tb ? [String(a), String(b)]
    : a >= 3 && b >= 3 ? [a > b ? 'AD' : '40', b > a ? 'AD' : '40']
    : s.punti.map(n => ['0', '15', '30', '40'][n]);
  // Il servizio passa all'altra squadra a ogni game; nel tie-break dopo il primo punto e poi ogni due.
  s.serve = (primo + giocati + (s.tb ? Math.floor((a + b + 1) / 2) : 0)) % 2;
  return s;
}

export const puoScadere = s => s.set.length === 2 && !s.tb && !s.decisivo && !s.finita;
