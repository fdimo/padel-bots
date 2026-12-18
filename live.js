// Contapunti a schermo intero. Ogni tocco resta salvato sul telefono: se la pagina si chiude, si riprende da lì.
import { calcola, puoScadere } from './punti.js';

const K = `padel:live:${location.pathname}`;
export function leggiLive() {
  try {
    const l = JSON.parse(localStorage.getItem(K));
    // Formato della prima versione: { primo, eventi } con il servizio scelto una volta sola.
    if (l && 'primo' in l) { if (l.primo !== null) l.eventi.unshift({ s: l.primo }); delete l.primo; }
    return l;
  } catch { return null; }
}
const scriviLive = l => { try { l ? localStorage.setItem(K, JSON.stringify(l)) : localStorage.removeItem(K); } catch { /* si continua senza salvataggio */ } };
export const cancellaLive = () => scriviLive(null);

const stessi = (a, b) => a.length === b.length && a.every(x => b.includes(x));

// partita, squadra, giocatori: cosa mostrare; presenti: id già confermati; puoSalvare, accedi, salva: funzioni della pagina.
export function apriLive({ partita, squadra, giocatori, presenti, puoSalvare, accedi, salva, chiuso }) {
  const d = document.querySelector('#live'), $ = s => d.querySelector(s), $$ = s => [...d.querySelectorAll(s)];
  const salvato = leggiLive();
  let live = salvato?.id === partita.id ? salvato : { id: partita.id, eventi: [] };
  let ultimo = 0, blocco = null, cambio = false, solo = false, aperto = false, serv = null, sel = [], batte = '';
  const nomi = [squadra, partita.avversario];
  const nome = id => giocatori.find(g => g.id === id)?.nome || '';
  const iniziale = n => [...n.trim()][0]?.toUpperCase() || '';

  d.innerHTML = `
    <div class="l-testa"><table><tbody>${[0, 1].map(() => '<tr><th scope="row"></th><td></td><td></td><td></td></tr>').join('')}</tbody></table>
      <button type="button" data-l="chiudi">Chiudi</button></div>
    <div class="l-scelta">
      <h2 class="cond"></h2><p class="l-ultimo"></p>
      <div class="l-serv"><h3>Chi serve per primo?</h3><div class="azioni coppia">${[0, 1].map(i => `<button type="button" data-serve="${i}" aria-pressed="false"></button>`).join('')}</div><p class="l-hint"></p></div>
      <div><h3>In campo per noi</h3><div class="l-gioc azioni coppia">${giocatori.map(g => `<button type="button" data-g="${g.id}" aria-pressed="false"></button>`).join('')}</div></div>
      <div class="l-batte"><h3></h3><div class="azioni coppia">${[0, 1].map(() => '<button type="button" data-b="" aria-pressed="false"></button>').join('')}</div><p class="l-hint">Se cambiate idea, si corregge da Giocatori.</p></div>
      <p class="err" role="alert"></p>
      <div class="azioni coppia"><button type="button" data-l="indietro">Torna al punteggio</button><button type="button" class="si" data-l="conferma"></button></div>
    </div>
    <div class="l-scelta l-solo"><h2 class="cond"></h2><p class="l-cosa"></p>
      <div class="azioni coppia">${[0, 1].map(i => `<button type="button" data-solo="${i}"></button>`).join('')}</div>
      <p class="l-hint">Il game conta nel risultato. I suoi punti restano fuori dalle statistiche.</p>
      <button type="button" data-l="indietro">Torna al punteggio</button></div>
    <div class="l-campo">${[0, 1].map(i => `<button type="button" data-punto="${i}"><span class="l-nome"></span><span class="l-chi"></span><b class="cond"></b><span class="l-serve">Al servizio</span></button>`).join('')}<p class="l-msg" role="status"></p></div>
    <form class="l-fine"><h2 class="cond"></h2><ol class="parz l-set" aria-label="Game per set"></ol>
      <fieldset class="scelta-gioc"><legend>Chi ha giocato</legend><div class="l-fine-chi tocchi"></div></fieldset>
      <p class="err" role="alert"></p><button type="submit" class="si"></button></form>
    <div class="l-piede"><button type="button" data-l="annulla">Annulla</button><button type="button" data-l="solo">Solo il game</button><button type="button" data-l="cambio">Giocatori</button><button type="button" data-l="tempo">Tempo scaduto</button><button type="button" data-l="azzera">Azzera</button></div>`;
  $$('th').forEach((x, i) => { x.textContent = nomi[i]; });
  $$('[data-serve],[data-solo]').forEach((x, i) => { x.textContent = nomi[i % 2]; });
  $$('.l-nome').forEach((x, i) => { x.textContent = nomi[i]; });
  // Iniziale nel cerchio, come sulla pagina iniziale.
  const avatar = n => { const a = document.createElement('span'); a.className = 'av'; a.setAttribute('aria-hidden', 'true'); a.textContent = iniziale(n); return a; };
  $$('[data-g]').forEach(x => { x.replaceChildren(avatar(nome(x.dataset.g)), nome(x.dataset.g)); });

  function messaggio(s) {
    const e = s.evento, m = [];
    if (e?.tipo === 'set') m.push(`Set ${e.numero} a ${nomi[e.chi]}, ${e.game.join('-')}`);
    if (e?.tipo === 'game') m.push(s.tb ? 'Tie-break' : `Game ${nomi[e.chi]}`);
    if (s.decisivo) m.push('Game decisivo');
    if (s.star) m.push('Star point');
    if (s.cambio) m.push('Cambio campo');
    return m.join('. ') || (s.tb ? 'Tie-break' : '');
  }

  // Chi di noi serve: resta la scelta fatta; se esce proprio lui, il turno passa a chi entra.
  function chiBatte(s) {
    if (sel.length !== 2 || sel.includes(batte)) return;
    const nuovi = sel.filter(x => !s.campo.includes(x));
    batte = s.chiedi || !s.batte ? '' : sel.includes(s.batte) ? s.batte : nuovi.length === 1 ? nuovi[0] : '';
  }

  function mostra() {
    const s = calcola(live), scelta = !s.finita && (s.chiedi || cambio);
    // Appena si apre la scelta, si parte da chi era già in campo (o dai primi presenti).
    if (scelta && !aperto) {
      sel = s.campo.length ? [...s.campo] : presenti.slice(0, 2);
      serv = null;
      batte = s.batte;
      $('.l-scelta .err').textContent = '';
    }
    aperto = scelta;
    solo = solo && !scelta && !s.finita;
    $('.l-scelta').hidden = !scelta;
    $('.l-solo').hidden = !solo;
    $('.l-campo').hidden = scelta || solo || s.finita;
    $('.l-fine').hidden = !s.finita;

    $$('tr').forEach((r, i) => [...r.cells].slice(1).forEach((c, k) => {
      const g = s.set[k] || (k === s.set.length ? s.game : null);
      c.textContent = g ? g[i] : '';
      c.className = k === s.set.length ? 'ora' : s.set[k]?.[i] > s.set[k]?.[1 - i] ? 'v' : '';
    }));

    if (scelta) {
      const nuovoSet = s.chiedi;
      $('.l-scelta h2').textContent = nuovoSet ? `Set ${s.set.length + 1}` : 'Giocatori e servizio';
      $('.l-ultimo').textContent = nuovoSet && s.evento?.tipo === 'set' ? messaggio(s) : '';
      $('.l-serv').hidden = !nuovoSet;
      $('.l-hint').textContent = s.set.length ? `Con la normale alternanza toccherebbe a ${nomi[s.suggerito]}.` : '';
      $$('[data-serve]').forEach(b => b.setAttribute('aria-pressed', String(serv === Number(b.dataset.serve))));
      $$('[data-g]').forEach(b => b.setAttribute('aria-pressed', String(sel.includes(b.dataset.g))));
      chiBatte(s);
      // Nel tie-break l'ordine è già deciso: chi entra prende il posto di chi esce.
      $('.l-batte').hidden = s.tb || sel.length !== 2;
      $('.l-batte h3').textContent = nuovoSet ? 'Chi di voi serve per primo?' : s.serve ? 'Chi di voi serve il prossimo turno?' : 'Chi di voi sta servendo?';
      $('.l-batte .l-hint').hidden = !nuovoSet;
      giocatori.filter(g => sel.includes(g.id)).forEach((g, i) => {
        const x = $$('[data-b]')[i];
        x.dataset.b = g.id; x.textContent = g.nome; x.setAttribute('aria-pressed', String(batte === g.id));
      });
      $('[data-l=indietro]').hidden = nuovoSet;
      $('[data-l=conferma]').textContent = nuovoSet ? 'Inizia il set' : 'Conferma';
    }

    if (solo) {
      $('.l-solo h2').textContent = s.tb ? 'Solo il tie-break' : 'Solo il game';
      $('.l-cosa').textContent = s.tb ? 'Chi ha vinto il tie-break?' : `Chi ha vinto il game ${s.game[0] + s.game[1] + 1}?`;
    }

    const servizio = i => i === 0 && s.batteOra ? `Serve ${nome(s.batteOra)}` : 'Al servizio';
    $$('[data-punto]').forEach((b, i) => {
      b.querySelector('b').textContent = s.testo[i] ?? '';
      b.querySelector('.l-serve').classList.toggle('on', s.serve === i);
      b.querySelector('.l-serve').textContent = servizio(i);
      b.setAttribute('aria-label', `Punto ${nomi[i]}, ora ${s.testo[i]}${s.serve === i ? `, ${servizio(i).toLowerCase()}` : ''}`);
    });
    $('.l-chi').textContent = s.campo.map(nome).join(' e ');
    $('.l-msg').textContent = messaggio(s);
    $('[data-l=annulla]').disabled = !live.eventi.length;
    $('[data-l=cambio]').hidden = $('[data-l=solo]').hidden = scelta || solo || s.finita || !live.eventi.length;
    $('[data-l=tempo]').hidden = scelta || solo || !puoScadere(s);

    if (s.finita && !$('.l-fine-chi').childElementCount) {
      // Chi è stato in campo almeno una volta; se nessuno è stato segnato, chi aveva confermato.
      const inCampo = [...new Set(live.eventi.flatMap(e => e?.c || []))];
      for (const g of giocatori) {
        const l = document.createElement('label'), c = document.createElement('input'), v = document.createElement('span');
        l.className = 'tocco'; c.type = 'checkbox'; c.value = g.id; c.checked = (inCampo.length ? inCampo : presenti).includes(g.id);
        v.append(avatar(g.nome), g.nome);
        l.append(c, v);
        $('.l-fine-chi').append(l);
      }
    }
    if (!s.finita) $('.l-fine-chi').replaceChildren();
    if (s.finita) {
      const v = s.set.filter(([a, b]) => a > b).length;
      $('.l-fine h2').textContent = `${v > 1 ? 'Vinta' : 'Persa'} ${v}-${3 - v}`;
      $('.l-set').replaceChildren(...s.set.map(([a, b], i) => {
        const li = document.createElement('li'), k = document.createElement('small'), n = document.createElement('b');
        li.className = a > b ? 'v' : ''; k.textContent = `Set ${i + 1}`; n.textContent = `${a}-${b}`;
        li.append(k, n); return li;
      }));
      $('.l-fine [type=submit]').textContent = puoSalvare() ? 'Salva il risultato' : 'Accedi per salvare';
    }
    return s;
  }
  const aggiorna = () => { scriviLive(live); $('.l-fine .err').textContent = ''; return mostra(); };

  // Lo schermo resta acceso mentre si segna.
  async function sveglio() { try { if (d.open && !document.hidden) blocco = await navigator.wakeLock?.request('screen'); } catch { /* non supportato */ } }
  document.addEventListener('visibilitychange', sveglio);

  d.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    const s = calcola(live);
    if (b.dataset.serve) { serv = Number(b.dataset.serve); mostra(); }
    if (b.dataset.g) {
      const id = b.dataset.g;
      // In campo sono sempre due: scegliendone un terzo esce il primo scelto.
      sel = sel.includes(id) ? sel.filter(x => x !== id) : [...sel, id].slice(-2);
      mostra();
    }
    if (b.dataset.b) { batte = b.dataset.b; mostra(); }
    if (b.dataset.solo) {
      if (Date.now() - ultimo < 350) return;
      ultimo = Date.now();
      live.eventi.push({ g: Number(b.dataset.solo) });
      solo = false;
      navigator.vibrate?.(30);
      aggiorna();
    }
    if (b.dataset.punto) {
      if (Date.now() - ultimo < 350) return; // evita i doppi tocchi
      ultimo = Date.now();
      live.eventi.push(Number(b.dataset.punto));
      navigator.vibrate?.(30);
      aggiorna();
    }
    const azione = b.dataset.l;
    if (azione === 'conferma') {
      const err = $('.l-scelta .err');
      if (s.chiedi && serv === null) { err.textContent = 'Scegli chi serve per primo.'; return; }
      if (sel.length !== 2) { err.textContent = 'Scegli i due giocatori in campo.'; return; }
      if (!s.tb && !batte) { err.textContent = 'Scegli chi di voi serve.'; return; }
      const ev = {};
      if (s.chiedi) ev.s = serv;
      if (!stessi(sel, s.campo)) ev.c = [...sel];
      if (batte && batte !== s.batte) ev.b = batte;
      if (Object.keys(ev).length) live.eventi.push(ev);
      cambio = false;
      ultimo = Date.now();
      aggiorna();
    }
    if (azione === 'cambio') { cambio = true; mostra(); }
    if (azione === 'solo') { solo = true; ultimo = Date.now(); mostra(); }
    if (azione === 'indietro') { cambio = solo = false; ultimo = Date.now(); mostra(); }
    if (azione === 'annulla') { cambio = solo = false; live.eventi.pop(); aperto = false; aggiorna(); }
    if (azione === 'tempo' && confirm('Tempo scaduto? Se i game sono pari, il game in corso diventa decisivo. Altrimenti il set va a chi è avanti.')) { live.eventi.push('T'); aggiorna(); }
    if (azione === 'azzera' && confirm('Cancellare tutto il punteggio e ricominciare?')) { live = { id: partita.id, eventi: [] }; cambio = aperto = false; aggiorna(); }
    if (azione === 'chiudi') d.close();
  };
  $('.l-fine').onsubmit = async e => {
    e.preventDefault();
    if (!puoSalvare()) { accedi(mostra); return; }
    const tasti = $$('button'), errore = $('.l-fine .err');
    errore.textContent = '';
    tasti.forEach(x => { x.disabled = true; });
    try {
      await salva({ set: calcola(live).set, cronaca: live.eventi }, $$('.l-fine-chi input:checked').map(x => x.value));
      scriviLive(null);
      d.close();
    } catch (x) { errore.textContent = `${x.message} Il punteggio resta su questo telefono.`; } finally { tasti.forEach(x => { x.disabled = false; }); }
  };
  d.onclose = () => {
    document.removeEventListener('visibilitychange', sveglio);
    blocco?.release().catch(() => {});
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    if (!live.eventi.length) scriviLive(null);
    chiuso();
  };

  document.documentElement.requestFullscreen?.().catch(() => {});
  d.showModal();
  mostra();
  sveglio();
}
