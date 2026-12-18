import { calcola } from './punti.js';

// Calcoli puri: nessun accesso alla pagina, così si possono provare con `node --test`.

export const inizio = p => {
  const [a, m, g] = p.data.split('-').map(Number);
  const [h, min] = p.ora ? p.ora.split(':').map(Number) : [0, 0];
  return new Date(a, m - 1, g, h, min);
};

// Con l'orario la partita resta "prossima" per 3 ore dall'inizio, senza orario fino a fine giornata.
export const fine = p => {
  const d = inizio(p);
  if (p.ora) d.setHours(d.getHours() + 3); else d.setDate(d.getDate() + 1);
  return d;
};

export const perData = (a, b) => inizio(a) - inizio(b);
export const giocata = p => !!p.risultato;

export function stato(p, ora = new Date()) {
  if (giocata(p)) return 'giocata';
  if (p.rinviata) return 'rinviata';
  return fine(p) > ora ? 'futura' : 'senza-risultato';
}

export const prossima = (partite, ora = new Date()) =>
  partite.filter(p => stato(p, ora) === 'futura').sort(perData)[0] || null;

export function giorniMancanti(p, ora = new Date()) {
  const [a, m, g] = p.data.split('-').map(Number);
  return Math.round((Date.UTC(a, m - 1, g) - Date.UTC(ora.getFullYear(), ora.getMonth(), ora.getDate())) / 864e5);
}

// Regole AWT: una sola partita, tre set sempre giocati, un punto in classifica per ogni set vinto.
const somma = (set, f) => set.reduce(([n, l], [a, b]) => f(n, l, a, b), [0, 0]);
// Il risultato ha i tre set ({ set: [[6, 4], ...] }) oppure solo i totali ({ totali: { set, game } }).
export const setTotali = r => r.totali ? r.totali.set : somma(r.set, (n, l, a, b) => a > b ? [n + 1, l] : [n, l + 1]);
export const gameTotali = r => r.totali ? r.totali.game : somma(r.set, (n, l, a, b) => [n + a, l + b]);
export const punteggio = p => setTotali(p.risultato);
export const esito = p => { const [n, l] = punteggio(p); return n > l ? 'V' : 'P'; };

// Restituisce il messaggio d'errore, oppure '' se il risultato è valido.
export function controlla(r) {
  const numeri = l => l.every(n => Number.isInteger(n) && n >= 0);
  if (r.totali) {
    const { set, game } = r.totali;
    if (!numeri([...set, ...game])) return 'Completa tutti e quattro i totali.';
    return set[0] + set[1] === 3 ? '' : 'I set devono essere tre in totale.';
  }
  if (r.set.length !== 3) return 'Servono tutti e tre i set.';
  for (const [i, s] of r.set.entries()) {
    if (!numeri(s)) return `Il set ${i + 1} è incompleto.`;
    if (Math.max(...s) > 7) return `Controlla il set ${i + 1}: si arriva al massimo a 7 game.`;
    if (s[0] === s[1]) return `Il set ${i + 1} non può finire in parità.`;
  }
  return '';
}

export function statistiche(partite) {
  const giocate = partite.filter(giocata).sort(perData);
  const r = { giocate: giocate.length, totale: [0, 0], casa: [0, 0], fuori: [0, 0], set: [0, 0], game: [0, 0], giocatori: {} };
  for (const p of giocate) {
    const k = esito(p) === 'V' ? 0 : 1, s = setTotali(p.risultato), g = gameTotali(p.risultato);
    r.totale[k]++;
    r[p.casa ? 'casa' : 'fuori'][k]++;
    for (const i of [0, 1]) { r.set[i] += s[i]; r.game[i] += g[i]; }
    for (const id of p.giocato || []) r.giocatori[id] = (r.giocatori[id] || 0) + 1;
  }
  return r;
}

// Regolamento AWT: un rinvio va recuperato entro 10 giorni dalla data originale.
export const recupero = p => { const d = inizio(p); d.setDate(d.getDate() + 10); return d; };

const norm = s => s.trim().toLowerCase().replace(/\s+/g, ' ');
export const precedente = (partite, p) =>
  partite.filter(q => q.id !== p.id && giocata(q) && norm(q.avversario) === norm(p.avversario) && inizio(q) < inizio(p)).sort(perData).pop() || null;

const due = n => String(n).padStart(2, '0');
export function ics(p, squadra) {
  const e = s => String(s).replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
  const g = d => `${d.getFullYear()}${due(d.getMonth() + 1)}${due(d.getDate())}`;
  const t = d => `${g(d)}T${due(d.getHours())}${due(d.getMinutes())}00`;
  const da = inizio(p), a = new Date(da);
  if (p.ora) a.setHours(a.getHours() + 2); else a.setDate(a.getDate() + 1);
  const titolo = p.casa ? `${squadra} - ${p.avversario}` : `${p.avversario} - ${squadra}`;
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//padel//IT', 'BEGIN:VEVENT', `UID:${p.id}@padel`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`,
    p.ora ? `DTSTART:${t(da)}` : `DTSTART;VALUE=DATE:${g(da)}`,
    p.ora ? `DTEND:${t(a)}` : `DTEND;VALUE=DATE:${g(a)}`,
    `SUMMARY:${e('Padel: ' + titolo)}`, `LOCATION:${e(p.luogo || '')}`, 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
}

// Lettura di un game punto per punto: prima di ogni punto si guarda il punteggio (a = noi, b = loro).
// Nel game normale chi è a 40 o in vantaggio, o tutti e due allo star point, ha la palla game.
export function leggiGame(g) {
  const r = { punti: [], avanti: false, sotto: false, pari: false, star: false, primo: g.punti[0] };
  let a = 0, b = 0;
  for (const p of g.punti) {
    const noiGame = !g.tb && ((a >= 3 && a > b) || (a === 4 && b === 4));
    const loroGame = !g.tb && ((b >= 3 && b > a) || (a === 4 && b === 4));
    r.punti.push({
      vinto: p === 0,
      situazione: a > b ? 'avanti' : a < b ? 'sotto' : 'pari',
      // Palla break: palla game di chi risponde.
      pallaBreak: g.serve === 1 ? noiGame : false,
      pallaBreakContro: g.serve === 0 ? loroGame : false,
      chiave: !g.tb && ((a === 2 && b === 2) || (a >= 3 && a === b) || (g.serve === 1 ? noiGame : loroGame)),
    });
    if (p) b++; else a++;
    if (!g.tb) {
      r.avanti ||= a === 3 && b <= 1;
      r.sotto ||= b === 3 && a <= 1;
      r.pari ||= a >= 3 && a === b;
      r.star ||= a === 4 && b === 4;
    }
    // Il vantaggio più ampio avuto nel game, per le etichette.
    if (!g.tb && a === 3 && b <= 1 && !r.da) r.da = `40-${['0', '15'][b]}`;
    if (!g.tb && b === 3 && a <= 1 && !r.daLoro) r.daLoro = `${['0', '15'][a]}-40`;
  }
  return r;
}

// Etichette per trovare a colpo d'occhio i game da guardare.
export function etichette(g) {
  const x = leggiGame(g), noi = g.chi === 0, l = [];
  if (g.tb) return l;
  if (x.da && !noi) l.push(`Perso da ${x.da}`);
  if (x.daLoro && noi) l.push(`Recuperato da ${x.daLoro}`);
  if (x.star) l.push(noi ? 'Star point vinto' : 'Star point perso');
  if (g.serve === 1 && noi) l.push('Break');
  if (g.serve === 0 && !noi) l.push('Break subito');
  return l;
}

// Come chiudiamo i game, dalle partite segnate con il contapunti.
// Ogni conteggio è [vinti, persi]; i tie-break contano solo nei punti totali e nelle coppie.
// Con chi = [id] o [id, id] contano solo i game con quei giocatori in campo.
export function analisi(cronache, chi = []) {
  const vp = () => [0, 0];
  const r = { game: 0, punti: vp(), situazione: { avanti: vp(), pari: vp(), sotto: vp() }, chiave: vp(), pallaBreak: vp(), pallaBreakContro: vp(),
    primo: { vinto: vp(), perso: vp() }, avanti: { su: 0, subito: 0, vantaggi: 0, vantaggiVinti: 0, persi: 0 }, sotto: { su: 0, recuperati: 0 },
    servizio: vp(), risposta: vp(), star: vp(), vinti: vp(), singoli: {}, coppie: {}, servizi: {} };
  const conta = (c, vinto) => { c[vinto ? 0 : 1]++; };
  const dentro = campo => chi.every(id => campo?.includes(id));
  const aggiungi = (campo, v, p) => {
    const somma = c => { c.v += v; c.p += p; };
    r.vinti[0] += v; r.vinti[1] += p;
    for (const id of campo || []) somma(r.singoli[id] ||= { ids: [id], v: 0, p: 0 });
    if (campo?.length !== 2) return;
    const ids = [...campo].sort();
    somma(r.coppie[ids.join('|')] ||= { ids, v: 0, p: 0 });
  };
  // I set di cui si sanno solo i game contano per i game vinti, di tutti e di ognuno, e per nient'altro.
  for (const e of cronache.flat()) if (e?.game && dentro(e.c)) aggiungi(e.c, ...e.game);
  for (const eventi of cronache) for (const g of calcola({ eventi }).storia) {
    if (!dentro(g.campo)) continue;
    const noi = g.chi === 0, x = leggiGame(g);
    r.game++;
    aggiungi(g.campo, noi ? 1 : 0, noi ? 0 : 1);
    for (const p of x.punti) conta(r.punti, p.vinto);
    if (g.tb) continue;
    conta(r[g.serve === 0 ? 'servizio' : 'risposta'], noi);
    if (g.batte) {
      const c = r.servizi[g.batte] ||= { ids: [g.batte], v: 0, p: 0, punti: vp() };
      noi ? c.v++ : c.p++;
      for (const p of x.punti) conta(c.punti, p.vinto);
    }
    if (!g.punti.length) continue; // segnato solo il game
    for (const p of x.punti) {
      conta(r.situazione[p.situazione], p.vinto);
      if (p.chiave) conta(r.chiave, p.vinto);
      if (p.pallaBreak) conta(r.pallaBreak, p.vinto);
      if (p.pallaBreakContro) conta(r.pallaBreakContro, p.vinto);
    }
    conta(r.primo[x.primo === 0 ? 'vinto' : 'perso'], noi);
    if (x.avanti) {
      r.avanti.su++;
      if (!noi) r.avanti.persi++;
      if (x.pari) { r.avanti.vantaggi++; if (noi) r.avanti.vantaggiVinti++; } else if (noi) r.avanti.subito++;
    }
    if (x.sotto) { r.sotto.su++; if (noi) r.sotto.recuperati++; }
    if (x.star) conta(r.star, noi);
  }
  return r;
}

// Una riga per partita giocata, in ordine di data. I game vinti si sanno sempre; il resto solo con il contapunti (altrimenti null).
export const andamento = partite => partite.filter(giocata).sort(perData).map(p => {
  const a = p.risultato.cronaca && analisi([p.risultato.cronaca]), se = c => c && c[0] + c[1] ? c : null;
  return { p, game: gameTotali(p.risultato), punti: se(a?.punti), servizio: se(a?.servizio), chiave: se(a?.chiave) };
});
