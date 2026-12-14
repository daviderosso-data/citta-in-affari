# Revisione di grafica e utilizzo (14 dicembre 2026)

Giro completo del sito alla ricerca di problemi di grafica (UI) e di utilizzo (UX), con il piano per sistemarli.

## Come è stata fatta

- **Sito online:** pagina iniziale, codice sbagliato, indirizzo inesistente, peso delle pagine, `npm run verifica` (9 su 9).
- **Copia locale, stesso codice e dati finti:** area docente, una partita individuale con 3 giocatori finti più uno guidato a mano (telefono e PC), una partita a squadre sulla lavagna fino alla classifica finale.
- **Misure:** dimensione dei testi e dei pulsanti sul palco da 1600 px, contrasto dei colori principali.

Online non sono state create partite (sarebbe una modifica al database vero) e non è stata aperta l'area docente (contiene i dati reali della classe).

**Non controllato:** Gestione e conto del Via sul telefono, una domanda sul telefono dentro una partita vera, LIM e telefoni reali, Safari su iPhone.

## Che cosa funziona bene

- Una decisione per schermata sul telefono, con contanti e patrimonio sempre in alto.
- Domanda sulla lavagna: premio, penale e difficoltà in tre etichette, testo grande, quattro risposte grandi.
- Conferma prima di chiudere una partita, con il pulsante rosso.
- Sala d'attesa: codice enorme e QR, numero di entrati.
- Nessun pulsante della lavagna sotto i 64 px; contrasto dei testi normali sopra 5:1.

## Problemi trovati

Priorità 1 = disturba la partita in classe. 2 = gerarchia e coerenza. 3 = rifinitura.

### Priorità 1

| # | Dove | Problema | Proposta |
|---|---|---|---|
| 1 | Lavagna | Testi troppo piccoli per il fondo dell'aula: 14 px (punti e contanti nella classifica laterale), 15-16 px (etichette, nomi delle caselle), formule del conto del Via, intestazioni della tabella finale. Sul palco da 1600 px serve almeno 22 px per ciò che va letto. | Alzare le misure; togliere o unire le etichette che non servono. |
| 2 | Lavagna individuale, asta | Nelle carte dei lotti il numero è tagliato: "Offerta più alta: 1.8…". | Etichetta corta sopra e cifra intera sotto. |
| 3 | Telefono, asta in busta | L'offerta si cambia solo con + e − da 200 €, con 30 secondi in tutto per scegliere il lotto e la cifra. Nessun numero dell'attività per decidere. Con 4 lotti "Non partecipo" finisce sotto lo schermo. | Pulsanti rapidi (Base, +500, +1.000, Listino); clienti e prezzo sotto il nome; azioni fisse in basso. |
| 4 | Telefono, dopo l'asta | Chi perde lo scopre solo a fine round, circa 30 secondi dopo. A parità di offerta non è scritto chi vince. | Esito subito ("Ha vinto Ambra53 con 1.800 €") e regola della parità scritta. |
| 5 | Telefono e PC, attese | Schermate quasi vuote per 30 secondi ("Gli altri stanno decidendo", quiz a raffica di un altro). Su PC due terzi dello schermo restano vuoti. | Durante l'attesa: le proprie attività con i numeri, la classifica, la domanda a cui sta rispondendo chi ha vinto. |
| 6 | Lavagna, Gestione | La schermata più piena: 5 prezzi, tabella, 6 investimenti con sigle (★ ▲), e il tempo del lancio continua a scorrere. | Due schede (Prezzo, Investimenti), parole al posto delle sigle, tempo fermo o più lungo a finestra aperta. |
| 7 | Banca (lavagna e telefono) | Un solo comando − / + per due operazioni opposte, con "Nessuna operazione" al centro. Il costo del prestito è solo una percentuale. | Due pulsanti: "Chiedi 1.000 €" e "Restituisci 1.000 €", con "interessi: 100 € a ogni giro". |

### Priorità 2

| # | Dove | Problema | Proposta |
|---|---|---|---|
| 8 | Pagina iniziale | Il pulsante giallo pieno è "Area docente", mentre "Entra" dello studente è spento: l'occhio va al docente, ma quasi tutti quelli che arrivano sono studenti. Su PC la colonna è stretta e in alto. Dopo un codice sbagliato il campo si svuota. | Riquadro dello studente dominante, docente come pulsante secondario, "Grafica semplificata" solo nel menu del docente, codice sbagliato lasciato nel campo. |
| 9 | Menu del docente | 9 pulsanti uguali. "Termina ora" e "Abbandona la partita" hanno lo stesso aspetto degli altri. "Resta in pausa" non è chiaro. In Individuale restano visibili voci che non si possono usare. | Tre gruppi (Partita, Correzioni, Schermo), azioni che chiudono la partita separate e in rosso, voci inutili nascoste. |
| 10 | Elenchi e sala d'attesa | "Elimina" accanto a "Risultati" e "Modifica", "Annulla partita" accanto a "Schermo intero", tutti con lo stesso stile. | Stile "pericolo" discreto e distanziato. |
| 11 | Nuova partita | 8 regole sempre visibili e tutte uguali. "Livello delle domande" è piccolo in basso. "Regole salvate" è lontano dalle regole. | A sinistra le scelte di sempre (classe, modalità, squadre, livello); a destra "Regole consigliate" con "Personalizza". |
| 12 | Classifica finale | In Individuale mancano grafico, commenti e "Vai ai risultati"; metà schermo è vuota. "Torna alla partita" a partita finita non è chiaro. | Stessa schermata nelle due modalità. |
| 13 | Lavagna, asta | In alto c'è "Tocca a Squadra 1" anche se l'asta è di tutti. Sui pulsanti c'è solo la cifra. | "Asta fra tutte le squadre"; "Offri 3.000 €". |
| 14 | Classifica e risultati | Le partite hanno solo la data: due nello stesso giorno sono uguali. Gli argomenti hanno le barre in una pagina e solo testo nell'altra. "0 su 0". | Ora e codice; stesse barre; "—" quando non ci sono risposte. |
| 24 | Classifica finale, podio (3D e 2D) | Il podio non si riconosce. I gradini del 2° e del 3° sono blu scuro come i tetti e le porte dei negozi dietro, quindi sembrano un altro edificio. Tutti i gradini sono larghi uguale e poco più alti l'uno dell'altro, e i negozi arrivano alla stessa altezza dei gradini. (Segnalato dal docente.) | Negozi più lontani, più piccoli e più chiari, come uno sfondo sfumato, oppure niente negozi e solo cielo e piazza. Gradini oro, argento e bronzo su una base comune, con altezze ben diverse, il numero grande sulla faccia e un bordo chiaro che li stacca dal fondo. |

### Priorità 3

| # | Dove | Problema | Proposta |
|---|---|---|---|
| 15 | Tutto il sito | Manca l'icona del sito (`/favicon.ico` risponde 404). Il titolo della scheda è sempre "Città in Affari". | Icona; titolo per pagina. |
| 16 | Sala d'attesa | Indirizzo lungo da scrivere sul PC. Riquadri dei giocatori grandi con dentro un nickname piccolo. Non si capisce che il nickname si può toccare. | Dominio corto (scelta del docente); carte compatte con nickname grande e una matita. |
| 17 | "Chi sei?" | Con 25 studenti la lista è lunga; "Sono nuovo" è in fondo e uguale agli altri. Nessuna conferma. | "Sono nuovo" in alto e diverso, ordine alfabetico, conferma "Sei Ambra53?". |
| 18 | Pagina della classe | Gli studenti si aggiungono uno alla volta. | Incolla un elenco. |
| 19 | Conto del Via | "Tasse 23%" va a capo male nello scontrino. "Punto di pareggio" non sembra un pulsante. Molto vuoto con una sola attività. | Scontrino più largo, pulsante vero. |
| 20 | Pannello del lancio | La riga di aiuto tocca il bordo quando va su due righe. La città 3D all'inizio è una fila di icone grigie. | Testo più corto; città solo dal primo negozio comprato. |
| 21 | Pulsanti disattivati | Portano un messaggio ("Servono 2 giocatori", "Toccate un prezzo per provarlo") ma sono al 38% di opacità. | Messaggio come testo normale. |
| 22 | Telefono, fine partita | "4° su 4" enorme è la prima cosa che vede chi arriva ultimo. Manca "Torna all'inizio". | Prima punti e commento, posizione più piccola. |
| 23 | Accessibilità | Etichetta "Facile": bianco su verde a 3,6:1. Le finestre non bloccano i pulsanti che stanno dietro per chi usa la tastiera. | Verde più scuro; sfondo inerte a finestra aperta. |

## Piano

Cinque tappe, ognuna pubblicabile da sola. Nessuna richiede modifiche al database.

| Tappa | Contenuto | Problemi |
|---|---|---|
| **U1. Lavagna leggibile** | Misure dei testi, lotti dell'asta, intestazione e pulsanti dell'asta, conto del Via, pannello del lancio, pulsanti disattivati | 1, 2, 13, 19, 20, 21 |
| **U2. Schermo del giocatore** | Asta in busta, esito subito, attese utili, fine partita, "Chi sei?" | 3, 4, 5, 17, 22 |
| **U3. Gestione e Banca** | Due schede, parole al posto delle sigle, due pulsanti in banca | 6, 7 |
| **U4. Area docente e finale** | Pagina iniziale, menu del docente, azioni pericolose, Nuova partita, classifica finale e podio, risultati, sala d'attesa, elenco studenti | 8, 9, 10, 11, 12, 14, 16, 18, 24 |
| **U5. Rifiniture** | Icona, titoli, contrasto, finestre | 15, 23 |

Vincoli da rispettare in ogni tappa: `src/game/simulate.test.ts` verde (durata), nessun numero calcolato accanto a una domanda aperta, poche cose sulla lavagna.

## Scelte del docente

1. **Tempo nella Gestione (6):** fermarlo a finestra aperta allunga la partita. Alternativa: lasciarlo scorrere e alleggerire solo la schermata.
2. **Numeri dell'attività all'asta (3):** mostrare anche l'utile a giro aiuta a decidere, ma toglie agli studenti il calcolo.
3. **Dominio corto (16):** ha un costo annuale e va comprato dal docente.
4. **Elenco studenti incollato (18):** stessi dati di oggi (nickname, nome, cognome), solo inseriti più in fretta.

## Com'è andata (14 dicembre 2026)

Tutte e cinque le tappe sono fatte e online (commit `1c4cd6f` U1-U2, `0ddcb3e` U3, `af1d8ef` U4, `92b2001` U5). Nessuna migrazione del database.

Sulle scelte aperte si è presa la strada più prudente, che si può cambiare in seguito:

1. **Tempo nella Gestione:** continua a scorrere; la schermata è più leggera (schede Prezzo / Investimenti).
2. **Numeri all'asta:** si vedono i quattro numeri (clienti, prezzo, costi variabili, costi fissi), non l'utile: il calcolo resta agli studenti.
3. **Dominio corto:** non comprato; il codice e il QR restano il modo per entrare.
4. **Elenco studenti:** nella pagina della classe, "Aggiungi tanti studenti insieme" (righe `nickname; nome; cognome`, anche copiate da Excel). Stessi dati di prima.

Altre decisioni prese durante il lavoro:

- Il tempo dell'asta (30 secondi) non è cambiato: `simulate.test.ts` resta verde.
- Il menu del docente ha tre gruppi (Correzioni, Schermo, Chiudere la partita); la grafica semplificata si sceglie solo da lì (non più dalla pagina iniziale).
- In Individuale la schermata finale ha i commenti e porta ai risultati, come in Squadre. "Torna alla partita" si chiama ora "Annulla la fine e torna a giocare".
- Podio: gradini oro, argento e bronzo uniti, altezze diverse, città solo come sagome chiare sullo sfondo (2D e 3D).
- Pareggio nell'asta in busta: vince chi ha consegnato prima, ed è scritto sul telefono.
