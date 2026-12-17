import { describe, expect, it } from 'vitest';
import { regoleDefault, TEMPI_REGIA } from '../content';
import { attesi, bidLimit, checkInvariants, createGame, muovi, nuovaRegia, prossima, publicState, reduce, undecidedSeats } from './index';
import type { Regia } from './index';
import { C, newGame, patch, rollTo, tile } from './testkit';

const T = TEMPI_REGIA;

/** Fa fare all'host la sua prossima mossa, all'orario previsto. */
function avanti(r: Regia): Regia {
  const p = prossima(r, T)!;
  const at = r.gioco.clock.lastAt + Math.max(0, p.quando - r.gioco.clock.elapsedMs);
  return muovi(r, p.mossa, at, C);
}

const pronto = (r: Regia, id: string, at = r.gioco.clock.lastAt) => muovi(r, { type: 'PRONTO', seatId: id }, at, C, true);

describe('regia della partita individuale', () => {
  it('i dadi partono quando tutti sono pronti, non prima', () => {
    let r = nuovaRegia(newGame('individuale', 3), T);
    r = pronto(r, 'p1');
    r = pronto(r, 'p2');
    expect(r.pronti).toEqual(['p1', 'p2']);
    // Manca p3: la regia aspetta il tempo massimo del turno.
    expect(prossima(r, T)).toEqual({ mossa: { type: 'TIMEOUT' }, quando: r.gioco.turnDeadlineMs });
    r = pronto(r, 'p3');
    expect(prossima(r, T)!.mossa).toEqual({ type: 'ROLL' });
    r = avanti(r);
    expect(r.gioco.phase).toBe('movimento');
    expect(r.pronti).toEqual([]);
  });

  it('"pronto" due volte non conta doppio, e da una pedina sconosciuta non conta', () => {
    let r = nuovaRegia(newGame('individuale', 2), T);
    r = pronto(r, 'p1');
    const prima = r;
    expect(pronto(r, 'p1')).toBe(prima);
    expect(pronto(r, 'intruso')).toBe(prima);
  });

  it('a tempo scaduto i dadi partono da soli', () => {
    let r = nuovaRegia(newGame('individuale', 2), T);
    r = avanti(r);
    expect(r.gioco.phase).toBe('movimento');
    expect(r.gioco.clock.elapsedMs).toBe(regoleDefault('individuale').turnSeconds * 1000);
  });

  it('chi passa dal Via ha tempo per leggere il conto; quando ha letto si prosegue', () => {
    let g = newGame('individuale', 2);
    // p1 è sull'ultima casella: con qualsiasi dado passa dal Via.
    g = patch(g, (s) => {
      s.seats[0].position = C.board.length - 1;
    });
    let r = nuovaRegia(g, T);
    r = pronto(r, 'p1');
    r = pronto(r, 'p2');
    r = avanti(r);
    expect(r.gioco.turns.p1.passedVia).toBe(true);
    expect(prossima(r, T)).toEqual({ mossa: { type: 'ARRIVE' }, quando: r.inizioPasso + T.via });
    r = pronto(r, 'p1');
    const p = prossima(r, T)!;
    expect(p.mossa).toEqual({ type: 'ARRIVE' });
    expect(p.quando).toBeLessThan(r.inizioPasso + 5000);
  });

  it('una pedina che non si fa viva per due round non viene più aspettata; se torna, sì', () => {
    let r = nuovaRegia(newGame('individuale', 3), T);
    for (let round = 1; round <= 2; round++) {
      while (r.gioco.round === round) {
        if (['lancio', 'movimento', 'riepilogo'].includes(r.gioco.phase)) {
          r = pronto(r, 'p1');
          r = pronto(r, 'p2');
        }
        r = avanti(r);
      }
    }
    expect(r.assenze.p3).toBe(2);
    expect(attesi(r, T)).toEqual(['p1', 'p2']);
    // Round 3: bastano p1 e p2 per tirare.
    r = pronto(r, 'p1');
    r = pronto(r, 'p2');
    expect(prossima(r, T)!.mossa).toEqual({ type: 'ROLL' });
    // p3 torna: di nuovo aspettata.
    r = pronto(r, 'p3');
    expect(attesi(r, T)).toEqual(['p1', 'p2', 'p3']);
  });

  it('le pedine senza telefono non si aspettano fin dall\'inizio', () => {
    let r = nuovaRegia(newGame('individuale', 3), T, ['p3']);
    expect(attesi(r, T)).toEqual(['p1', 'p2']);
    r = pronto(r, 'p1');
    r = pronto(r, 'p2');
    expect(prossima(r, T)!.mossa).toEqual({ type: 'ROLL' });
  });

  it('se deve decidere solo chi è assente, non si aspetta tutta la scadenza', () => {
    let g = newGame('individuale', 2);
    g = rollTo(g, { p2: tile('imprevisto') }, 1000);
    g = reduce(g, { type: 'ARRIVE', at: 2000 }, C);
    expect(undecidedSeats(g)).toEqual(['p2']);
    const presente = nuovaRegia(g, T);
    expect(prossima(presente, T)).toEqual({ mossa: { type: 'TIMEOUT' }, quando: g.decisionDeadlineMs });
    const assente = nuovaRegia(g, T, ['p2']);
    expect(prossima(assente, T)!.quando).toBeLessThan(g.decisionDeadlineMs!);
  });

  it('una domanda d\'investimento scaduta viene chiusa dalla regia come non risposta', () => {
    let g = newGame('individuale', 2);
    g = patch(g, (s) => {
      s.seats[0].businesses.push('bar');
    });
    g = reduce(g, { type: 'INVEST', at: 1000, seatId: 'p1', businessId: 'bar', investmentId: C.investments[0].id }, C);
    expect(g.investing.p1.answer).toBeNull();
    let r = nuovaRegia(g, T);
    r = pronto(r, 'p1');
    r = pronto(r, 'p2');
    // Si gioca il round finché la domanda scade: la chiude la regia.
    let passi = 0;
    while (r.gioco.investing.p1?.answer === null && passi++ < 20) r = avanti(r);
    const esito = r.gioco.seats[0];
    expect(esito.investAsked).toBe(1);
    expect(esito.investCorrect).toBe(0);
    // Non è un segno di vita di p1.
    expect(r.visti.filter((id) => id === 'p1').length).toBeLessThanOrEqual(1);
  });

  it('il docente toglie un giocatore: prima del lancio esce subito, altrimenti al prossimo lancio', () => {
    const togli = (r: Regia, id: string, daGiocatore = false) => muovi(r, { type: 'TOGLI', seatId: id }, r.gioco.clock.lastAt, C, daGiocatore);
    // Prima del lancio: esce subito, e nessuno lo aspetta più.
    let r = togli(nuovaRegia(newGame('individuale', 3), T), 'p2');
    expect(r.gioco.seats.map((s) => s.id)).toEqual(['p1', 'p3']);
    expect(r.inUscita).toEqual([]);
    expect(attesi(r, T)).toEqual(['p1', 'p3']);
    // Da un telefono il comando non vale.
    const base = nuovaRegia(newGame('individuale', 3), T);
    expect(togli(base, 'p2', true)).toBe(base);

    // A dadi tirati: resta in gioco fino al prossimo lancio, ma non viene aspettato.
    r = nuovaRegia(rollTo(newGame('individuale', 3), {}, 100), T);
    expect(r.gioco.phase).toBe('movimento');
    r = togli(r, 'p3');
    expect(r.gioco.seats).toHaveLength(3);
    expect(r.inUscita).toEqual(['p3']);
    expect(attesi(r, T)).toEqual(['p1', 'p2']);
    for (let i = 0; i < 10 && r.gioco.phase !== 'lancio'; i++) r = avanti(r);
    expect(r.gioco.phase).toBe('lancio');
    expect(prossima(r, T)!.mossa).toEqual({ type: 'REMOVE_SEAT', seatId: 'p3' });
    r = avanti(r);
    expect(r.gioco.seats.map((s) => s.id)).toEqual(['p1', 'p2']);
    expect(r.inUscita).toEqual([]);
    expect(checkInvariants(r.gioco, C)).toEqual([]);
    // L'ultimo giocatore non si può togliere.
    const due = togli(nuovaRegia(newGame('individuale', 2), T), 'p1');
    expect(togli(due, 'p2')).toBe(due);
  });

  it('in pausa e a partita finita la regia non fa niente', () => {
    let r = nuovaRegia(newGame('individuale', 2), T);
    r = muovi(r, { type: 'PAUSE' }, 1000, C);
    expect(prossima(r, T)).toBeNull();
    expect(pronto(r, 'p1').pronti).toEqual([]);
    r = muovi(r, { type: 'END_NOW' }, 2000, C);
    expect(r.gioco.phase).toBe('finita');
    expect(prossima(r, T)).toBeNull();
  });

  it('una partita intera con giocatori presenti, lenti e assenti arriva in fondo entro il tempo', () => {
    for (const seed of [1, 2, 3]) {
      const seats = Array.from({ length: 7 }, (_, i) => ({ id: `p${i + 1}`, name: `P${i + 1}` }));
      const rules = regoleDefault('individuale');
      let rng = seed * 7919;
      const caso = () => ((rng = (rng * 1103515245 + 12345) >>> 0) % 1000) / 1000;
      // p6 è lento (non tocca mai "pronto"), p7 è assente (non fa mai niente).
      const presenti = ['p1', 'p2', 'p3', 'p4', 'p5'];
      let r = nuovaRegia(createGame(rules, seats, C, seed, 0), T);
      let passi = 0;
      const gioca = (mossa: Parameters<typeof muovi>[1], piu = 0) => {
        r = muovi(r, mossa, r.gioco.clock.lastAt + piu, C, true);
      };
      while (r.gioco.phase !== 'finita' && passi++ < 5000) {
        const g = r.gioco;
        for (const id of [...presenti, 'p6']) {
          const lento = id === 'p6';
          if (g.phase === 'lancio' || g.phase === 'movimento' || g.phase === 'riepilogo') {
            if (!lento) gioca({ type: 'PRONTO', seatId: id }, 300);
          } else if (g.phase === 'decisione' && r.gioco.phase === 'decisione') {
            const p = r.gioco.turns[id]?.pending;
            if (p && p.stage === 'domanda' && p.question) {
              const giusta = caso() < 0.6 ? p.question.correct : (p.question.correct + 1) % p.question.options.length;
              gioca({ type: 'ANSWER', seatId: id, choice: giusta }, 2000);
            } else if (p && p.stage === 'offerta') {
              gioca({ type: 'BUY_DECISION', seatId: id, buy: false }, 1000);
            }
          } else if (g.phase === 'asta' && r.gioco.phase === 'asta' && r.gioco.auction) {
            const seat = r.gioco.seats.find((x) => x.id === id)!;
            const lot = r.gioco.auction.lots.find((l) => l.base <= bidLimit(rules, seat));
            if (lot && caso() < 0.7) gioca({ type: 'BID', seatId: id, businessId: lot.businessId, amount: lot.base }, 1500);
            else gioca({ type: 'AUCTION_PASS', seatId: id }, 500);
          } else if (g.phase === 'raffica' && r.gioco.phase === 'raffica') {
            const quiz = r.gioco.auction?.lots.find((l) => l.quiz?.seatId === id && !l.quiz.done)?.quiz;
            if (quiz?.question) gioca({ type: 'RAPID_ANSWER', seatId: id, choice: quiz.question.correct }, 4000);
          }
        }
        expect(checkInvariants(r.gioco, C)).toEqual([]);
        // La vista pubblica si calcola sempre senza errori.
        publicState(r.gioco);
        if ((r.gioco.phase as string) !== 'finita') r = avanti(r);
      }
      expect(r.gioco.phase).toBe('finita');
      expect(r.gioco.clock.elapsedMs / 60_000).toBeLessThan(rules.maxMinutes + 4);
      expect(r.assenze.p7).toBeGreaterThanOrEqual(2);
      // Con un lento e un assente si giocano comunque molti round.
      expect(r.gioco.round).toBeGreaterThan(12);
    }
  });
});
