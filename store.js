// Lettura e salvataggio dei dati. Su github.io salva nel repo; altrove (prova in locale) nel browser.

const FILE = 'partite.json';
const b64 = s => btoa(Array.from(new TextEncoder().encode(s), b => String.fromCharCode(b)).join(''));
const deB64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0)));

export function trovaRepo({ hostname, pathname }) {
  if (!hostname.endsWith('.github.io')) return null;
  const owner = hostname.slice(0, -'.github.io'.length);
  return `${owner}/${pathname.split('/')[1] || hostname}`;
}

export function creaStore({ repo, fetch, memoria }) {
  const K = `padel:${repo || 'prova'}:`;
  const leggi = k => { try { return memoria.getItem(K + k); } catch { return null; } };
  const scrivi = (k, v) => { try { v == null ? memoria.removeItem(K + k) : memoria.setItem(K + k, v); return true; } catch { return false; } };
  const url = `https://api.github.com/repos/${repo}/contents/${FILE}`;

  async function api(chiave, opzioni = {}) {
    let r;
    try {
      r = await fetch(url, { cache: 'no-store', ...opzioni, headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${chiave}` } });
    } catch { throw new Error('Nessuna connessione: modifica non salvata. Riprova.'); }
    if (r.ok) return r.json();
    const e = new Error(
      r.status === 401 ? 'La chiave non è valida o è scaduta.' :
      r.status === 403 || r.status === 404 ? 'La chiave non ha il permesso di scrivere su questo repo (serve Contents: Read and write).' :
      r.status === 409 ? 'Qualcun altro sta salvando in questo momento. Riprova.' :
      `GitHub ha risposto con un errore (${r.status}). Riprova tra poco.`);
    e.status = r.status;
    throw e;
  }
  const remoto = async chiave => { const f = await api(chiave); return { sha: f.sha, dati: JSON.parse(deB64(f.content)) }; };
  async function pubblico() {
    const r = await fetch(`${FILE}?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) throw new Error('Non riesco a leggere le partite.');
    return r.json();
  }

  return {
    prova: !repo,
    puoScrivere: () => !!leggi('chiave'),
    async carica() {
      if (!repo) { const s = leggi('dati'); return s ? JSON.parse(s) : pubblico(); }
      const chiave = leggi('chiave');
      if (chiave) { try { return (await remoto(chiave)).dati; } catch { /* si ripiega sulla copia pubblica */ } }
      return pubblico();
    },
    async collega(chiave) {
      if (repo) await remoto(chiave);
      if (!scrivi('chiave', chiave)) throw new Error('Questo browser non permette di ricordare la chiave.');
    },
    scollega: () => scrivi('chiave', null),
    // `modifica` viene applicata alla versione più recente: due persone possono salvare senza cancellarsi a vicenda.
    async salva(modifica, messaggio) {
      if (!repo) {
        const dati = await this.carica();
        modifica(dati);
        if (!scrivi('dati', JSON.stringify(dati))) throw new Error('Questo browser non permette di salvare.');
        return dati;
      }
      const chiave = leggi('chiave');
      for (let n = 0; ; n++) {
        const { sha, dati } = await remoto(chiave);
        modifica(dati);
        try {
          await api(chiave, { method: 'PUT', body: JSON.stringify({ message: messaggio, sha, content: b64(JSON.stringify(dati, null, 2) + '\n') }) });
          return dati;
        } catch (e) { if (e.status !== 409 || n >= 2) throw e; }
      }
    },
  };
}
