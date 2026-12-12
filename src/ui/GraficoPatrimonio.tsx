import { numero } from '../lib/formato';
import { Forma, identita } from './identita';

export interface Serie {
  nome: string;
  /** Indice del colore e della forma della pedina. */
  indice: number;
  /** Patrimonio alla partenza e a ogni giro completato. */
  perGiro: number[];
  /** Patrimonio a fine partita. */
  finale: number;
}

const L = 760;
const A = 330;
const M = { alto: 16, destra: 24, basso: 40, sinistra: 84 };

/** Grafico a linee del patrimonio giro per giro. Ogni linea ha colore E forma dei punti diversi. */
export function GraficoPatrimonio({ serie }: { serie: Serie[] }) {
  const giri = Math.max(1, ...serie.map((s) => s.perGiro.length - 1));
  // Colonne: Inizio, Giro 1 ... Giro n, Fine.
  const colonne = giri + 2;
  const valori = serie.flatMap((s) => [...s.perGiro, s.finale]);
  const massimo = Math.max(...valori, 1000);
  const minimo = Math.min(...valori, 0);
  const passoGriglia = massimo - minimo > 40000 ? 10000 : massimo - minimo > 16000 ? 5000 : 2000;
  const alto = Math.ceil(massimo / passoGriglia) * passoGriglia;
  const basso = Math.floor(minimo / passoGriglia) * passoGriglia;

  const x = (colonna: number) => M.sinistra + (colonna * (L - M.sinistra - M.destra)) / (colonne - 1);
  const y = (v: number) => M.alto + ((alto - v) * (A - M.alto - M.basso)) / (alto - basso);
  const etichetta = (c: number) => (c === 0 ? 'Inizio' : c === colonne - 1 ? 'Fine' : `Giro ${c}`);

  const linee: number[] = [];
  for (let v = basso; v <= alto; v += passoGriglia) linee.push(v);

  return (
    <figure className="grafico">
      <svg viewBox={`0 0 ${L} ${A}`} role="img" aria-label="Patrimonio netto giro per giro">
        {linee.map((v) => (
          <g key={v}>
            <line x1={M.sinistra} x2={L - M.destra} y1={y(v)} y2={y(v)} className="grafico-griglia" />
            <text x={M.sinistra - 10} y={y(v) + 5} textAnchor="end" className="grafico-asse">
              {numero(v)} €
            </text>
          </g>
        ))}
        {Array.from({ length: colonne }, (_, c) => (
          <text key={c} x={x(c)} y={A - 12} textAnchor="middle" className="grafico-asse">
            {etichetta(c)}
          </text>
        ))}
        {serie.map((s) => {
          const punti = [
            ...s.perGiro.map((v, i) => ({ px: x(i), py: y(v) })),
            { px: x(colonne - 1), py: y(s.finale) },
          ];
          const { colore } = identita(s.indice);
          return (
            <g key={s.nome}>
              <polyline
                points={punti.map((p) => `${p.px},${p.py}`).join(' ')}
                fill="none"
                stroke={colore}
                strokeWidth="3.5"
                strokeLinejoin="round"
              />
              {punti.map((p, i) => (
                <g key={i} transform={`translate(${p.px - 9}, ${p.py - 9})`}>
                  <Forma indice={s.indice} size={18} />
                </g>
              ))}
            </g>
          );
        })}
      </svg>
      <figcaption className="grafico-legenda">
        {serie.map((s) => (
          <span key={s.nome}>
            <Forma indice={s.indice} size={22} />
            {s.nome}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}
