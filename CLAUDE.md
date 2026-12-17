# Città in Affari

Monopoly educativo di classe per un CFP (studenti 14-18 anni): allena percentuali, proporzioni ed economia di base (ricavi, costi, utile, tasse, prestiti) attraverso decisioni. Il docente (admin) crea la partita, gli studenti entrano da link/QR/codice senza registrarsi.

**Lingua:** testi dell'app, documentazione e spiegazioni rivolte all'utente sempre in italiano. L'utente è un docente con basi di programmazione ma poca pratica: spiegare le scelte importanti in modo semplice e dire sempre come provare ciò che è stato fatto.

## Comandi

| Comando | Cosa fa |
|---|---|
| `npm run dev` | Avvia l'app in locale (http://localhost:5173) |
| `npm test` | Esegue tutti i test (Vitest) |
| `npm run simula` | Simula centinaia di partite e stampa durata e giri stimati |
| `npm run build` | Controllo dei tipi + build di produzione in `dist/` |
| `npm start` | Avvia il server (`server/index.ts`): serve `dist/` e, con `DATABASE_URL`, le funzioni del database. È il comando usato da Railway |
| `npm run db -- avvia` / `ferma` / `azzera` | Database locale in Docker (PostgreSQL 16, porta 55432): la prima volta scrive `DATABASE_URL` in `.env.local` e crea `db/seed.sql` con password casuali; `azzera` cancella tutto e riparte |
| `npm run verifica -- URL` | Controlla da fuori un sito (anche quello online): non fa l'accesso e non scrive niente. Senza URL controlla `npm run dev` su 5173 |
| `npm run finti -- CODICE 12` | Fa entrare 12 giocatori finti in una sala d'attesa (solo database locale); con `gioca` in fondo giocano da soli una partita individuale. Parlano con `npm run dev` (altra porta: `SITO=http://127.0.0.1:5174`) |

## Struttura

```
src/game/      MOTORE PURO: stato + azione = nuovo stato. Test accanto ai file (*.test.ts).
               public.ts = vista dello stato senza risposte; regia.ts = quando l'host muove da solo (Individuale)
src/content/   CONTENUTI E NUMERI: tabellone, attività, carte, domande, eventi, regole di default
src/lib/       utilità (formato "1.000 €", salvataggio nel browser, navigazione fra le pagine, grafica.ts = 3D o semplificata,
               elenco.ts = elenco di studenti incollato nella pagina della classe)
src/feedback/  risultati di una partita (risultati.ts) e commento finale generato da regole (commento.ts);
               testi e soglie del commento stanno in src/content/commenti.ts
src/net/       rete: config (c'è il database?), client (ClientDb: tabelle, funzioni, accesso, campanello), docente, giocatore,
               vista pubblica, host (stato e mosse),
               risultati (salvataggio, lettura, classifiche).
               database.test.ts avvia il server e prova la sicurezza sul database locale (si salta se è spento)
src/features/  schermate: squadre/ (impostazioni, schermo LIM, pannelli, gestione, menu docente, finale),
               home/, giocatore/ (PC o telefono: ingresso, sala d'attesa, Gioco.tsx e Gestione.tsx per la partita individuale),
               docente/ (accesso, classi, nuova partita, sala d'attesa sulla LIM, Risultati.tsx = risultati e classifica,
               Domande.tsx = archivio delle domande del docente),
               individuale/ (useHost.ts = host della partita, SchermoHost.tsx = lavagna)
src/ui/        componenti condivisi: Palco 16:9, Tabellone, Dado, Passo, Avanza, identità colore+forma, grafico;
               Dadi.tsx e Podio.tsx scelgono fra 2D e 3D, Ripiego.tsx torna al 2D se il 3D si rompe, Illustrazione.tsx,
               Effetti.tsx (contanti che scorrono, coriandoli, timbro; stili in src/effetti.css, in em),
               Sportello.tsx (banca: prima "Chiedi un prestito" o "Restituisci", poi l'importo; lavagna e telefono)
src/three/     scene 3D (react-three-fiber): Dadi3D, Podio3D (podio oro, argento e bronzo, città chiara sullo sfondo), Citta3D (la città della partita),
               pedina.tsx (la pedina solida con la faccia, usata da podio e città), disegni.ts (texture disegnate al volo).
               Si importano SOLO con lazy(): three pesa ~240 kB compressi e non deve finire nel pacchetto principale
public/illustrazioni/  disegni di attività, caselle speciali, eventi (ev-…), investimenti (inv-…), banca e asta (<id>.webp);
               l'elenco di quelli presenti è in src/content/illustrazioni.ts
scripts/       simula.ts, entra-finti.ts, db.ts (database locale in Docker), verifica-online.ts (controllo in sola lettura del sito online), ritaglia-icone.py (foglio di disegni di Gemini → file .webp; `--griglia 3x2 --nomi a,b,…` per fogli diversi dal 4 × 4 delle attività)
server/       server Node per Railway: index.ts (avvio), api.ts (porta al database, accesso docente, registrazione con codice),
               db.ts (transazione con ruolo anon/authenticated), tabella.ts (SQL dalle richieste, solo tabelle in elenco),
               eventi.ts (campanello: LISTEN di Postgres → Server-Sent Events), statico.ts (dist/ compresso), migrazioni.ts.
               In locale gira dentro Vite (plugin in vite.config.ts)
db/migrazioni/  SQL versionato, una migrazione per tappa, applicato dal server all'avvio; db/seed.example.sql (db/seed.sql è ignorato)
docs/          REGOLE, ROADMAP, DATABASE, SCHEDA-SQUADRA, REVISIONE-UX (problemi di grafica e utilizzo trovati a dicembre 2026 e piano U1-U5)
bozzetti/      pagine di prova della nuova grafica (dati finti, non fanno parte dell'app né della build)
```

## Regole di architettura (non derogabili)

1. **Motore puro separato da UI e rete.** `src/game/` non importa mai React, la rete, Three.js né `src/content/`. Regole e contenuti arrivano come parametri (`state.rules`, `content`). Il motore non legge l'ora (arriva in `action.at`) e non usa `Math.random` (generatore con seme dentro lo stato).
2. **Contenuti e numeri solo in `src/content/` o nel database.** Mai dentro la logica: nessun prezzo, percentuale o testo di gioco in `src/game/` o nei componenti.
3. **Le due modalità usano lo stesso motore.** Un "round" in Squadre è fatto di turni in sequenza (una pedina attiva), in Individuale è simultaneo (tutte attive).
4. **Livelli con feature flag** (`rules.level`, `rules.features`). L'MVP implementa solo il livello 1.
5. Ogni movimento di contanti passa da `moveCash` con una causale: `checkInvariants` verifica che i conti tornino.

## Motore in breve

- Modello di un'attività: `customers`, `servicePrice`, `variableCost`, `fixedCosts`. `businessFigures(state, content, b)` restituisce i numeri del giro con l'evento applicato; `breakEvenCustomers` il punto di pareggio; `taxesOn` le tasse a scaglioni (`rules.taxBrackets`, interruttore `features.progressiveTax`).
- Fasi del turno: `lancio` (gestione: banca, prezzi, un investimento; `turnDeadlineMs`, allo scadere `TIMEOUT` tira i dadi da solo) → `movimento` (animazioni, conto del Via) → `decisione` (timer) → `asta` → `raffica` → `riepilogo` → prossimo turno/round, oppure `finita`.
- Asta (`features.auction`): un'attività libera toccata nel round diventa un lotto in `state.auction.lots`, aperto a tutte le pedine. Squadre = `'rialzo'` (`BID` fa ripartire `auction.deadlineMs`; prima offerta con `decisionSeconds`, poi `auctionSeconds`), Individuale = `'busta'` (una `BID` o `AUCTION_PASS` a testa). `AUCTION_END` chiude subito; `TIMEOUT` vale solo a scadenza passata. Limiti: `auctionBase`, `minBid`, `bidLimit` (contanti + prestito possibile).
- Quiz a raffica (`features.rapidQuiz`, solo con l'asta): `RAPID_ANSWER` su `content.rapidQuestions`, ±`rapidStepPct` fino a ±`rapidMaxPct`, prezzo = `rapidPrice(offerta, pct)`. Le risposte finiscono in `seat.rapidAsked/rapidCorrect` e **non** in `seat.correct` (niente punti). Esito in `lot.result`; `state.auction` si azzera a inizio turno.
- Prezzi (`features.ownerPricing`): `SET_PRICE` sceglie lo scalino (`rules.priceLevels`, `priceStepPct`); a ogni scalino si sposta `priceCustomersPct` di clienti, meno la qualità dell'attività (`priceSensitivityPct`). Le scelte per attività stanno in `state.shops[businessId]` (`shopOf`); `businessFigures(…, supplierPct, priceLevel?)` le applica (percentuali sommate a evento e fornitore) e con `priceLevel` fa la previsione per un altro prezzo. `servicePrice` può avere i centesimi (`euroPreciso`); `effectiveReceipt` segue il prezzo.
- Investimenti (`features.investments`): `INVEST` paga `investmentCost` (causale `investimento`) e apre una domanda da `content.investmentQuestions` in `state.investing[seatId]`; `INVEST_ANSWER` applica l'effetto pieno o ridotto (`rules.investWrongPct`). Uno per turno (per round in Individuale), ognuno una volta per attività. Risposte in `seat.investAsked/investCorrect`, **niente punti**. Squadre: solo in `lancio`, `ROLL` bloccato finché la domanda è aperta, `TIMEOUT` la chiude a `deadlineMs`. Individuale: in qualsiasi fase, senza fermare il round; una domanda aperta si chiude al cambio di round.
- Con `features.auction` spento resta il vecchio acquisto: offerta Compra/Passa e domanda con sconto (`purchaseQuestions`).
- Tabellone: `content.board[0]` è il Via; la UI lo disegna nell'angolo in alto a sinistra (`POSTO_DEL_VIA` in `src/ui/Tabellone.tsx`). Gli altri 3 angoli e le caselle a metà dei lati corti sono Imprevisti (5 in tutto); non c'è più la Sosta libera (il motore conosce ancora `sosta`: la usa il tabellone dei test in `src/game/testkit.ts`).
- Imprevisto: domanda da `content.chanceQuestions`, premio `rules.chanceBonus` o penale `rules.chanceMalus`. Fornitore: `SupplierQuestion.discountPct` → `seat.supplierDiscountPct` (resta il migliore), applicato ai costi variabili al prossimo `settleVia` e poi azzerato.
- Banca: azione `BANK` valida in `lancio` e `decisione` per la pedina attiva; non chiude la decisione. Le operazioni fatte prima del lancio stanno in `state.preRoll` e finiscono negli esiti del turno.
- `reduce(state, action, content)` restituisce un nuovo stato; un'azione non valida restituisce lo stesso oggetto.
- "Annulla ultima mossa" = tornare allo stato precedente (lo stato è JSON puro). La pila delle mosse è in `src/game/history.ts` (ultime 12 mosse "significative"); dopo l'annullamento l'orologio riparte da adesso.
- Il tempo trascorso si legge con `elapsedAt(state, now)`: fermo in pausa e a partita finita.
- La partita finisce solo a fine round: per giri (`maxLaps`, contati sulla pedina più avanti) o per tempo (`maxMinutes`).

## Sincronizzazione (tappe c-d)

Host autorevole: il dispositivo dell'admin applica le azioni con il motore. Il database fa da bacheca: i giocatori scrivono in `game_actions` tramite funzione controllata; l'host riceve (campanello + controllo ogni secondo), applica, salva `game_state` (completo, solo admin) e pubblica `game_public` (solo nickname e numeri; risposta corretta visibile solo a domanda chiusa). Riconnessione: token casuale nel browser, nel database solo la sua impronta. La modalità Squadre gira tutta sul PC dell'admin.

Fatto con la tappa c: i giocatori non leggono nessuna tabella, nemmeno `game_public`: usano la funzione `stato_pubblico(id)`, riletta ogni 3 secondi (`src/net/pubblico.ts`), più un "campanello" (`partita:<id>`) che non porta dati: trigger → `pg_notify('citta_eventi')` → server → `/api/eventi` (Server-Sent Events) → `db().ascolta(canale, cb)`. In sala d'attesa `game_public` la scrive il database con dei trigger. Le pagine si scelgono dall'indirizzo (`src/lib/percorso.ts`): `/`, `/squadre`, `/g/CODICE`, `/docente/...`. Il server scrive in `index.html` `<meta name="citta-database" content="1|0">` (`src/net/config.ts` lo legge): senza `DATABASE_URL` il sito mostra solo un avviso (non c'è più la partita veloce: ogni partita nasce dall'area docente e `/squadre` senza una partita con `gameId` torna a `/docente`). In Squadre gli alunni non entrano da nessun dispositivo: nella sala d'attesa il docente scrive il nome di ogni alunno presente (un campo solo) e lo mette nella squadra evidenziata ("Metti qui" cambia squadra); niente QR né codice. Un nome nuovo diventa uno studente della classe (solo nickname); un nome già presente nella classe riprende lo stesso studente, così la classifica della classe lo segue. La partita a squadre gira sul motore locale con gli id delle pedine del database come `seatId` e `gameId` nel salvataggio.

Fatto con la tappa d (Individuale):

- **Host** = `useHost` nella pagina `/docente/partita/:id` (dentro `SalaAttesa`, che resta montata). Stato vero in un `ref`; legge `game_actions` (campanello `mosse:<id>` + controllo ogni secondo), applica con `muovi`, salva `game_state` (`{ v, regia, ultimaAzione }`, con `host_id`: se un'altra scheda prende la partita questa si ferma) e pubblica `game_public`. Al ricaricamento riparte in pausa (`resumeSaved` + `ripresa`).
- **Regia** (`src/game/regia.ts`, pura): `Regia = { gioco, passo, pronti, inizioPasso, visti, assenze }`. `muovi(regia, mossa, at, content, daGiocatore)` applica una mossa del motore oppure `PRONTO` (ho tirato / ho letto il Via / avanti); `prossima(regia, tempi)` dice la mossa automatica e a che tempo di gioco (ROLL, ARRIVE, TIMEOUT, AUCTION_END, NEXT, chiusura di una domanda d'investimento scaduta). Chi non dà segni di vita per `TEMPI_REGIA.roundDiAssenza` round non viene aspettato. Tempi in `TEMPI_REGIA` (`src/content/regole.ts`).
- **Vista pubblica** (`publicState` in `src/game/public.ts`): stessa forma di `GameState`, ma senza `rng`, mazzi, storico risposte, `correct`/`explanation` delle domande aperte (`correct = NASCOSTA`) e offerte in busta prima dell'apertura. L'host pubblica `PubblicoGioco = { fase: 'gioco', stato, trascorso, pronti, attesi }`. Ogni volta che si aggiunge allo stato qualcosa di segreto va nascosto lì (c'è un test che gioca partite intere e cerca fughe).
- **Telefono** (`Gioco.tsx`): riceve la vista con `useVista` (versione + età della pubblicazione, per riportare l'orologio della partita su quello del telefono), usa le stesse funzioni di calcolo del motore, manda le mosse con `inviaAzione` → funzione `invia_azione` (pedina ricavata dal token, solo mosse da giocatore, freno a 12 mosse in 3 secondi).
- A fine partita l'host mette `games.status = 'finita'` (il trigger riscrive la vista pubblica, quindi la ripubblica subito dopo) e cancella le mosse.
- In Individuale non c'è "Annulla"; la scheda dell'host deve restare in primo piano (i browser rallentano i timer delle schede nascoste).
- **Togliere un giocatore** (dicembre 2026): `REMOVE_SEAT` nel motore vale solo in `lancio` (anche in pausa) e mai sull'ultima pedina; le attività tornano libere (`state.shops` azzerato), la pedina va in `state.retired` (serve a `checkInvariants` per gli affitti già pagati e al telefono per scrivere "Sei uscito dalla partita"), le sue risposte si cancellano. Nella regia il docente manda `TOGLI` (`useHost().togli`, menu del docente → "Togli un giocatore"): la pedina entra in `regia.inUscita`, non viene più aspettata e `prossima` manda `REMOVE_SEAT` al primo `lancio`. `TOGLI` e `REMOVE_SEAT` non sono mosse da giocatore (`invia_azione` non le accetta). Vale anche in Squadre dal motore, ma lì non c'è il pulsante.
- **Tabellone sul dispositivo dello studente** (`src/features/giocatore/TabelloneGiocatore.tsx`, pulsante "Tabellone" accanto a Banca e Attività): lo stesso `Tabellone` della lavagna con `semplice` (niente pedine 3D né caselle animate), rimpicciolito con `transform: scale` dentro `.tabellone-cornice`; sotto, l'elenco dei giocatori con casella e numero di attività, a grandezza normale.

## Risultati (tappa e)

- `risultatiCommentati(state, content, voce)` in `src/feedback/` è pura: classifica, numeri di contorno e commento ("tu" per chi gioca da solo, "voi" per squadre e coppie). La usano la lavagna (Finale, "Commenti delle squadre") e `salvaRisultati` in `src/net/risultati.ts`.
- Chi salva: in Individuale `useHost` appena la partita finisce (al posto del vecchio cambio di stato: `salva_risultati` segna anche la partita come finita); in Squadre `Finale.tsx`, solo se la partita ha un `gameId` (codice del database caricato con `import()` dinamico).
- Chi legge: telefono con `mioRisultato` (`src/features/giocatore/Risultato.tsx`), docente in `/docente/risultati/:id` e `/docente/classe/:id/classifica`. Una partita finita riaperta da `/docente/partita/:id` porta ai risultati.
- Nome e cognome compaiono solo nella pagina della classe e nei due file CSV. Risultati e commenti non contengono nomi.
- Eliminare uno studente toglie anche i risultati delle pedine rimaste senza nessuno e il suo nickname dalle partite finite (trigger `interno.membro_tolto`).

## Domande del docente

- Pagina `/docente/domande` (`src/features/docente/Domande.tsx`): imprevisti, fornitore e raffica divisi per difficoltà (`facile`, `normale`, `difficile`); scrivere, modificare, cancellare, oppure caricare un JSON. Le domande di acquisto e investimento restano generate dai numeri delle attività.
- Logica in `src/content/domande.ts`: `controllaDomanda` (accetta i campi del file: `risposte`, `giusta` come testo o numero da 1), `leggiFileDomande`, `DOMANDE_DI_PARTENZA` (le 267 già pronte con la loro difficoltà: imprevisti per elenco di id, fornitore per sconto, raffica per prefisso dell'id, `raf-dif-` = difficile, `raf-fac-` e gli altri di `RAFFICA_FACILI` = facile), `domandePartita(archivio, livello)` con `componi` (miscuglio `MIX_LIVELLO`: Normale 20/70/10, Difficile 5/25/70 facili/normali/difficili). Limiti in `LIMITI_DOMANDA` e `MIN_DOMANDE`, ripetuti nella migrazione. Esempio JSON e testo per l'LLM in `src/content/domandeEsempio.ts` (copia in `docs/domande-esempio.json`, un test le confronta).
- Fornitore: sconto = difficoltà (`SCONTO_FORNITORE`: 10/20/30).
- In partita la domanda ha un bordo del colore della sua difficoltà (verde facile, giallo normale, rosso difficile) e l'etichetta con i pallini (`src/ui/Difficolta.tsx`), su lavagna e telefono. La difficoltà viaggia in `Question.difficulty` (facoltativa: le domande generate dai numeri non ce l'hanno).
- La pagina Domande propone di aggiungere le domande già pronte che mancano nell'archivio e di aggiornare la difficoltà di quelle copiate (confronto con `impronta`).
- Alla creazione della partita (`NuovaPartita`, con la scelta Normale/Difficile) le domande si copiano in `games.domande`; l'host le usa con `contenutoPartita(deckId, domande)` (stesso oggetto = stesso mazzo). In Squadre stanno anche nel salvataggio del browser (`domande` di `usePartitaLocale`). Il telefono non le riceve: usa `mazzo()` solo per i conti.

## Database in sintesi (dettagli in docs/DATABASE.md)

`admins`, `classes`, `students` (nickname, nome, cognome), `rule_presets`, `games`, `game_seats` (pedine), `game_members` (persone dietro la pedina), `game_public` (con `version`), `blocked_words`, `game_state`, `game_actions`, `seat_results` (una riga per pedina: punteggio, `details`, `comment`), `answers` (una riga per domanda), `domande` (archivio del docente). RLS: il docente vede solo i propri dati; i giocatori non leggono nessuna tabella e passano da funzioni (`trova_partita`, `stato_pubblico`, `vista_pubblica`, `elenco_nickname`, `entra_in_partita`, `riprendi_partita`, `esci_dalla_partita`, `scegli_pedina`, `invia_azione`, `mio_risultato`). Il docente salva con `salva_risultati` e legge le classifiche con `classifica_classe` e `argomenti_classe` (solo nickname). Le funzioni di servizio stanno nello schema `interno`, non esposto.

## Vincoli

- **Tempo:** partita di 45-50 minuti reali, mai più di 60. Animazioni di 2-3 secondi al massimo e sempre saltabili; riepiloghi che avanzano da soli. `src/game/simulate.test.ts` verifica la durata stimata: se cambi regole o tempi, deve restare verde.
- **Schermo LIM:** 16:9 a tutto schermo, nessuno scroll, leggibile dal fondo dell'aula, pulsanti di almeno 64 px, solo tocco (niente hover).
- **Schermo del giocatore (Individuale, fino a 9):** soprattutto PC, anche telefono. Una decisione per schermata, contanti e patrimonio sempre visibili. Telefono: tutto in colonna; PC (≥ 960 px): cruscotto e pulsanti Banca/Attività a sinistra, decisione a destra (`.gioco-griglia` in `src/pagine.css`).
- **Leggibilità (studenti con DSA):** testi brevi, numeri separati dal testo, colore mai come unico indicatore, importi in formato italiano (`1.000 €`, vedi `src/lib/formato.ts`).
- **3D:** ultima tappa; il gioco deve essere completo in 2D. Opzione "grafica semplificata" e fallback automatico senza WebGL.

## Privacy (giocatori in gran parte minorenni)

- Si raccolgono solo nickname, nome e cognome.
- In ogni schermata visibile ad altri compare solo il nickname, anche nell'elenco "scegli il tuo nome". Nome e cognome li vede solo l'admin.
- Filtro sui nickname offensivi; l'admin può rinominare o espellere dalla sala d'attesa.
- Database su Railway in regione europea (EU West). Funzioni admin per esportare e cancellare definitivamente studente o classe.
- Mai chiavi segrete nel codice o nei commit (solo `.env.local`, ignorato da git). Anche `db/seed.sql` (password di prova locali) è ignorato: nel repository c'è `seed.example.sql`.
- Le pagine fuori dal palco (telefono, area docente) hanno gli stili in `src/pagine.css`, in px veri. La pagina della classe è l'unica con nomi e cognomi.

## Deploy

Tutto su **Railway** (scelta del docente, dicembre 2026: niente Supabase). Due servizi: il sito (`railway.json`: build `npm run build`, avvio `npm start` = `tsx server/index.ts`) e PostgreSQL in EU West. Variabili del servizio del sito: `DATABASE_URL=${{Postgres.DATABASE_URL}}` e, solo per creare o reimpostare l'account docente, `CODICE_DOCENTE` (da togliere subito dopo). Mai `VITE_` davanti a queste variabili: finirebbero nel codice del browser.

- Il server applica le migrazioni di `db/migrazioni/` all'avvio: un push con una migrazione nuova cambia il database di produzione. **Chiedere prima** di pushare una migrazione quando il database online esiste.
- Passi per il docente in `README.md` ("Mettere online (Railway)"). Dopo ogni cambio di database o di variabili: `npm run verifica -- URL-del-sito`.
- Mai fare deploy manuali né modifiche al database di produzione senza chiedere.
- Login docente: tabella `auth.users` (bcrypt con pgcrypto), sessioni in `interno.sessioni` (solo l'impronta del token, 30 giorni), token nel `localStorage` (`citta-in-affari/docente`) e inviato come `Authorization: Bearer`. `auth.uid()` legge `request.jwt.claim.sub`, impostato dal server per ogni transazione: per questo le regole RLS delle tappe c-e sono rimaste identiche.

## Interfaccia (tappa b)

- **Palco 16:9:** lo schermo LIM è disegnato su 1600 × 900 px virtuali e scalato a tutto schermo (`src/ui/Palco.tsx`). Le misure in `src/stile.css` sono px del palco.
- **Stile "città arcade", versione essenziale** (tappa f2, scelta del docente): sfondo cielo (`--cielo`), inchiostro blu-viola, giallo per l'azione principale e per chi è di turno, pulsanti e riquadri principali con ombra piena (`--rilievo`). Colori e ombre sono variabili in cima a `src/stile.css` e valgono anche per le pagine fuori dal palco (`src/pagine.css`: telefono e area docente, stesso sfondo cielo). Un solo carattere: Atkinson Hyperlegible.
- **Poche cose sullo schermo** (il docente trovava la lavagna troppo piena): su una casella solo striscia di categoria, disegno e nome, niente prezzi; nella colonna laterale solo tempo, giro e contanti di ogni squadra (patrimonio, prestiti, attività e giri si aprono toccando la riga; l'evento di mercato mostra il titolo e si apre con un tocco); nell'asta il negozio e l'offerta in grande, quattro numeri in fila e un pulsante per squadra. Prima di aggiungere un numero o un riquadro alla lavagna, chiedersi dove si può leggere con un tocco.
- **Domande sulla lavagna:** premio e penale stanno in due etichette (✓ / ✗, `.domanda-posta`) sopra il testo; il testo è più grande quando la domanda è corta (`misuraDomanda` in `Pannelli.tsx`). La più lunga deve stare nel pannello senza tagli: se si allungano le domande, ricontrollare.
- **Caselle:** comprata = bordo del colore del proprietario e la sua forma nell'angolo; le pedine stanno su un "vassoio" bianco (in alto a destra sulle attività, in basso sulle caselle speciali) per vedersi anche sui fondi colorati.
- **Identità delle pedine:** sempre colore + forma (`src/ui/identita.tsx`), mai solo colore. `seat.color` (e `game_seats.pedina`) va da 0 a 35: personaggio = indice % 9, colore = ⌊indice / 9⌋ (4 colori per personaggio, `descriviPedina` = "Stella viola"). Due pedine della stessa partita non hanno mai lo stesso personaggio (indice unico nel database; il trigger dà il primo libero). In Individuale l'alunno sceglie in sala d'attesa (`SceltaPedina`, funzione `scegli_pedina`); il docente cambia qualsiasi pedina toccandola nella sua sala d'attesa (anche le squadre). `Personaggio` è la stessa forma con una faccia (tappa f5) e si usa dove la pedina "è il giocatore" (tabellone, colonna laterale, intestazioni, telefono, sala d'attesa, podio); `Forma` senza faccia resta per i segni piccoli: proprietario di una casella, legende dei grafici, righe dell'asta.
- **Tempi delle animazioni:** `TEMPI_UI` in `src/content/regole.ts`. Ogni animazione si salta con un tocco; i riepiloghi avanzano da soli (`src/ui/Avanza.tsx`).
- **Modalità Squadre sulla lavagna:** stato e cronologia in `localStorage` (`citta-in-affari/squadre/v6`), salvati a ogni mossa; al ricaricamento la partita riparte in pausa.
- **Conto del Via** (`ContoVia.tsx`): copre il tabellone ma lascia visibile la colonna laterale; nessun timer, nessun avanzamento automatico.
- **Grafici:** due serie al massimo, nome scritto a fine linea, colori verificati per i daltonici (`src/ui/GraficoPareggio.tsx`). Niente hover: i valori si leggono toccando il grafico.
- **Salvataggio:** quando cambia la forma delle regole dentro lo stato, cambiare la versione della chiave in `usePartitaLocale.ts` (oggi `v6`; va cambiata anche quando cambia l'ordine delle caselle).
- **Gestione** (`src/features/squadre/Gestione.tsx`): dialogo aperto dal pulsante in alto prima del lancio; prezzo con previsione "adesso / nuovo prezzo", carte degli investimenti, domanda ed esito. Con una domanda aperta non si chiude.
- **Mai mostrare la risposta prima del tempo:** nei testi che accompagnano una domanda non compare nessun numero calcolato (per esempio il prezzo scontato).

## Grafica (tappa f)

- **Il 3D è solo sulla lavagna e solo un abbellimento:** dadi della modalità Squadre (`Dadi`), città nel pannello del lancio in Squadre (`Citta`), pedine sul tabellone (`PedineTabellone`, entrambe le modalità) e podio della schermata finale (`Podio`, usato da entrambe le modalità). Telefono e dado piccolo della lavagna individuale restano 2D. Il numero del dado lo decide sempre il motore: la scena lo mostra soltanto.
- **Scelta 2D/3D:** `useGrafica3D()` in `src/lib/grafica.ts` = scelta del docente (`localStorage`, chiave `citta-in-affari/grafica`; pulsante nel menu del docente, gruppo Schermo) **e** WebGL presente. Senza scelta salvata: 3D, tranne con "riduci animazioni" del sistema. Mentre il 3D si scarica, o se si rompe (`Ripiego`), si vede il 2D.
- **Camera ortografica** in tutte le scene: così i cartellini HTML con nome e punti si allineano ai gradini (`PASSO × zoom` px; le misure sono ripetute in `src/ui/Podio.tsx` per non importare la scena). Nessun testo da leggere dentro la scena, a parte la posizione sul gradino.
- Podio: gradini oro, argento e bronzo attaccati su una base, altezze ben diverse, dietro solo sagome chiare (niente negozi: si confondevano con i gradini). Finito l'ingresso delle pedine il podio passa a `frameloop="demand"`: la schermata finale resta aperta a lungo e non deve scaldare il PC.
- **Effetti animati** (tappa f4, `src/ui/Effetti.tsx`): `Contanti` fa scorrere il numero e mostra per un attimo la variazione con una moneta (colonna laterale della lavagna, intestazione del telefono); `Coriandoli` dopo una risposta giusta (riepilogo della lavagna, verdetto sul telefono); `Timbro` "Venduto" nella riga del riepilogo di un'asta vinta; saltello di pedine e caselle comprate in CSS. Sono solo decorazione: non spostano nessun tempo di gioco (durate in `TEMPI_UI`: `contatore`, `variazione`, `coriandoli`), non portano informazioni che non siano anche scritte, e si spengono con `useEffetti()` = niente grafica semplificata **e** niente "riduci animazioni".
- **Suoni e feste** (dicembre 2026): `src/lib/suoni.ts` costruisce i suoni con la Web Audio API (nessun file audio): dadi, passo, entrata, uscita, acquisto, rilancio, asta, giusta, sbagliata, fine. Si sentono **solo sulla lavagna** (scelta del docente) e si spengono dal menu del docente (gruppo Schermo, `citta-in-affari/suoni`); il browser li sblocca al primo tocco. `EffettiLavagna` (`src/ui/EffettiPartita.tsx`) confronta lo stato prima e dopo ogni mossa e decide suono e `Festa` (festoni, coriandoli, scintille: asta vinta e fine partita); va messo come primo figlio della schermata, anche nel ramo della schermata finale, così resta montato. `Contanti` fa cadere monete dorate quando i soldi entrano e ne fa volare via tre quando escono. Caselle vive (`tabellone-vivo`, solo con gli effetti accesi): la casella attiva respira, imprevisti, Via e fornitore si muovono ogni tanto, le attività comprate ondeggiano con un riflesso; `--ordine` sfasa i movimenti.
- **Città 3D** (tappa f7, `src/ui/Citta.tsx` → `src/three/Citta3D.tsx`): nel pannello "Tira i dadi" della modalità Squadre, sopra il pulsante. Due file da 8 lotti, uno per attività nell'ordine del tabellone: lotto libero = prato con il disegno spento; comprata = negozio con il disegno in vetrina, tenda a righe del colore del proprietario e il suo personaggio sul tetto. Chi è stato comprato dall'ultima volta spunta con un rimbalzo (meno di un secondo, poi `frameloop="demand"`). Non aggiunge informazioni (il proprietario si legge sulle caselle) e senza 3D non compare: il pannello torna quello di prima. Con la città il pulsante dei dadi è alto 108 px invece di 124.
- **Pedine 3D sul tabellone** (dicembre 2026, `src/ui/PedineTabellone.tsx` → `src/three/Pedine3D.tsx`): tela trasparente sopra il tabellone 2D (`pointer-events: none`: non prende mai i tocchi; posizione scritta a mano, perché `.tabellone` non deve diventare `position: relative`: il conto del Via e gli altri riquadri si misurano dal palco), camera ortografica con 1 unità = 1 px del palco; le caselle si misurano dal DOM. Ogni personaggio è un gettone sulla base rotonda del suo colore e salta di casella in casella (`frameloop="demand"`); chi è di turno ha un anello giallo; più di tre sulla stessa casella = pedine più piccole. Quando la scena ha disegnato, le pedine 2D diventano trasparenti (`.con-pedine-3d`, restano per i lettori di schermo); senza 3D o se si rompe tornano visibili.
- **Personaggi** (tappa f5): tre espressioni (`Umore`: sereno, felice, triste) disegnate in SVG, senza immagini. `useUmori` (in `Effetti.tsx`) le decide dal **patrimonio**: sale = felice, scende = triste per `TEMPI_UI.umore`, poi sereno; con gli effetti spenti sono sempre sereni. Fissi: felice chi è in testa all'asta, chi è appena entrato in sala d'attesa e il primo sul podio (anche in 3D: `Faccia` in `Podio3D.tsx`, stesse misure di `misureFaccia`). Nessuno è mai triste sul podio. Tutti i personaggi si vedono in `bozzetti/personaggi.html`.
- **Illustrazioni:** `Illustrazione` non mostra niente se l'id non è in `ILLUSTRAZIONI` (un test controlla che il file esista e che ogni evento e ogni investimento abbia il suo). Sono decorative (`alt=""`): il nome è sempre scritto accanto.
- **Carte illustrate** (tappa f6): oltre alle 16 attività hanno un disegno le caselle speciali (id = tipo di casella: `imprevisto`, `fornitore`, `via`), gli eventi di mercato (id dell'evento), gli investimenti (`inv-` + id), `banca` e `asta`. Si vedono su caselle, intestazione del pannello, evento nella colonna laterale, carte della Gestione, dialogo Banca e, sul telefono, sopra il titolo di domanda, asta e gestione. Chi aggiunge un evento o un investimento deve aggiungere anche il disegno (stesso stile: chiedere a Gemini un foglio e ritagliarlo con lo script), altrimenti il test fallisce.

## Decisioni prese

- Dadi: 2 in Squadre, 1 in Individuale (`rules.diceCount`). Con 1 dado in Squadre si fanno 2 o 3 giri in 45 minuti.
- Giri massimi di default: 3 in Squadre, 6 in Individuale (dalla tappa b4; prima 4 e 7), per restare sotto i 45 minuti con asta e quiz a raffica.
- Timer di default: 43 minuti in Squadre (dalla tappa b5: la gestione allunga i round e la partita chiude a fine round), 45 in Individuale.
- Prezzi e investimenti: la qualità è un solo numero per attività; un investimento è un costo e non aumenta il valore dell'attività nel patrimonio; le sue domande non danno punti. In Individuale la gestione non ferma il round.
- Asta: base 50% del listino, rilanci sempre da 200 € (un solo pulsante per squadra sulla lavagna), nessun vantaggio per chi è arrivato sulla casella. Le risposte del quiz a raffica cambiano il prezzo ma non danno punti.
- Il tempo massimo del turno (`rules.turnSeconds`) vale solo prima del lancio; decisioni e conto del Via hanno le loro regole.
- Punteggio = patrimonio netto ÷ capitale iniziale × 100 + 10 punti per risposta corretta. La velocità non dà punti.
- Con l'asta spenta, per comprare servono i contanti per il prezzo pieno (il prestito si chiede prima, dal pulsante Banca). All'asta si può offrire fino a contanti + prestito possibile: la banca presta la differenza. I prestiti obbligatori possono superare il tetto dei 5.000 €.
- Le altre scelte sulle regole ambigue sono in `docs/REGOLE.md`, sezione finale.

## Revisione delle regole (dicembre 2026)

Dopo la tappa b il docente ha chiesto asta, quiz a raffica, investimenti, prezzi, tasse progressive e un nuovo tabellone. Il piano (tappe b2-b5), le interpretazioni scelte e il rischio sulla durata sono in `docs/ROADMAP.md`, prima sezione. Le sotto-tappe b2-b5 sono tutte fatte: `docs/REGOLE.md` e il codice descrivono le regole nuove. Ogni novità ha un interruttore in `rules.features`.

## Fuori dall'MVP

Livelli 2-4, trattative tra giocatori gestite dal software, più admin, editor grafico dei contenuti, commenti generati da AI, app native. Vedi `docs/ROADMAP.md`.

## Stato delle tappe

- [x] a) motore di gioco puro con test
- [x] b) modalità Squadre su schermo singolo
- [x] b2) nuovo modello economico (clienti, prezzo, costi variabili), conto del Via completo, tasse progressive, punto di pareggio
- [x] b3) nuovo tabellone (imprevisti negli angoli, 16 attività, niente banche e domande bonus), imprevisto e fornitore a quiz, banca sempre disponibile, tempo massimo del turno
- [x] b4) asta per comprare e quiz a raffica sul prezzo
- [x] b5) investimenti e prezzi scelti dal proprietario
- [x] c) database, login admin, creazione partita, sala d'attesa
- [x] d) modalità Individuale multi-dispositivo
- [x] e) risultati, commento finale, classifiche
- [x] f) grafica: dadi e podio in 3D, grafica semplificata, illustrazioni delle 16 attività create con Gemini
- [x] f2) nuova grafica, prima parte: stile "città arcade" essenziale sulla lavagna (colori, caselle, colonna laterale, asta); Via nell'angolo, 5 imprevisti, un solo rilancio all'asta
- [x] f3) nuova grafica su telefono e area docente (sfondo cielo, disegni nei lotti dell'asta), domande della lavagna con etichette premio/penale, saltello delle pedine
- [x] f4) effetti animati: contanti che scorrono con la variazione, coriandoli sulla risposta giusta, timbro "Venduto", saltello di pedine e caselle
- [x] f6) carte illustrate: 22 disegni nuovi (caselle speciali, banca, asta, 11 eventi, 6 investimenti) su lavagna e telefono
- [x] f5) personaggi: le pedine hanno una faccia con tre espressioni, legate al patrimonio
- [x] f7) città 3D nel pannello del lancio: i negozi spuntano quando vengono comprati
- [x] g) deploy completo: server e database su Railway al posto di Supabase, online con account docente e controllo senza avvisi
- [x] archivio domande del docente (dicembre 2026): pagina Domande, caricamento JSON, livello Normale/Difficile con domande miste
