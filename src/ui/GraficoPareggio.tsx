// Grafico del punto di pareggio: incasso e costi totali al variare dei clienti.
// Le due linee si incontrano nel punto di pareggio: a sinistra si lavora in perdita,
// a destra c'è utile. Toccando il grafico si legge il conto per quel numero di clienti.

import { useState } from 'react';
import type { PointerEvent } from 'react';
import { euro, numero } from '../lib/formato';

export interface DatiPareggio {
  /** Clienti del giro in corso. */
  customers: number;
  /** Prezzo medio pagato da un cliente. */
  servicePrice: number;
  /** Costo variabile per cliente. */
  unitCost: number;
  fixedCosts: number;
}

// Colori delle due linee, verificati per chi non distingue bene i colori. Ogni linea ha
// comunque il nome scritto accanto: il colore non è mai l'unico modo per riconoscerla.
const COLORE_INCASSO = '#2456b8';
const COLORE_COSTI = '#c2570c';

/** Arrotonda verso l'alto a un numero "tondo", divisibile in 4 tacche pulite. */
function tondo(v: number): number {
  if (v <= 0) return 1;
  const potenza = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10]) if (m * potenza >= v) return m * potenza;
  return 10 * potenza;
}

/** Distanzia le etichette a fine linea perché non si sovrappongano. */
function distanzia(ys: number[], minimo: number, alto: number, basso: number): number[] {
  const ordine = ys.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y);
  for (let k = 1; k < ordine.length; k++) ordine[k].y = Math.max(ordine[k].y, ordine[k - 1].y + minimo);
  const sfora = ordine[ordine.length - 1].y - basso;
  if (sfora > 0) for (const o of ordine) o.y -= sfora;
  for (let k = ordine.length - 2; k >= 0; k--) ordine[k].y = Math.min(ordine[k].y, ordine[k + 1].y - minimo);
  const esito = [...ys];
  for (const o of ordine) esito[o.i] = Math.max(alto, o.y);
  return esito;
}

export function GraficoPareggio({
  dati,
  larghezza = 640,
  altezza = 360,
  lettura = true,
}: {
  dati: DatiPareggio;
  larghezza?: number;
  altezza?: number;
  /** Mostra sotto il grafico il conto per il numero di clienti toccato. */
  lettura?: boolean;
}) {
  const { customers, servicePrice, unitCost, fixedCosts } = dati;
  const margine = servicePrice - unitCost;
  const pareggio = margine > 0 ? fixedCosts / margine : null;
  const [toccati, setToccati] = useState<number | null>(null);

  const M = { alto: 30, destra: 118, basso: 46, sinistra: 76 };
  const xMax = tondo(Math.max(customers, pareggio ?? 0, 1) * 1.25);
  const incasso = (c: number) => c * servicePrice;
  const costi = (c: number) => fixedCosts + c * unitCost;
  const yMax = tondo(Math.max(incasso(xMax), costi(xMax)));

  const x0 = M.sinistra;
  const x1 = larghezza - M.destra;
  const y0 = altezza - M.basso;
  const y1 = M.alto;
  const x = (c: number) => x0 + (c / xMax) * (x1 - x0);
  const y = (v: number) => y0 - (v / yMax) * (y0 - y1);

  const tacche = [0, 1, 2, 3, 4];
  const [yIncasso, yCosti, yFissi] = distanzia([y(incasso(xMax)), y(costi(xMax)), y(fixedCosts)], 20, y1 + 6, y0 - 2);

  const osservati = toccati ?? customers;
  const passo = Math.max(1, xMax / 50);
  const tocca = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    // Il grafico è scalato: riporto il punto toccato alle unità del disegno.
    const px = ((e.clientX - r.left) / r.width) * larghezza;
    const c = ((px - x0) / (x1 - x0)) * xMax;
    setToccati(Math.max(0, Math.min(xMax, Math.round(c / passo) * passo)));
  };

  const utile = incasso(osservati) - costi(osservati);
  const xPareggio = pareggio === null ? null : x(pareggio);
  const etichettaOggiASinistra = x(customers) > x1 - 90;
  // L'etichetta del pareggio sta sotto il punto; se finirebbe sopra la linea dei costi fissi, scende sotto.
  let yEtichettaPareggio = pareggio === null ? 0 : y(incasso(pareggio)) + 24;
  if (Math.abs(yEtichettaPareggio - 5 - y(fixedCosts)) < 13) yEtichettaPareggio = y(fixedCosts) + 21;
  yEtichettaPareggio = Math.min(y0 - 6, yEtichettaPareggio);

  return (
    <figure className="pareggio">
      <svg
        viewBox={`0 0 ${larghezza} ${altezza}`}
        role="img"
        aria-label={
          pareggio === null
            ? 'Grafico del punto di pareggio: con questi prezzi ogni cliente è in perdita'
            : `Grafico del punto di pareggio: servono ${numero(Math.ceil(pareggio))} clienti per coprire i costi`
        }
        onPointerDown={lettura ? tocca : undefined}
        onPointerMove={lettura ? (e) => e.buttons > 0 && tocca(e) : undefined}
        style={lettura ? { touchAction: 'none', cursor: 'crosshair' } : undefined}
      >
        {/* Griglia e asse verticale (euro) */}
        {tacche.map((t) => {
          const v = (yMax * t) / 4;
          return (
            <g key={t}>
              <line x1={x0} x2={x1} y1={y(v)} y2={y(v)} className="pareggio-griglia" />
              <text x={x0 - 10} y={y(v) + 5} textAnchor="end" className="pareggio-asse">
                {numero(v)} €
              </text>
            </g>
          );
        })}
        {/* Asse orizzontale (clienti) */}
        {tacche.map((t) => {
          const c = (xMax * t) / 4;
          return (
            <text key={t} x={x(c)} y={y0 + 22} textAnchor="middle" className="pareggio-asse">
              {numero(c)}
            </text>
          );
        })}
        <text x={(x0 + x1) / 2} y={altezza - 4} textAnchor="middle" className="pareggio-asse">
          clienti per giro
        </text>

        {/* Zone: perdita a sinistra del pareggio, utile a destra */}
        {pareggio !== null && xPareggio !== null && (
          <>
            <polygon
              points={`${x(0)},${y(0)} ${x(0)},${y(fixedCosts)} ${xPareggio},${y(incasso(pareggio))}`}
              fill={COLORE_COSTI}
              opacity="0.1"
            />
            <polygon
              points={`${xPareggio},${y(incasso(pareggio))} ${x1},${y(incasso(xMax))} ${x1},${y(costi(xMax))}`}
              fill={COLORE_INCASSO}
              opacity="0.1"
            />
          </>
        )}

        {/* Costi fissi: linea di riferimento */}
        <line x1={x0} x2={x1} y1={y(fixedCosts)} y2={y(fixedCosts)} className="pareggio-riferimento" />

        {/* Le due linee */}
        <line x1={x(0)} y1={y(costi(0))} x2={x1} y2={y(costi(xMax))} stroke={COLORE_COSTI} strokeWidth="3" strokeLinecap="round" />
        <line x1={x(0)} y1={y(0)} x2={x1} y2={y(incasso(xMax))} stroke={COLORE_INCASSO} strokeWidth="3" strokeLinecap="round" />

        {/* Nomi a fine linea */}
        <text x={x1 + 8} y={yIncasso + 5} className="pareggio-nome">
          Incasso
        </text>
        <text x={x1 + 8} y={yCosti + 5} className="pareggio-nome">
          Costi totali
        </text>
        <text x={x1 + 8} y={yFissi + 5} className="pareggio-nome pareggio-nome-tenue">
          Costi fissi
        </text>

        {/* Clienti di oggi */}
        <line x1={x(customers)} x2={x(customers)} y1={y1 - 4} y2={y0} className="pareggio-riferimento" />
        <text
          x={x(customers) + (etichettaOggiASinistra ? -6 : 6)}
          y={y1 - 10}
          textAnchor={etichettaOggiASinistra ? 'end' : 'start'}
          className="pareggio-nome pareggio-nome-tenue"
        >
          Oggi: {numero(customers)} clienti
        </text>

        {/* Punto di pareggio */}
        {pareggio !== null && xPareggio !== null && (
          <>
            <circle cx={xPareggio} cy={y(incasso(pareggio))} r="7" className="pareggio-punto" />
            <text x={xPareggio + 12} y={yEtichettaPareggio} className="pareggio-nome">
              Pareggio: {numero(Math.ceil(pareggio))} clienti
            </text>
          </>
        )}

        {/* Punto toccato */}
        {lettura && toccati !== null && (
          <g>
            <line x1={x(toccati)} x2={x(toccati)} y1={y1} y2={y0} className="pareggio-cursore" />
            <circle cx={x(toccati)} cy={y(incasso(toccati))} r="6" fill={COLORE_INCASSO} className="pareggio-anello" />
            <circle cx={x(toccati)} cy={y(costi(toccati))} r="6" fill={COLORE_COSTI} className="pareggio-anello" />
          </g>
        )}
      </svg>

      {lettura && (
        <figcaption className="pareggio-lettura" aria-live="polite">
          <span>
            Con <strong>{numero(osservati)} clienti</strong>
          </span>
          <span>
            <i className="pareggio-chiave" style={{ background: COLORE_INCASSO }} />
            incasso <strong>{euro(incasso(osservati))}</strong>
          </span>
          <span>
            <i className="pareggio-chiave" style={{ background: COLORE_COSTI }} />
            costi <strong>{euro(costi(osservati))}</strong>
          </span>
          <span>
            {utile < 0 ? 'perdita' : 'utile'} <strong>{euro(Math.abs(utile))}</strong>
          </span>
          {toccati === null ? (
            <span className="pareggio-aiuto">Tocca il grafico per provare altri numeri</span>
          ) : (
            <button type="button" className="pareggio-torna" onClick={() => setToccati(null)}>
              Torna a oggi
            </button>
          )}
        </figcaption>
      )}
    </figure>
  );
}
