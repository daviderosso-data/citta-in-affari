import type { Business, Tile } from '../game/types';

// Le 12 attività. Tutti i numeri sono qui: il motore non ne contiene nessuno.
// Utile per giro = incasso - costi fissi. Tempo di rientro = prezzo / utile (tra 3 e 6 giri).
export const ATTIVITA: Business[] = [
  { id: 'edicola', name: 'Edicola', tags: ['servizi'], price: 3000, revenue: 1500, fixedCosts: 900, receipt: 150 },
  { id: 'lavanderia', name: 'Lavanderia', tags: ['servizi'], price: 3600, revenue: 1800, fixedCosts: 900, receipt: 180 },
  { id: 'food-truck', name: 'Food truck', tags: ['ristorazione'], price: 4000, revenue: 2200, fixedCosts: 1200, receipt: 200 },
  { id: 'panetteria', name: 'Panetteria', tags: ['ristorazione'], price: 4500, revenue: 2400, fixedCosts: 1500, receipt: 220 },
  { id: 'gelateria', name: 'Gelateria', tags: ['ristorazione'], price: 4800, revenue: 2800, fixedCosts: 1600, receipt: 240 },
  { id: 'barbiere', name: 'Barbiere', tags: ['benessere'], price: 5000, revenue: 2500, fixedCosts: 1500, receipt: 250 },
  { id: 'bar', name: 'Bar', tags: ['ristorazione', 'bar'], price: 6000, revenue: 4000, fixedCosts: 2500, receipt: 300 },
  { id: 'telefonia', name: 'Negozio di telefonia', tags: ['servizi'], price: 6000, revenue: 3000, fixedCosts: 2000, receipt: 350 },
  { id: 'salone', name: 'Salone', tags: ['benessere'], price: 7200, revenue: 4200, fixedCosts: 2400, receipt: 360 },
  { id: 'pizzeria', name: 'Pizzeria', tags: ['ristorazione'], price: 7500, revenue: 5000, fixedCosts: 2500, receipt: 350 },
  { id: 'centro-estetico', name: 'Centro estetico', tags: ['benessere'], price: 8000, revenue: 4000, fixedCosts: 2000, receipt: 400 },
  { id: 'palestra', name: 'Palestra', tags: ['benessere'], price: 9000, revenue: 4500, fixedCosts: 3000, receipt: 500 },
];

function attivita(id: string): Tile {
  const b = ATTIVITA.find((x) => x.id === id);
  if (!b) throw new Error(`Attività sconosciuta: ${id}`);
  return { kind: 'attivita', name: b.name, businessId: id };
}

// Le 24 caselle ad anello, in ordine. La casella 0 è il Via.
export const TABELLONE: Tile[] = [
  { kind: 'via', name: 'Via / Agenzia delle Entrate' },
  attivita('edicola'),
  { kind: 'bonus', name: 'Domanda bonus' },
  attivita('lavanderia'),
  { kind: 'fornitore', name: 'Fornitore' },
  attivita('food-truck'),
  { kind: 'banca', name: 'Banca' },
  attivita('panetteria'),
  { kind: 'imprevisto', name: 'Imprevisto' },
  attivita('gelateria'),
  attivita('barbiere'),
  { kind: 'bonus', name: 'Domanda bonus' },
  { kind: 'sosta', name: 'Sosta libera' },
  attivita('bar'),
  { kind: 'imprevisto', name: 'Imprevisto' },
  attivita('telefonia'),
  { kind: 'fornitore', name: 'Fornitore' },
  attivita('salone'),
  { kind: 'banca', name: 'Banca' },
  attivita('pizzeria'),
  { kind: 'bonus', name: 'Domanda bonus' },
  attivita('centro-estetico'),
  { kind: 'imprevisto', name: 'Imprevisto' },
  attivita('palestra'),
];
