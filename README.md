# Padel Bots

Calendario, presenze e risultati del campionato AWT Padel, Serie C2.

- I dati sono in `partite.json`. Si modificano dalla pagina, con "Accesso per la squadra".
- Per scrivere serve una chiave GitHub (fine-grained token) limitata a questo repo, con permesso **Contents: Read and write**. La crea il proprietario del repo, una per ogni giocatore, così ognuno segna la propria presenza e le chiavi si possono revocare separatamente.
- La chiave si incolla solo nella pagina e resta su quel dispositivo. Non va mai scritta nei file del repo.
- Il repo è pubblico: niente cognomi, numeri di telefono o note private.

Prove: `node --test`
