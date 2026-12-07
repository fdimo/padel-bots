// Contapunti a schermo intero. Ogni punto resta salvato sul telefono: se la pagina si chiude, si riprende da lì.
import { calcola, puoScadere } from './punti.js';

const K = `padel:live:${location.pathname}`;
export const leggiLive = () => { try { return JSON.parse(localStorage.getItem(K)); } catch { return null; } };
const scriviLive = l => { try { l ? localStorage.setItem(K, JSON.stringify(l)) : localStorage.removeItem(K); } catch { /* si continua senza salvataggio */ } };
export const cancellaLive = () => scriviLive(null);

// partita, squadra, giocatori: cosa mostrare; presenti: id già confermati; puoSalvare, accedi, salva: funzioni della pagina.
export function apriLive({ partita, squadra, giocatori, presenti, puoSalvare, accedi, salva, chiuso }) {
  const d = document.querySelector('#live'), $ = s => d.querySelector(s), $$ = s => [...d.querySelectorAll(s)];
  const salvato = leggiLive();
  let live = salvato?.id === partita.id ? salvato : { id: partita.id, primo: null, eventi: [] };
  let ultimo = 0, blocco = null;
  const nomi = [squadra, partita.avversario];

  d.innerHTML = `
    <div class="l-testa"><table><tbody>${[0, 1].map(() => '<tr><th scope="row"></th><td></td><td></td><td></td></tr>').join('')}</tbody></table>
      <button type="button" data-l="chiudi">Chiudi</button></div>
    <div class="l-inizio"><h2>Chi serve per primo?</h2><div class="azioni">${[0, 1].map(i => `<button type="button" data-primo="${i}"></button>`).join('')}</div></div>
    <div class="l-campo">${[0, 1].map(i => `<button type="button" data-punto="${i}"><span class="l-nome"></span><b class="cond"></b><span class="l-serve">Al servizio</span></button>`).join('')}<p class="l-msg" role="status"></p></div>
    <form class="l-fine"><h2></h2><p class="l-set cond"></p>
      <fieldset><legend>Chi ha giocato</legend><div class="l-chi"></div></fieldset>
      <p class="err" role="alert"></p><button type="submit" class="si"></button></form>
    <div class="l-piede"><button type="button" data-l="annulla">Annulla punto</button><button type="button" data-l="tempo">Tempo scaduto</button><button type="button" data-l="azzera">Azzera</button></div>`;
  $$('th').forEach((x, i) => { x.textContent = nomi[i]; });
  $$('[data-primo]').forEach((x, i) => { x.textContent = nomi[i]; });
  $$('.l-nome').forEach((x, i) => { x.textContent = nomi[i]; });
  for (const g of giocatori) {
    const l = document.createElement('label'), c = document.createElement('input');
    l.className = 'spunta'; c.type = 'checkbox'; c.value = g.id; c.checked = presenti.includes(g.id);
    l.append(c, g.nome);
    $('.l-chi').append(l);
  }

  function messaggio(s) {
    const e = s.evento, m = [];
    if (e?.tipo === 'set') m.push(`Set ${e.numero} a ${nomi[e.chi]}, ${e.game.join('-')}`);
    if (e?.tipo === 'game') m.push(s.tb ? 'Tie-break' : `Game ${nomi[e.chi]}`);
    if (s.decisivo) m.push('Game decisivo');
    if (s.star) m.push('Star point');
    if (s.cambio) m.push('Cambio campo');
    return m.join('. ') || (s.tb ? 'Tie-break' : '');
  }

  function mostra() {
    const s = calcola(live), iniziata = live.primo !== null;
    $('.l-inizio').hidden = iniziata;
    $('.l-campo').hidden = !iniziata || s.finita;
    $('.l-fine').hidden = !s.finita;
    $$('tr').forEach((r, i) => [...r.cells].slice(1).forEach((c, k) => {
      const g = s.set[k] || (k === s.set.length ? s.game : null);
      c.textContent = g ? g[i] : '';
      c.className = k === s.set.length ? 'ora' : s.set[k]?.[i] > s.set[k]?.[1 - i] ? 'v' : '';
    }));
    $$('[data-punto]').forEach((b, i) => {
      b.querySelector('b').textContent = s.testo[i] ?? '';
      b.querySelector('.l-serve').classList.toggle('on', s.serve === i);
      b.setAttribute('aria-label', `Punto ${nomi[i]}, ora ${s.testo[i]}${s.serve === i ? ', al servizio' : ''}`);
    });
    $('.l-msg').textContent = messaggio(s);
    $('[data-l=annulla]').disabled = !iniziata;
    $('[data-l=tempo]').hidden = !puoScadere(s);
    if (s.finita) {
      const v = s.set.filter(([a, b]) => a > b).length;
      $('.l-fine h2').textContent = `${v > 1 ? 'Vinta' : 'Persa'} ${v}-${3 - v}`;
      $('.l-set').textContent = s.set.map(x => x.join('-')).join('   ');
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
    if (b.dataset.primo) { live.primo = Number(b.dataset.primo); ultimo = Date.now(); aggiorna(); }
    if (b.dataset.punto) {
      if (Date.now() - ultimo < 350) return; // evita i doppi tocchi
      ultimo = Date.now();
      live.eventi.push(Number(b.dataset.punto));
      navigator.vibrate?.(30);
      aggiorna();
    }
    if (b.dataset.l === 'annulla') { if (live.eventi.length) live.eventi.pop(); else live.primo = null; aggiorna(); }
    if (b.dataset.l === 'tempo' && confirm('Tempo scaduto? Se i game sono pari, il game in corso diventa decisivo. Altrimenti il set va a chi è avanti.')) { live.eventi.push('T'); aggiorna(); }
    if (b.dataset.l === 'azzera' && confirm('Cancellare tutto il punteggio e ricominciare?')) { live = { id: partita.id, primo: null, eventi: [] }; aggiorna(); }
    if (b.dataset.l === 'chiudi') d.close();
  };
  $('.l-fine').onsubmit = async e => {
    e.preventDefault();
    if (!puoSalvare()) { accedi(mostra); return; }
    const tasti = $$('button'), errore = $('.l-fine .err');
    errore.textContent = '';
    tasti.forEach(x => { x.disabled = true; });
    try {
      await salva({ set: calcola(live).set }, $$('.l-chi input:checked').map(x => x.value));
      scriviLive(null);
      d.close();
    } catch (x) { errore.textContent = `${x.message} Il punteggio resta su questo telefono.`; } finally { tasti.forEach(x => { x.disabled = false; }); }
  };
  d.onclose = () => {
    document.removeEventListener('visibilitychange', sveglio);
    blocco?.release().catch(() => {});
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    if (live.primo === null) scriviLive(null);
    chiuso();
  };

  document.documentElement.requestFullscreen?.().catch(() => {});
  d.showModal();
  mostra();
  sveglio();
}
