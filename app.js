import * as L from './logic.js';
import { calcola, testoPunti } from './punti.js';
import { creaStore, trovaRepo } from './store.js';
import { apriLive, cancellaLive, leggiLive } from './live.js';

const $ = s => document.querySelector(s);
// Tutto ciò che arriva dai dati passa da qui prima di finire nell'HTML.
const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const repo = trovaRepo(location);
const store = creaStore({ repo, fetch: (...a) => fetch(...a), memoria: localStorage });
let dati = null, filtro = 'tutte', occupato = 0, versione = 0, tutte = false;
// Presenze appena toccate e non ancora salvate: "partita|giocatore" -> 'si', 'no' o ''.
const attese = new Map();

const fmt = (p, o) => new Intl.DateTimeFormat('it-IT', o).format(L.inizio(p));
const quando = p => fmt(p, { weekday: 'long', day: 'numeric', month: 'long' }) + (p.ora ? `, ore ${p.ora}` : ', orario da definire');
const nome = id => dati.giocatori.find(g => g.id === id)?.nome || 'Ex giocatore';
const dove = p => p.casa ? 'In casa' : 'Fuori casa';
const wa = t => `https://wa.me/?text=${encodeURIComponent(t)}`;
const maps = l => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(l)}`;
const ESITO = { V: 'Vinta', P: 'Persa' };
const PRES = { si: 'Presente', no: 'Assente' };
const iniziali = n => n.trim().split(/\s+/).map(x => [...x][0]).slice(0, 2).join('').toUpperCase();
const nuovoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

function avviso(t) {
  $('#avviso').textContent = t;
  clearTimeout(avviso.t);
  avviso.t = setTimeout(() => { $('#avviso').textContent = ''; }, 4500);
}

const dettaglio = r => r.set ? r.set.map(s => s.join('-')).join('  ') : `game ${r.totali.game.join('-')}`;

// I game di ogni set, sempre con i nostri per primi; i set vinti sono pieni.
const parziali = r => r.set
  ? `<ol class="parz" aria-label="Game per set">${r.set.map(([a, b], i) => `<li class="${a > b ? 'v' : ''}"><small>Set ${i + 1}</small><b>${h(a)}-${h(b)}</b></li>`).join('')}</ol>`
  : `<p class="set-riga">${h(dettaglio(r))}</p>`;

// Punto per punto: dopo ogni punto il punteggio, sempre con il nostro per primo; i punti vinti sono pieni.
function rigaGame(g) {
  let a = 0, b = 0;
  // L'ultimo punto chiude il game: si scrive "Game" (nel tie-break resta il punteggio finale).
  const prog = g.punti.map((p, i) => {
    if (p) b++; else a++;
    const fine = i === g.punti.length - 1 && !g.tb;
    return `<li class="${p ? '' : 'n'}">${fine ? 'Game' : testoPunti(a, b, g.tb).join('-')}</li>`;
  }).join('');
  const chi = g.batte ? `serve ${nome(g.batte)}, con ${g.campo.filter(id => id !== g.batte).map(nome).join('')}`
    : [g.serve ? 'servono loro' : 'serviamo noi', ...(g.campo.length ? [g.campo.map(nome).join(' e ')] : [])].join(', ');
  const tag = L.etichette(g).map(x => `<span class="tag${/^(Perso|Break subito|Star point perso)/.test(x) ? ' male' : ''}">${x}</span>`).join('');
  return `<li class="${g.chi ? '' : 'vinto'}"><div class="gtesta"><b>${g.tb ? 'Tie-break' : `Game ${g.n}`}</b><span class="cond">${g.dopo.join('-')}</span></div>
    ${tag ? `<p class="tags">${tag}</p>` : ''}<p class="soft">${h(chi)}</p>${prog ? `<ol class="prog" aria-label="Punteggio dopo ogni punto">${prog}</ol>` : '<p class="soft">Segnato solo il game, senza i punti</p>'}</li>`;
}

const quota = ([v, p]) => v + p ? Math.round(100 * v / (v + p)) : null;

// Resoconto a riquadri: la percentuale grande; con numeri = true (una sola partita) anche "7 su 9".
// Nella stagione solo percentuali, perché i totali su tutte le partite dicono poco.
// Con chi = [id] le coppie diventano "In coppia con"; con due giocatori non servono.
function riassunto(a, numeri, chi = []) {
  if (!(a.vinti[0] + a.vinti[1])) return '';
  const quanti = (c, extra = '') => numeri ? `<span class="t-dett">${c[0]} su ${c[0] + c[1]}${extra}</span>` : '';
  const tessera = (t, c, extra) => quota(c) === null ? '' : `<div class="tessera"><span class="t-tit">${t}</span><b class="t-num">${quota(c)}%</b>${quanti(c, extra)}</div>`;
  const barra = (t, c, dett) => quota(c) === null ? '' : `<div class="barra-riga"><span>${t}</span><span class="traccia"><i data-w="${quota(c)}"></i></span><b>${quota(c)}%</b>${numeri ? `<small>${dett || `${c[0]} su ${c[0] + c[1]}`}</small>` : ''}</div>`;
  const gruppo = (t, ...parti) => parti.join('').trim() ? `<section class="blocco"><h4>${t}</h4>${parti.join('')}</section>` : '';
  const tessere = x => x ? `<div class="tessere">${x}</div>` : '';
  const S = a.situazione, av = a.avanti;
  const barre = barra('Avanti', S.avanti) + barra('In parità', S.pari) + barra('Sotto', S.sotto);
  const elenco = o => Object.values(o).sort((x, y) => (y.v + y.p) - (x.v + x.p))
    .map(x => barra(h(x.ids.filter(id => chi.length !== 1 || id !== chi[0]).map(nome).join(' e ')), [x.v, x.p], `${x.v} game vinti, ${x.p} persi`)).join('');
  const campo = (t, x) => gruppo(t, x ? `<p class="nota">Game vinti</p><div class="barre">${x}</div>` : '');
  const uno = chi.length === 1 && a.servizi[chi[0]];
  const alServizio = uno
    ? gruppo(`Quando serve ${h(nome(chi[0]))}`, tessere(tessera('Game tenuti', [uno.v, uno.p]) + tessera('Punti vinti', uno.punti)))
    : chi.length === 1 || !Object.keys(a.servizi).length ? '' : gruppo('Chi serve', `<p class="nota">Game tenuti quando serve</p><div class="barre">${elenco(a.servizi)}</div>`);
  return gruppo('In generale', tessere(tessera('Punti vinti', a.punti) + tessera('Game vinti', a.vinti) + tessera('Game tenuti al servizio', a.servizio) + tessera('Break fatti', a.risposta)))
    + alServizio
    + gruppo('Avanti o sotto nel game',
      barre ? `<p class="nota">Punti vinti a seconda del punteggio del game</p><div class="barre">${barre}</div>` : '',
      tessere(tessera('Da 40-0 o 40-15: chiusi senza vantaggi', av.su ? [av.subito, av.su - av.subito] : [0, 0], av.su ? `, persi ${av.persi}` : '')
        + tessera('Da 0-40 o 15-40: recuperati', a.sotto.su ? [a.sotto.recuperati, a.sotto.su - a.sotto.recuperati] : [0, 0])
        + tessera('Primo punto vinto: game vinti', a.primo.vinto) + tessera('Primo punto perso: game vinti', a.primo.perso)))
    + gruppo('Punti chiave', tessere(tessera('30-30, 40-40 e palle break', a.chiave) + tessera('Star point', a.star)
      + tessera('Palle break sfruttate', a.pallaBreak) + tessera('Palle break salvate', a.pallaBreakContro)))
    + (chi.length ? '' : campo('Giocatori in campo', elenco(a.singoli)))
    + (chi.length > 1 ? '' : campo(chi.length ? 'In coppia con' : 'Coppie in campo', elenco(a.coppie)));
}

// Resoconto con la scelta dei giocatori: nessuno vuol dire tutta la squadra, uno il singolo, due la coppia.
// di = id della partita, oppure '' per tutta la stagione (scheda Squadra). Ogni resoconto ricorda la sua scelta.
const scelte = {};
const cronache = di => dati.partite.filter(p => p.risultato?.cronaca && (!di || p.id === di)).map(p => p.risultato.cronaca);

function analisiScelta(di) {
  const chi = scelte[di] || [], r = riassunto(L.analisi(cronache(di), chi), !!di, chi);
  if (!chi.length) return r;
  const nomi = h(dati.giocatori.filter(g => chi.includes(g.id)).map(g => g.nome).join(' e ')), insieme = chi.length > 1 ? ' insieme' : '';
  return `<h4 class="chi">${nomi}</h4>${r
    ? `<p class="nota">${di ? 'Com’è andata' : 'Come va la squadra'} con ${nomi} in campo${insieme}. Il contapunti non segna chi di voi ha fatto il punto.</p>${r}`
    : `<p>${di ? `In questa partita nessun game${insieme}.` : `Ancora nessun game${insieme} segnato con il contapunti.`}</p>`}`;
}

function resoconto(di) {
  // In una partita si sceglie solo tra chi è sceso in campo.
  const inCampo = L.analisi(cronache(di)).singoli, lista = dati.giocatori.filter(g => !di || inCampo[g.id]);
  scelte[di] = (scelte[di] || []).filter(id => lista.some(g => g.id === id));
  return `${lista.length > 1 ? `<fieldset class="scelta-gioc filtro-gioc"><legend>Scegli uno o due giocatori</legend><div class="tocchi">${lista.map(x => `<label class="tocco"><input type="checkbox" data-chi="${h(x.id)}" data-di="${h(di)}" ${scelte[di].includes(x.id) ? 'checked' : ''}><span><span class="av" aria-hidden="true">${h(iniziali(x.nome))}</span>${h(x.nome)}</span></label>`).join('')}</div></fieldset>` : ''}
    <div class="analisi" aria-live="polite">${analisiScelta(di)}</div>`;
}

function puntoPerPunto(p) {
  const storia = calcola({ eventi: p.risultato.cronaca }).storia;
  const set = [1, 2, 3].map(k => storia.filter(g => g.set === k)).filter(l => l.length);
  return `<details class="pp"><summary>Resoconto della partita</summary>${resoconto(p.id)}</details>
    <details class="pp"><summary>Punto per punto</summary>${set.map(l => `<h4>Set ${l[0].set}</h4><ol class="giochi">${l.map(rigaGame).join('')}</ol>`).join('')}</details>`;
}

function riepilogo(p) {
  const chi = (p.giocato || []).map(nome).join(', ');
  return [
    `${dati.squadra} - ${p.avversario}: ${L.punteggio(p).join('-')}`,
    dettaglio(p.risultato),
    `Giornata ${p.giornata}, ${dove(p).toLowerCase()}`,
    ...(chi ? [`In campo: ${chi}`] : []),
  ].join('\n');
}

// Il link apre la pagina su quella partita, con il resoconto già aperto. Per leggere non serve la chiave.
const linkPartita = p => `${location.origin}${location.pathname}#partita-${encodeURIComponent(p.id)}`;
const perCoach = p => `${riepilogo(p)}\n\nResoconto e punto per punto:\n${linkPartita(p)}`;

function contoAllaRovescia(p) {
  const g = L.giorniMancanti(p);
  if (p.ora && L.inizio(p) <= new Date()) return '<b class="cond parola">Si gioca</b>';
  if (g <= 0) return '<b class="cond parola">Oggi</b>';
  if (g === 1) return '<b class="cond parola">Domani</b>';
  return `<b class="cond">${g}</b>giorni`;
}

const presenza = (p, id) => {
  const v = attese.get(`${p.id}|${id}`) ?? p.presenze?.[id];
  return v === 'si' || v === 'no' ? v : '';
};
const ICONA = { si: 'M5 13l4.5 4.5L19 7', no: 'M6 6l12 12M18 6L6 18' };

// Se c'è un punteggio in corso si riprende quello, altrimenti si parte con la prossima partita.
function tastoLive(prossima) {
  const live = leggiLive(), inCorso = live && dati.partite.find(p => p.id === live.id);
  if (inCorso && L.giocata(inCorso)) cancellaLive();
  else if (inCorso) return `<button type="button" class="si" data-az="live" data-id="${h(inCorso.id)}">Riprendi il punteggio${inCorso.id === prossima?.id ? '' : ` contro ${h(inCorso.avversario)}`}</button>`;
  return prossima ? `<button type="button" class="si" data-az="live" data-id="${h(prossima.id)}">Segna i punti live</button>` : '';
}

// Com'è andata l'ultima volta contro la stessa squadra: risultato, numeri del contapunti se ci sono, e note.
function schedaPrecedente(q) {
  const a = q.risultato.cronaca && L.analisi([q.risultato.cronaca]), m = store.puoScrivere();
  const voce = (t, c) => c[0] + c[1] ? `<div><dt>${t}</dt><dd><b>${quota(c)}%</b> ${c[0]} su ${c[0] + c[1]}</dd></div>` : '';
  const numeri = a ? voce('Punti vinti', a.punti) + voce('Game tenuti al servizio', a.servizio) + voce('Break fatti', a.risposta) + voce('Punti chiave', a.chiave) : '';
  const coppie = a ? Object.values(a.coppie).sort((x, y) => (y.v + y.p) - (x.v + x.p)).map(x => `${h(x.ids.map(nome).join(' e '))} ${x.v}-${x.p}`).join(', ') : '';
  return `<section class="ultima prec"><h3>L’ultima volta contro di loro</h3>
    <div class="u-riga"><span class="soft">${h(fmt(q, { day: 'numeric', month: 'long' }))}, ${dove(q).toLowerCase()}</span><span class="cond u-ris"><span class="e ${L.esito(q)}" role="img" aria-label="${ESITO[L.esito(q)]}">${L.esito(q)}</span>${L.punteggio(q).join('-')}</span></div>
    ${parziali(q.risultato)}${numeri ? `<dl class="voci">${numeri}</dl>` : ''}
    ${coppie ? `<p><b>Game per coppia:</b> ${coppie}</p>` : q.giocato?.length ? `<p>In campo: ${h(q.giocato.map(nome).join(', '))}</p>` : ''}
    ${q.note ? `<p class="appunti"><b>Note:</b> ${h(q.note)}</p>` : ''}
    <div class="azioni"><button type="button" class="link" data-az="vai" data-id="${h(q.id)}">Vedi la partita</button>${m ? `<button type="button" class="link" data-az="modifica" data-id="${h(q.id)}">${q.note ? 'Modifica le note' : 'Aggiungi una nota'}</button>` : ''}</div></section>`;
}

function disegnaProssima() {
  const p = L.prossima(dati.partite), m = store.puoScrivere();
  if (!p) {
    $('#prossima').innerHTML = `<div class="prox"><div class="titolo"><h2>Nessuna partita in programma</h2><p>${m ? 'Aggiungila dalla sezione Partite.' : 'Appena c’è una nuova data compare qui.'}</p></div><div class="azioni">${tastoLive(null)}</div></div>`;
    return;
  }
  const st = id => presenza(p, id);
  const prec = L.precedente(dati.partite, p);
  // Sul campo c'è posto per quattro: prima chi ha confermato, poi chi deve rispondere.
  const peso = { si: 0, '': 1, no: 2 };
  const inCampo = [...dati.giocatori].sort((a, b) => peso[st(a.id)] - peso[st(b.id)]).slice(0, 4);
  const tasti = x => `<span class="scelte">${['si', 'no'].map(v => `<button type="button" class="t-${v}" data-az="presenza" data-id="${h(p.id)}" data-g="${h(x.id)}" data-v="${v}" aria-pressed="${st(x.id) === v}" aria-label="${h(x.nome)}: ${PRES[v]}" title="${PRES[v]}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONA[v]}"/></svg></button>`).join('')}</span>`;
  // Il giorno della partita il contapunti sale in cima, subito sotto il campo.
  const subito = L.giorniMancanti(p) <= 0 || !!leggiLive(), vivo = `<div class="vivo">${tastoLive(p)}</div>`;
  const daFare = m && dati.partite.filter(x => L.stato(x) === 'senza-risultato').sort(L.perData).pop();
  const oggi = dati.partite.find(x => L.giocata(x) && L.giorniMancanti(x) === 0);
  const ultima = dati.partite.filter(L.giocata).sort(L.perData).pop();
  $('#prossima').innerHTML = `${daFare ? `<button type="button" class="manca" data-az="modifica" data-id="${h(daFare.id)}">Manca il risultato contro ${h(daFare.avversario)}: inseriscilo</button>` : ''}${oggi ? `<div class="oggi"><p><b>Oggi contro ${h(oggi.avversario)}: ${ESITO[L.esito(oggi)].toLowerCase()} ${L.punteggio(oggi).join('-')}</b></p>${parziali(oggi.risultato)}<a href="#vista-partite">Vedi il dettaglio</a></div>` : ''}<div class="prox">
    <div class="titolo">
      <p class="meta"><span class="chip ${p.casa ? 'casa' : 'fuori'}">${p.casa ? 'In casa' : 'Fuori casa'}</span>${p.giornata ? `<span>${h(p.giornata)}ª giornata</span>` : ''}</p>
      <h2><span class="vh">${p.casa ? 'In casa contro' : 'Fuori casa contro'} </span>${h(p.avversario)}</h2>
      <p class="quando">${h(quando(p))}</p>${p.luogo ? `<p class="dove">${h(p.luogo)}</p>` : ''}</div>
    <div><div class="campo ${p.casa ? '' : 'fuori'}">
      <i class="s1"></i><i class="s2"></i><i class="centro"></i><i class="rete"></i>
      ${inCampo.map((x, i) => `<span class="g p${i} ${st(x.id)}" aria-hidden="true">${h(iniziali(x.nome))}</span>`).join('')}
      <div class="conto">${contoAllaRovescia(p)}</div></div></div>
    <div class="dett">${subito ? vivo : ''}
      <div><div class="riga-pres"><h3>Presenze per ${h(fmt(p, { weekday: 'long', day: 'numeric', month: 'long' }))}</h3><span class="conta">${dati.giocatori.filter(x => st(x.id) === 'si').length} su ${dati.giocatori.length}</span></div>
        <ul class="presenze">${dati.giocatori.map(x => `<li><span class="nome"><span class="av ${st(x.id)}" aria-hidden="true">${h(iniziali(x.nome))}</span>${h(x.nome)}</span>${tasti(x)}</li>`).join('')}</ul></div>
      ${p.note ? `<p>${h(p.note)}</p>` : ''}
      ${subito ? '' : vivo}<div class="azioni coppia">${p.luogo ? `<a class="btn" href="${h(maps(p.luogo))}" target="_blank" rel="noopener">Indicazioni</a>` : ''}<button type="button" data-az="ics" data-id="${h(p.id)}">Calendario</button></div>
      ${prec ? schedaPrecedente(prec) : ''}
      ${ultima && ultima !== oggi && ultima !== prec ? `<a class="ultima" href="#vista-partite"><span class="t-tit">Ultima partita, ${h(fmt(ultima, { day: 'numeric', month: 'long' }))}</span>
        <span class="u-riga"><b>${h(ultima.avversario)}</b><span class="cond u-ris"><span class="e ${L.esito(ultima)}" role="img" aria-label="${ESITO[L.esito(ultima)]}">${L.esito(ultima)}</span>${L.punteggio(ultima).join('-')}</span></span>
        ${parziali(ultima.risultato)}<span class="u-link">Tutte le partite</span></a>` : ''}
    </div></div>`;
}

function rigaPartita(p) {
  const s = L.stato(p), m = store.puoScrivere(), fatta = s === 'giocata';
  const ris = fatta ? `<span class="e ${L.esito(p)}" role="img" aria-label="${ESITO[L.esito(p)]}">${L.esito(p)}</span>${L.punteggio(p).join('-')}` : '';
  const manca = { rinviata: `Rinviata, da recuperare entro il ${new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'long' }).format(L.recupero(p))}`, 'senza-risultato': 'Manca il risultato' }[s];
  const modifica = m ? `<button type="button" class="link" data-az="modifica" data-id="${h(p.id)}">${s === 'senza-risultato' ? 'Inserisci il risultato' : 'Modifica'}</button>` : '';
  const condividi = fatta ? `<a class="btn link" href="${h(wa(riepilogo(p)))}" target="_blank" rel="noopener">Condividi su WhatsApp</a>` : '';
  const coach = fatta && p.risultato.cronaca ? `<a class="btn link" href="${h(wa(perCoach(p)))}" target="_blank" rel="noopener">Manda al coach</a>` : '';
  return `<article class="partita" data-partita="${h(p.id)}">
    <div class="giorno"><b class="cond">${fmt(p, { day: 'numeric' })}</b>${fmt(p, { month: 'short' })}<br>${fmt(p, { weekday: 'short' })}</div>
    <div><h3>${h(p.avversario)}</h3>
      <p class="meta"><span class="chip ${p.casa ? 'casa' : 'fuori'}">${p.casa ? 'In casa' : 'Fuori'}</span>${!fatta && p.ora ? `<b>ore ${h(p.ora)}</b>` : ''}${p.giornata ? `<span>${h(p.giornata)}ª giornata</span>` : ''}</p>
      ${p.luogo ? `<p class="soft luogo">${h(p.luogo)}</p>` : ''}${manca ? `<p><b>${manca}</b></p>` : ''}</div>
    <div class="ris cond">${ris}</div>
    <div class="sotto">
      ${fatta ? `${parziali(p.risultato)}${p.giocato?.length ? `<p class="soft">In campo: ${h(p.giocato.map(nome).join(', '))}</p>` : ''}` : ''}
      ${p.note && fatta ? `<p class="soft">${h(p.note)}</p>` : ''}
      ${modifica || condividi ? `<div class="azioni">${modifica}${condividi}${coach}</div>` : ''}</div>
    ${fatta && p.risultato.cronaca ? `<div class="dett-partita">${puntoPerPunto(p)}</div>` : ''}</article>`;
}

// Il calendario è lungo: le prossime quattro sono in vista, le altre si aprono con un tocco.
const inProgramma = (l, gruppo) => gruppo('In programma', l.slice(0, 4))
  + (l.length > 4 ? `<details class="altre" ${tutte ? 'open' : ''}><summary>Resto del calendario (${l.length - 4})</summary>${l.slice(4).map(rigaPartita).join('')}</details>` : '');

function disegnaPartite() {
  const v = dati.partite.filter(p => filtro === 'tutte' || p.casa === (filtro === 'casa')).sort(L.perData);
  const di = s => v.filter(p => L.stato(p) === s);
  const gruppo = (t, l) => l.length ? `<h3 class="gruppo">${t}</h3>${l.map(rigaPartita).join('')}` : '';
  $('#partite').innerHTML = gruppo('Da completare', di('senza-risultato')) + inProgramma(di('futura'), gruppo)
    + gruppo('Rinviate', di('rinviata')) + gruppo('Giocate', di('giocata').reverse())
    || '<p class="soft">Qui non c’è ancora nessuna partita.</p>';
  document.querySelectorAll('[data-filtro]').forEach(b => b.setAttribute('aria-pressed', b.dataset.filtro === filtro));
  larghezze();
}

// Andamento: una misura alla volta, una partita per punto. Le partite senza quel dato non compaiono.
const MISURE = { game: 'Game vinti', punti: 'Punti vinti', servizio: 'Game al servizio', chiave: 'Punti chiave' };
let misura = 'game', scelto = null;
const breve = p => fmt(p, { day: 'numeric', month: 'short' });
const serieMisura = () => L.andamento(dati.partite).filter(x => x[misura]);

function lettura(x) {
  return `<b class="t-num">${quota(x[misura])}%</b><span><b>${h(x.p.avversario)}</b><br>${h(breve(x.p))}, ${x[misura][0]} su ${x[misura][0] + x[misura][1]}</span>`;
}

function grafico(l) {
  const [W, X0, X1, Y0, Y1] = [340, 54, 326, 12, 132], n = l.length, passo = n > 1 ? (X1 - X0) / (n - 1) : X1 - X0;
  const x = i => n > 1 ? X0 + i * passo : (X0 + X1) / 2, y = q => Y1 - (Y1 - Y0) * q / 100;
  const punti = l.map((r, i) => [x(i), y(quota(r[misura]))].map(v => +v.toFixed(1)));
  const ultima = l[n - 1];
  return `<svg class="grafico" viewBox="0 0 ${W} 160" role="img" aria-label="${MISURE[misura]}, partita per partita: ${l.map(r => `${quota(r[misura])}%`).join(', ')}">
    ${[0, 50, 100].map(q => `<line class="griglia" x1="${X0 - 6}" x2="${W - 4}" y1="${y(q)}" y2="${y(q)}"/><text x="${X0 - 12}" y="${y(q) + 5}" text-anchor="end">${q}%</text>`).join('')}
    ${n > 1 ? `<polyline points="${punti.map(p => p.join(',')).join(' ')}"/>` : ''}
    ${punti.map(([a, b], i) => `<circle class="${i === scelto ? 'ora' : ''}" cx="${a}" cy="${b}" r="${n > 14 ? 4 : 5}"/>`).join('')}
    <text x="${n > 1 ? X0 : x(0)}" y="156" text-anchor="${n > 1 ? 'start' : 'middle'}">${h(breve(l[0].p))}</text>${n > 1 ? `<text x="${X1 + 10}" y="156" text-anchor="end">${h(breve(ultima.p))}</text>` : ''}
    ${punti.map(([a], i) => `<rect class="presa" data-pt="${i}" x="${(a - passo / 2).toFixed(1)}" y="0" width="${passo.toFixed(1)}" height="140"/>`).join('')}</svg>`;
}

function disegnaAndamento() {
  const l = serieMisura();
  scelto = l.length - 1;
  $('#andamento').innerHTML = `<h3>Andamento</h3><p class="nota">Partita per partita, in percentuale</p>
    <div class="misure" role="group" aria-label="Cosa guardare">${Object.entries(MISURE).map(([k, t]) => `<button type="button" data-az="misura" data-m="${k}" aria-pressed="${k === misura}">${t}</button>`).join('')}</div>
    ${l.length ? `<div class="lettura" aria-live="polite">${lettura(l[scelto])}</div>${grafico(l)}
    ${misura === 'chiave' ? '<p class="nota">30-30, 40-40 e palle break</p>' : ''}
    ${l.length < 2 ? '<p class="nota">La linea compare dalla seconda partita segnata con il contapunti.</p>' : ''}
    <details class="pp"><summary>Tutti i numeri</summary><dl class="voci">${l.map(x => `<div><dt>${h(x.p.avversario)}, ${h(breve(x.p))}</dt><dd><b>${quota(x[misura])}%</b> ${x[misura][0]} su ${x[misura][0] + x[misura][1]}</dd></div>`).reverse().join('')}</dl></details>`
    : '<p class="soft">Compare dopo la prima partita segnata con il contapunti.</p>'}`;
}

// Toccando il grafico (o passandoci sopra con il mouse) si legge la partita più vicina.
function leggiPunto(e) {
  const i = Number(e.target.dataset?.pt ?? NaN);
  if (Number.isNaN(i) || i === scelto) return;
  scelto = i;
  document.querySelectorAll('#andamento circle').forEach((c, k) => c.classList.toggle('ora', k === i));
  $('#andamento .lettura').innerHTML = lettura(serieMisura()[i]);
}

function disegnaStat() {
  const s = L.statistiche(dati.partite);
  if (!s.giocate) { $('#stat').innerHTML = '<p class="soft">Le statistiche compaiono dopo la prima partita giocata.</p>'; return; }
  const ultime = dati.partite.filter(L.giocata).sort(L.perData).slice(-5);
  const tile = (t, b, d) => `<div class="tessera"><span class="t-tit">${t}</span><b class="t-num">${b}</b>${d ? `<span class="t-dett">${d}</span>` : ''}</div>`;
  const vp = ([v, p]) => `${v} ${v === 1 ? 'vinta' : 'vinte'}, ${p} ${p === 1 ? 'persa' : 'perse'}`;
  const diff = s.game[0] - s.game[1];
  const righe = dati.giocatori.map(g => [g.nome, s.giocatori[g.id] || 0]).sort((a, b) => b[1] - a[1]);
  const segnate = cronache('').length;
  $('#stat').innerHTML = `<div class="tessere numeri">
      ${tile('Punti in classifica', s.set[0], `su ${s.giocate * 3}, uno per set vinto`)}
      ${tile('Partite', s.totale.join('-'), vp(s.totale))}
      ${tile('Game', s.game.join('-'), `differenza ${diff > 0 ? '+' : ''}${diff}`)}
      <div class="tessera"><span class="t-tit">Ultimi risultati</span><div class="serie">${ultime.map(p => `<span class="e ${L.esito(p)}" role="img" aria-label="${ESITO[L.esito(p)]} contro ${h(p.avversario)}" title="${h(p.avversario)} ${L.punteggio(p).join('-')}">${L.esito(p)}</span>`).join('')}</div></div>
      ${tile('In casa', s.casa.join('-'), vp(s.casa))}
      ${tile('Fuori casa', s.fuori.join('-'), vp(s.fuori))}</div>
    <div class="giocatori" id="andamento"></div>
    <div class="giocatori"><h3>Presenze</h3><p class="nota">Partite giocate</p><div class="barre">
      ${righe.map(([n, x]) => `<div class="barra-riga larga"><span>${h(n)}</span><span class="traccia"><i data-w="${Math.round(100 * x / s.giocate)}"></i></span><b>${x} su ${s.giocate}</b></div>`).join('')}</div></div>
    <div class="giocatori"><h3>Come chiudiamo i game</h3>${segnate
      ? `<p class="soft">${segnate === 1 ? 'Dalla partita segnata' : `Dalle ${segnate} partite segnate`} con il contapunti, in percentuale.</p>
        ${resoconto('')}`
      : '<p class="soft">Compare dopo la prima partita segnata con il contapunti.</p>'}</div>`;
  disegnaAndamento();
}

// Le barre prendono la larghezza da qui: la pagina non accetta stili scritti nell'HTML.
const larghezze = () => document.querySelectorAll('[data-w]').forEach(e => { e.style.width = `${e.dataset.w}%`; });

let mostrato = '';
const impronta = () => JSON.stringify([dati, dati.partite.map(p => L.stato(p))]);
function disegna() {
  if (!dati) return;
  mostrato = impronta();
  const m = store.puoScrivere();
  $('#squadra').textContent = document.title = dati.squadra;
  $('#campionato').textContent = dati.campionato;
  $('#nuova').hidden = $('#mod-squadra').hidden = !m;
  $('#accesso').textContent = m ? 'Esci su questo dispositivo' : 'Accesso per la squadra';
  disegnaProssima();
  disegnaPartite();
  disegnaStat();
  larghezze();
}

// I salvataggi vanno in fila, uno alla volta.
let fila = Promise.resolve();
function salva(modifica, messaggio) {
  occupato++;
  const turno = fila.then(async () => {
    dati = await store.salva(modifica, messaggio);
    versione++;
  }).finally(() => { occupato--; });
  fila = turno.catch(() => {});
  return turno.then(() => {
    disegna();
    avviso(store.prova ? 'Salvato solo in questo browser (prova).' : 'Salvato.');
  });
}

// Più tocchi ravvicinati sulle presenze diventano un solo salvataggio.
let timer = 0;
async function salvaPresenze() {
  clearTimeout(timer);
  const gruppo = [...attese];
  if (!gruppo.length) return;
  const togli = () => gruppo.forEach(([k, v]) => { if (attese.get(k) === v) attese.delete(k); });
  try {
    await salva(d => gruppo.forEach(([k, v]) => {
      const [id, g] = k.split('|'), p = d.partite.find(x => x.id === id);
      if (!p) return;
      p.presenze ||= {};
      if (v) p.presenze[g] = v; else delete p.presenze[g];
    }), 'Aggiorna presenze');
    togli();
  } catch (e) { togli(); disegnaProssima(); avviso(e.message); }
}

function apri(titolo, corpo, invio, invia, extra = '') {
  const d = $('#dlg');
  d.innerHTML = `<form novalidate><h2 id="dlg-t">${titolo}</h2><div class="corpo">${corpo}${extra}</div><div class="fondo"><p class="err" role="alert"></p><div class="azioni coppia"><button type="button" data-az="chiudi">Annulla</button><button type="submit" class="pieno">${invio}</button></div></div></form>`;
  const f = d.querySelector('form');
  f.esegui = async azione => {
    const b = f.querySelectorAll('.fondo button, #elimina'), e = f.querySelector('.err');
    e.textContent = '';
    b.forEach(x => { x.disabled = true; });
    try { await azione(); d.close(); } catch (x) { e.textContent = x.message; } finally { b.forEach(x => { x.disabled = false; }); }
  };
  f.onsubmit = ev => { ev.preventDefault(); f.esegui(() => invia(f)); };
  d.showModal();
  d.scrollTop = 0;
  return f;
}

function leggiRisultato(f) {
  const num = t => /^\d{1,3}$/.test(t) ? Number(t) : NaN;
  const val = s => [...f.querySelectorAll(s)].map(i => i.value.trim());
  const v = val('.parziali input'), t = val('.totali input');
  const r = v.some(Boolean) ? { set: [0, 2, 4].filter(k => v[k] || v[k + 1]).map(k => [num(v[k]), num(v[k + 1])]) }
    : t.some(Boolean) ? { totali: { set: [num(t[0]), num(t[1])], game: [num(t[2]), num(t[3])] } } : null;
  const e = r && L.controlla(r);
  if (e) throw new Error(e);
  return r;
}

function formPartita(p) {
  const futura = !p || L.stato(p) === 'futura', r = p?.risultato;
  const coppiaCampi = (t, v, cifre) => `<div class="set"><span>${t}</span>${['noi', 'loro'].map((c, j) => `<input inputmode="numeric" maxlength="${cifre}" autocomplete="off" aria-label="${t}, ${c}" value="${h(v?.[j] ?? '')}">`).join('')}</div>`;
  const testa = '<div class="set soft"><span></span><span>Noi</span><span>Loro</span></div>';
  const inCampo = x => (p?.giocato ? p.giocato.includes(x.id) : p?.presenze?.[x.id] === 'si') ? 'checked' : '';
  const luoghi = [...new Set(dati.partite.map(x => x.luogo).filter(Boolean))];
  const f = apri(p ? 'Modifica partita' : 'Nuova partita', `
    <label>Avversario<input name="avversario" value="${h(p?.avversario)}" maxlength="60" autocomplete="off"></label>
    <div class="f3"><label>Giornata<input name="giornata" inputmode="numeric" maxlength="2" value="${h(p ? p.giornata : Math.max(0, ...dati.partite.map(x => x.giornata || 0)) + 1)}"></label><label>Data<input type="date" name="data" value="${h(p?.data)}"></label><label>Ora<input type="time" name="ora" value="${h(p?.ora)}"></label></div>
    <fieldset class="seg"><legend>Dove si gioca</legend>
      <label><input type="radio" name="casa" value="1" ${p && !p.casa ? '' : 'checked'}><span>In casa</span></label>
      <label><input type="radio" name="casa" value="" ${p && !p.casa ? 'checked' : ''}><span>Fuori casa</span></label></fieldset>
    <label>Circolo o indirizzo<input name="luogo" value="${h(p?.luogo)}" maxlength="120" list="luoghi"></label>
    <datalist id="luoghi">${luoghi.map(l => `<option value="${h(l)}">`).join('')}</datalist>
    <label>Note (le vedono tutti)<textarea name="note" rows="2" maxlength="300">${h(p?.note)}</textarea></label>
    <label class="spunta"><input type="checkbox" name="rinviata" ${p?.rinviata ? 'checked' : ''}>Rinviata, nuova data da definire</label>
    <details ${futura ? '' : 'open'}><summary>Risultato</summary><div class="dett">
      <div class="dett parziali">${testa}${[0, 1, 2].map(k => coppiaCampi(`Set ${k + 1}`, r?.set?.[k], 1)).join('')}</div>
      <fieldset class="scelta-gioc"><legend>Chi ha giocato</legend><div class="tocchi">${dati.giocatori.map(x => `<label class="tocco"><input type="checkbox" name="giocato" value="${h(x.id)}" ${inCampo(x)}><span><span class="av" aria-hidden="true">${h(iniziali(x.nome))}</span>${h(x.nome)}</span></label>`).join('')}</div></fieldset>
      <details ${r?.totali ? 'open' : ''}><summary>Ho solo i totali</summary><div class="dett totali">${testa}${coppiaCampi('Set', r?.totali?.set, 1)}${coppiaCampi('Game', r?.totali?.game, 2)}</div><p class="soft">Valgono solo se i tre set qui sopra sono vuoti.</p></details></div></details>`,
  'Salva', async f => {
    const x = Object.fromEntries(new FormData(f));
    if (!x.avversario.trim()) throw new Error('Scrivi il nome dell’avversario.');
    if (!/^\d{4}-\d\d-\d\d$/.test(x.data)) throw new Error('Scegli la data.');
    const risultato = leggiRisultato(f);
    if (risultato?.set && p?.risultato?.cronaca && JSON.stringify(risultato.set) === JSON.stringify(p.risultato.set)) risultato.cronaca = p.risultato.cronaca;
    const giocato = risultato ? new FormData(f).getAll('giocato') : undefined;
    const nuovi = { avversario: x.avversario.trim(), data: x.data, ora: x.ora, casa: !!x.casa, luogo: x.luogo.trim(), note: x.note.trim(), rinviata: !!x.rinviata && !risultato, giornata: Number(x.giornata) || null, risultato: risultato || undefined, giocato };
    const id = p?.id || nuovoId();
    await salva(d => {
      const q = d.partite.find(y => y.id === id);
      if (q) Object.assign(q, nuovi);
      else if (p) throw new Error('Questa partita è stata eliminata da un altro dispositivo.');
      else d.partite.push({ id, presenze: {}, ...nuovi });
    }, p ? 'Aggiorna partita' : 'Aggiungi partita');
  }, p ? '<button type="button" id="elimina">Elimina partita</button>' : '');
  // Ogni set è una cifra sola: scritta quella, si passa da soli alla casella dopo.
  const caselle = [...f.querySelectorAll('.parziali input')];
  caselle.forEach((c, i) => {
    c.onfocus = () => c.select();
    c.oninput = () => { if (/^\d$/.test(c.value)) (caselle[i + 1] || c).focus(); };
  });
  // Partita già passata: si apre direttamente sul risultato.
  if (!futura) f.querySelector('details').scrollIntoView({ block: 'start' });
  if (p) f.querySelector('#elimina').onclick = () => {
    if (confirm(`Eliminare la partita contro ${p.avversario}?`)) f.esegui(() => salva(d => { d.partite = d.partite.filter(y => y.id !== p.id); }, 'Elimina partita'));
  };
}

function formSquadra() {
  const riga = g => `<input data-g="${h(g?.id)}" value="${h(g?.nome)}" maxlength="30" autocomplete="off" aria-label="Nome del giocatore">`;
  const f = apri('Squadra e giocatori', `
    <label>Nome della squadra<input name="squadra" value="${h(dati.squadra)}" maxlength="50"></label>
    <label>Campionato<input name="campionato" value="${h(dati.campionato)}" maxlength="60"></label>
    <div class="campo-f">Giocatori<div class="dett" id="giocatori">${dati.giocatori.map(riga).join('')}</div></div>
    <button type="button" id="altro">Aggiungi un giocatore</button>
    <p class="soft">La pagina è pubblica: meglio solo nomi o soprannomi. Per togliere qualcuno, svuota la casella.</p>`,
  'Salva', async f => {
    const x = Object.fromEntries(new FormData(f));
    const g = [...f.querySelectorAll('[data-g]')].map(i => ({ id: i.dataset.g || nuovoId(), nome: i.value.trim() }));
    if (!x.squadra.trim()) throw new Error('Scrivi il nome della squadra.');
    if (g.filter(y => y.nome).length < 2) throw new Error('Servono almeno due giocatori.');
    await salva(d => {
      const usati = new Set(d.partite.flatMap(p => p.giocato || []));
      if (g.some(y => !y.nome && usati.has(y.id))) throw new Error('Non puoi togliere chi ha già giocato: serve per le statistiche.');
      Object.assign(d, { squadra: x.squadra.trim(), campionato: x.campionato.trim(), giocatori: g.filter(y => y.nome) });
    }, 'Aggiorna squadra');
  });
  f.querySelector('#altro').onclick = () => { $('#giocatori').insertAdjacentHTML('beforeend', riga()); $('#giocatori').lastElementChild.focus(); };
}

function formAccesso(poi) {
  if (store.prova) {
    apri('Modalità di prova', '<p>La pagina non è ancora su GitHub: puoi provare tutto, ma le modifiche restano in questo browser.</p>', 'Prova', async () => { await store.collega('prova'); disegna(); poi?.(); });
    return;
  }
  apri('Accesso per la squadra', `<p>Per segnare presenze e risultati serve la chiave della squadra. Si incolla una volta e resta su questo dispositivo.</p>
    <label>Chiave<input type="password" name="chiave" autocomplete="off" spellcheck="false"></label>
    <details><summary>Come si crea la chiave</summary><ol>
      <li>Con l’account GitHub proprietario del repo, apri <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">la pagina delle chiavi</a>.</li>
      <li>In Repository access scegli “Only select repositories” e seleziona <b>${h(repo)}</b>.</li>
      <li>In Permissions aggiungi <b>Contents</b> con “Read and write”.</li>
      <li>Scegli una scadenza che copra la stagione, crea la chiave e incollala qui.</li></ol></details>`,
  'Accedi', async f => {
    const k = f.elements.chiave.value.trim();
    if (!k) throw new Error('Incolla la chiave.');
    await store.collega(k);
    dati = await store.carica();
    disegna();
    poi?.();
  });
}

const azioni = {
  chiudi: () => $('#dlg').close(),
  nuova: () => formPartita(),
  modifica: b => formPartita(dati.partite.find(p => p.id === b.dataset.id)),
  squadra: () => formSquadra(),
  accesso() {
    if (!store.puoScrivere()) formAccesso();
    else if (confirm('Uscire? Per rientrare servirà di nuovo la chiave.')) { store.scollega(); disegna(); }
  },
  ics(b) {
    const p = dati.partite.find(x => x.id === b.dataset.id), a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([L.ics(p, dati.squadra)], { type: 'text/calendar' }));
    a.download = 'partita-padel.ics';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  },
  presenza(b) {
    const { id, g, v } = b.dataset;
    const segna = () => {
      const p = dati.partite.find(x => x.id === id);
      if (!p) return;
      attese.set(`${id}|${g}`, presenza(p, g) === v ? '' : v);
      disegnaProssima();
      document.querySelector(`[data-az=presenza][data-g="${CSS.escape(g)}"][data-v=${v}]`)?.focus({ preventScroll: true });
      clearTimeout(timer);
      timer = setTimeout(salvaPresenze, 1200);
    };
    if (store.puoScrivere()) segna(); else formAccesso(segna);
  },
  misura(b) {
    misura = b.dataset.m;
    disegnaAndamento();
    $(`[data-m=${misura}]`).focus({ preventScroll: true });
  },
  // Porta alla partita nell'elenco, con il resoconto già aperto se c'è.
  vai(b) { location.hash = `#partita-${encodeURIComponent(b.dataset.id)}`; },
  live(b) {
    const p = dati.partite.find(x => x.id === b.dataset.id);
    const altro = leggiLive();
    if (altro && altro.id !== p.id) cancellaLive();
    apriLive({
      partita: p, squadra: dati.squadra, giocatori: dati.giocatori,
      presenti: dati.giocatori.map(g => g.id).filter(g => presenza(p, g) === 'si'),
      puoSalvare: store.puoScrivere, accedi: formAccesso, chiuso: disegna,
      salva: (risultato, giocato) => salva(d => {
        const q = d.partite.find(x => x.id === p.id);
        if (!q) throw new Error('Questa partita non è più in calendario.');
        if (q.risultato && JSON.stringify(q.risultato) !== JSON.stringify(risultato)) throw new Error('Per questa partita c’è già un altro risultato.');
        Object.assign(q, { risultato, giocato, rinviata: false });
      }, 'Risultato dal contapunti'),
    });
  },
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-az]'), f = e.target.closest('[data-filtro]');
  if (b && dati) azioni[b.dataset.az](b);
  if (f && dati) { filtro = f.dataset.filtro; disegnaPartite(); }
});

document.addEventListener('click', leggiPunto);
document.addEventListener('pointerover', leggiPunto);
// Al terzo giocatore esce il primo scelto, come nel contapunti.
document.addEventListener('change', e => {
  const { chi: id, di } = e.target.dataset || {};
  if (!id || !dati) return;
  const prima = scelte[di] || [], campo = e.target.closest('fieldset');
  scelte[di] = e.target.checked ? [...prima, id].slice(-2) : prima.filter(x => x !== id);
  campo.querySelectorAll('[data-chi]').forEach(c => { c.checked = scelte[di].includes(c.dataset.chi); });
  campo.nextElementSibling.innerHTML = analisiScelta(di);
  larghezze();
});
document.addEventListener('toggle', e => { if (e.target.matches?.('.altre')) tutte = e.target.open; }, true);

// Le sezioni seguono l'indirizzo, così il tasto Indietro del telefono torna alla precedente.
function mostraVista() {
  const partita = location.hash.startsWith('#partita-');
  const v = partita ? 'partite' : ['partite', 'squadra'].find(x => location.hash === `#vista-${x}`) || 'prossima';
  document.body.dataset.vista = v;
  document.querySelectorAll('.barra a').forEach(a => { if (a.dataset.v === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  scrollTo(0, 0);
  if (partita) apriPartita();
}
// #partita-<id>: porta alla partita nell'elenco, con il resoconto aperto se c'è.
function apriPartita() {
  if (!dati || !location.hash.startsWith('#partita-')) return;
  if (filtro !== 'tutte') { filtro = 'tutte'; disegnaPartite(); }
  const id = location.hash.slice('#partita-'.length), a = [...document.querySelectorAll('[data-partita]')].find(x => encodeURIComponent(x.dataset.partita) === id);
  if (!a) return;
  const chiuse = a.closest('.altre');
  if (chiuse) chiuse.open = true;
  a.querySelector('.pp')?.setAttribute('open', '');
  a.scrollIntoView();
}
addEventListener('hashchange', mostraVista);
mostraVista();

async function carica() {
  if (occupato) return;
  const v = versione;
  try {
    const d = await store.carica();
    if (!occupato && v === versione && !$('#dlg').open) {
      // Se non è cambiato niente non si ridisegna tutto: chi sta leggendo un resoconto lo ritrova aperto.
      const primo = !dati;
      dati = d;
      if (impronta() === mostrato) disegnaProssima(); else disegna();
      if (primo) { apriPartita(); document.fonts?.ready.then(apriPartita); }
    }
  } catch {
    if (!dati) $('#prossima').innerHTML = '<p>Non riesco a caricare le partite. Controlla la connessione e riapri la pagina.</p>';
  }
}
carica();
// La prossima partita e il conto alla rovescia si aggiornano anche se la pagina resta aperta.
document.addEventListener('visibilitychange', () => { if (document.hidden) salvaPresenze(); else if (!$('#dlg').open) carica(); });
setInterval(() => { if (!document.hidden && !occupato && !$('#dlg').open) disegnaProssima(); }, 60000);
if (repo && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
