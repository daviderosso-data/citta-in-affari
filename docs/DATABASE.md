# Database

> **Stato:** questo è lo schema progettato. Le migrazioni SQL verranno scritte nella tappa c, nella cartella `supabase/migrations/`, e questo documento sarà aggiornato con lo schema reale.

Database Postgres su Supabase, progetto in **regione europea**.

## Chi accede

| Ruolo | Come entra | Cosa può fare |
|---|---|---|
| Admin | Email e password (Supabase Auth) | Tutto, sui propri dati |
| Giocatore | Nessun account: link, QR o codice partita | Leggere la vista pubblica della partita; scrivere solo tramite funzioni controllate |

## Tabelle

| Tabella | Contenuto | Lettura |
|---|---|---|
| `admins` | Utenti admin (pronta per averne più d'uno) | admin |
| `classes` | Classi create dall'admin | admin |
| `students` | Nickname, nome, cognome, classe | **solo admin** |
| `rule_presets` | Preset di regole riutilizzabili ("Prime base", "Seconde") | admin |
| `games` | Codice partita, modalità, classe, regole usate, stato, date, durata, nota del docente, riepilogo di classe | admin |
| `game_seats` | Le pedine di una partita: giocatore, coppia o squadra, con colore | admin |
| `game_members` | Le persone dietro ogni pedina; impronta del token di riconnessione | admin |
| `game_state` | Stato completo della partita (JSON del motore), salvato a ogni turno | **solo admin** |
| `game_public` | Vista pubblica dello stato: solo nickname e numeri | tutti |
| `game_actions` | Azioni inviate dai giocatori | admin; scrittura solo via funzione |
| `seat_results` | Per pedina: patrimonio giro per giro, attività comprate, prestiti, tasse, posizione, punteggio, commento finale | admin |
| `answers` | Per risposta: domanda, argomento, corretta o no, tempo di risposta | admin |

## Relazioni

```
admins ──< classes ──< students
   │           │           │
   │           └──< games ─┼──< game_seats ──< game_members >── students
   │                 │     │         │
   └──< rule_presets │     │         ├──< seat_results
                     │     │         └──< answers
                     ├── game_state (1 a 1)
                     ├── game_public (1 a 1)
                     └──< game_actions
```

- Una **pedina** (`game_seats`) può avere una persona (giocatore singolo), due (coppia) o più (squadra). Così i risultati arrivano sempre ai singoli studenti e i punteggi si sommano nel tempo alla stessa persona.
- La cancellazione di uno studente o di una classe elimina **a cascata** partecipazioni, risultati e risposte.

## Regole di sicurezza (RLS)

Tutte le tabelle hanno la Row Level Security attiva.

1. **I giocatori non leggono nessuna tabella**, tranne `game_public`.
2. `game_public` contiene solo dati che possono stare sulla LIM: nickname, contanti, attività, classifica. Mai nome e cognome. La risposta corretta di una domanda compare solo a domanda chiusa.
3. **I giocatori non scrivono su nessuna tabella.** Passano da funzioni del database:
   - `entra_in_partita(codice, nickname, nome, cognome, token)`: controlla il codice, filtra i nickname offensivi, crea o ritrova lo studente, restituisce l'identità della pedina;
   - `elenco_nickname(codice)`: per le partite legate a una classe, restituisce **solo i nickname** degli studenti che hanno già giocato;
   - `invia_azione(token, azione)`: verifica il token e inserisce l'azione a nome della pedina giusta.
4. Del token di riconnessione il database conserva solo l'**impronta** (hash): chi leggesse la tabella non potrebbe usarlo.
5. I risultati (`seat_results`, `answers`) li scrive solo l'admin: un giocatore non può modificare i punteggi.
6. Le classifiche proiettate passano da una funzione che restituisce solo nickname e punti.

## Funzioni per la privacy

- `esporta_studente(id)` / `esporta_classe(id)`: tutti i dati in formato JSON o CSV.
- `cancella_studente(id)` / `cancella_classe(id)`: cancellazione definitiva, a cascata.

## Dati raccolti

Solo **nickname, nome e cognome**. Nient'altro: niente email, data di nascita, indirizzo IP salvato, o identificativi del dispositivo oltre al token casuale di riconnessione.
