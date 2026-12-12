# Database

Database Postgres su Supabase, progetto in **regione europea**. Lo schema è scritto nelle migrazioni SQL della cartella `supabase/migrations/` (una per tappa): questo documento le riassume.

> **Stato:** tutte le tabelle (tappe c, d, e) sono fatte e provate su un Supabase locale.

## Chi accede

| Ruolo | Come entra | Cosa può fare |
|---|---|---|
| Docente (admin) | Email e password (Supabase Auth). L'account si crea dal pannello di Supabase: dall'app **non ci si può registrare** | Tutto, ma solo sui propri dati |
| Giocatore | Nessun account: link, QR o codice della partita | Non legge e non scrive nessuna tabella: usa solo le funzioni elencate sotto |

## Tabelle

| Tabella | Contenuto | Chi la legge |
|---|---|---|
| `admins` | Una riga per ogni utente di Supabase Auth (creata da sola) | il docente, la propria |
| `classes` | Classi create dal docente | il docente |
| `students` | Nickname, nome, cognome, classe | **solo il docente** |
| `rule_presets` | Regole salvate con un nome ("Partita corta") | il docente |
| `games` | Codice partita, modalità, classe, regole usate, stato (`attesa`, `in_corso`, `finita`), date | il docente |
| `game_seats` | Le pedine di una partita: giocatore, coppia o squadra. `position` decide ordine, colore e forma | il docente |
| `game_members` | Le persone dietro ogni pedina; impronta del token di riconnessione | il docente |
| `game_public` | Quello che tutti possono vedere di una partita: **solo nickname e numeri**. Ha un numero di versione che cresce a ogni pubblicazione | il docente; i giocatori con la funzione `vista_pubblica` |
| `blocked_words` | Parole non ammesse nei nickname | nessuno (solo la funzione di controllo) |
| `game_state` | Partita individuale: stato completo (JSON del motore, con le risposte giuste), salvato a ogni mossa; `host_id` dice quale scheda del browser la sta conducendo | **solo il docente** |
| `game_actions` | Partita individuale: le mosse lasciate dai giocatori, in ordine di arrivo | il docente; si scrivono solo con la funzione `invia_azione` |
| `seat_results` | Una riga per pedina di una partita finita: posizione, punteggio, patrimonio, risposte corrette, commento finale, e in `details` i numeri di contorno (contanti, prestiti, tasse, interessi, attività, patrimonio giro per giro, risposte per argomento). Nessun nome | il docente; il giocatore solo la propria riga, con `mio_risultato` |
| `answers` | Una riga per ogni domanda ricevuta: round, tipo di domanda, argomento, corretta o no, tempo di risposta | il docente |

## Relazioni

```
auth.users ── admins ──< classes ──< students
                 │           │           │
                 │           └──< games ─┼──< game_seats ──< game_members >── students
                 └──< rule_presets  │
                                    ├── game_public (1 a 1)
                                    ├── game_state (1 a 1, solo Individuale)
                                    ├──< game_actions
                                    ├──< seat_results  (una per pedina, a partita finita)
                                    └──< answers       (una per domanda)
```

- Una **pedina** (`game_seats`) può avere una persona (giocatore singolo), due (coppia) o più (squadra). Così i risultati arriveranno sempre ai singoli studenti.
- La cancellazione di una classe elimina **a cascata** studenti, partite, pedine, partecipazioni e risultati.
- La cancellazione di uno studente elimina le sue partecipazioni. Se dietro una pedina di una partita finita non resta nessuno, spariscono anche i risultati e le risposte di quella pedina; lo stato salvato e la vista pubblica di quelle partite (che contenevano il nickname) vengono tolti.
- Uno studente può essere messo solo in partite della propria classe (lo controlla il database).

## Regole di sicurezza (RLS)

Tutte le tabelle hanno la Row Level Security attiva.

1. **Il docente** vede e modifica solo le righe che gli appartengono (le sue classi, i loro studenti, le sue partite). Un secondo docente non vede niente del primo.
2. **Il giocatore non ha nessun permesso sulle tabelle.** Usa queste funzioni, che controllano tutto dentro il database:
   - `trova_partita(codice)`: dice se il codice esiste e restituisce l'identificativo casuale della partita;
   - `stato_pubblico(partita)`: la vista pubblica (pedine, nickname, numeri). Serve l'identificativo casuale: senza codice non si può curiosare fra le partite degli altri;
   - `elenco_nickname(codice)`: per "scegli il tuo nome", **solo i nickname** della classe non ancora entrati, e solo finché la sala d'attesa è aperta;
   - `entra_in_partita(codice, nickname, nome, cognome, token, pedina)`: controlla il codice, valida il nickname (2-16 caratteri: lettere, numeri, spazio, punto, trattino) e rifiuta quelli offensivi, ritrova lo studente o lo crea (in questo caso servono nome e cognome), assegna la pedina. In Squadre si entra nella squadra scelta; in Individuale si riceve una pedina e, quando sono finite, si va in coppia;
   - `riprendi_partita(codice, token)`: chi era già entrato da quel telefono ritrova la sua pedina, anche a partita iniziata;
   - `esci_dalla_partita(codice, token)`: esce dalla sala d'attesa;
   - `vista_pubblica(partita, dopo)`: come `stato_pubblico`, con il numero di versione e da quanti millisecondi è stata pubblicata (serve ai conti alla rovescia). Se la versione è ancora `dopo`, risponde solo con il numero;
   - `invia_azione(codice, token, mossa)`: lascia una mossa per l'host, solo a partita in corso. La pedina la ricava il database dal token: quello che il giocatore scrive nella mossa su chi è, o sull'orario, viene buttato. Passano solo le mosse da giocatore (pronto, risposta, banca, prezzo, investimento, offerta, rinuncia): mai i comandi del docente. Al massimo 12 mosse in 3 secondi per pedina;
   - `mio_risultato(codice, token)`: a partita finita, posizione, punteggio, commento e risposte per argomento **della propria pedina**. Quello degli altri non si può chiedere.
3. Del token di riconnessione il database conserva solo l'**impronta** (SHA-256): chi leggesse la tabella non potrebbe usarlo. Il token vero resta nel browser del giocatore.
4. `game_public` in sala d'attesa è scritta **dal database** (a ogni ingresso, uscita, spostamento o cambio di nickname). Contiene identificativi casuali, nickname e nomi delle squadre: mai nome e cognome, mai il token.
5. **A partita individuale in corso** `game_public` la scrive lo schermo del docente (l'host), che ci mette lo stato di gioco *senza* quello che permetterebbe di barare: le risposte giuste e le spiegazioni delle domande ancora aperte, le offerte in busta chiusa prima dell'apertura, il generatore dei dadi e l'ordine dei mazzi (`src/game/public.ts`, con i suoi test). Lo stato vero sta in `game_state`, che i giocatori non possono leggere.
6. **I risultati li scrive solo il docente**, con la funzione `salva_risultati(partita, pedine, risposte)`: in un colpo solo riscrive risultati e risposte e segna la partita come finita. Si può richiamare (l'ultima chiamata vince) e scarta le pedine che non sono di quella partita. Gira con i permessi di chi la chiama: per un altro docente la partita "non esiste".
7. **Classifiche:** `classifica_classe(classe, modalità)` e `argomenti_classe(classe, partita)` sono solo per il docente e restituiscono **nickname e numeri**, mai nome e cognome.
8. La registrazione libera è spenta (`enable_signup = false` in locale; online va spenta dal pannello: vedi README).

Limiti noti, accettati per semplicità:

- chi conosce il codice della partita può scegliere il nickname di un compagno. Il docente lo vede in sala d'attesa e può toglierlo;
- il codice ha 6 caratteri (887 milioni di combinazioni): è una protezione sufficiente per dati che contengono solo nickname;
- l'elenco delle domande (con le soluzioni) fa parte del programma che arriva sul telefono, come in qualsiasi quiz che funziona nel browser: uno studente molto esperto potrebbe cercarle nel codice. I *dati* della partita invece non contengono mai la risposta di una domanda aperta, e l'ordine delle risposte cambia ogni volta.

## Aggiornamenti in tempo reale

- I telefoni e la lavagna rileggono `vista_pubblica` ogni 3 secondi; se non è cambiato niente la risposta è di pochi byte.
- In più c'è un "campanello" (canale Realtime `partita:<id>`, evento `rileggi`) che dice a tutti di rileggere subito. Il campanello non porta dati: il contenuto arriva sempre e solo dal database.
- Lo schermo del docente ascolta i cambiamenti di `game_public` (ne ha il permesso) e suona il campanello.

### Partita individuale: chi fa che cosa

```
telefono ── invia_azione ──> game_actions ──(avviso in tempo reale + controllo ogni secondo)──> schermo del docente
                                                                                                    │ applica la mossa con il motore
telefono <── vista_pubblica <── game_public <── pubblica la vista senza risposte ───────────────────┤
                                                game_state  <── salva lo stato completo ────────────┘
```

- **Comanda lo schermo del docente** (host): è l'unico che applica le regole. Un telefono non può cambiare niente da solo: può solo lasciare una mossa, che l'host accetta o scarta.
- L'host va avanti da solo quando serve (dadi quando tutti sono pronti, tempo scaduto, round successivo): la logica è in `src/game/regia.ts`.
- **Se la pagina del docente si ricarica** la partita riprende dall'ultimo salvataggio, in pausa. Se viene aperta in una seconda scheda, la conduce l'ultima aperta e la prima si ferma da sola.
- A partita finita lo stato diventa `finita`, le mosse vengono cancellate e sui telefoni resta la classifica.

## Privacy

- Dati raccolti: solo **nickname, nome e cognome**. Niente email, data di nascita, indirizzo IP salvato o identificativi del dispositivo, a parte l'impronta del token casuale.
- **Esportare:** dalla pagina della classe, "Esporta l'elenco (CSV)"; dalla pagina dei risultati di una partita, "Esporta i risultati (CSV)". Sono gli unici due posti, con la pagina della classe, in cui compaiono nome e cognome.
- **Risultati e commenti** non contengono nomi: sono legati alla pedina, e chi c'era dietro lo dice solo `game_members`.
- **Cancellare definitivamente:** dalla pagina della classe, "Elimina" su uno studente oppure "Elimina la classe"; dall'area docente, "Elimina" su una partita. La cancellazione è vera (non un "nascondi") e si porta via tutto quello che è collegato, risultati compresi.

## Database locale per lo sviluppo

Serve Docker Desktop acceso. Le porte sono spostate a 55321-55329 (vedi `supabase/config.toml`, scritto per lo strumento Supabase dalla versione 3: `npx supabase` scarica da solo l'ultima).

| Comando | Cosa fa |
|---|---|
| `npx supabase start` | Accende il database locale e applica le migrazioni |
| `npx supabase db reset` | Lo svuota, riapplica le migrazioni e carica `supabase/seed.sql` |
| `npx supabase stop` | Lo spegne |
| `npm run finti -- CODICE 12` | Fa entrare 12 giocatori finti in una sala d'attesa (solo in locale) |
| `npm run finti -- CODICE 8 gioca` | Come sopra, e poi i finti giocano da soli la partita individuale |

`supabase/seed.sql` (ignorato da git, parti da `seed.example.sql`) crea due docenti di prova e una classe di fantasia. `src/net/database.test.ts` verifica le regole di sicurezza su questo database; se è spento i test si saltano.
