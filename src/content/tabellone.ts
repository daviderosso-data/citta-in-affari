import type { Business, Tile } from '../game/types';

// Le 12 attività. Tutti i numeri sono qui: il motore non ne contiene nessuno.
//
// Per ogni giro:
//   incasso         = clienti × prezzo medio
//   costi variabili = clienti × costo per cliente
//   utile           = incasso - costi variabili - costi fissi
//   punto di pareggio (clienti) = costi fissi ÷ (prezzo medio - costo per cliente)
//
// I numeri sono scelti perché i conti si facciano a mente: il tempo di rientro
// (prezzo ÷ utile) è sempre un numero intero di giri, tra 3 e 6, e il punto di
// pareggio è sempre un numero intero di clienti.
function a(
  id: string,
  name: string,
  tags: string[],
  price: number,
  customers: number,
  servicePrice: number,
  variableCost: number,
  fixedCosts: number,
  receipt: number,
): Business {
  return { id, name, tags, price, customers, servicePrice, variableCost, fixedCosts, receipt };
}

export const ATTIVITA: Business[] = [
  //                                                        prezzo  clienti  prezzo  costo    costi  scontrino
  //                                                    d'acquisto           medio  cliente   fissi
  a('edicola', 'Edicola', ['servizi'], 3000, 300, 5, 2, 300, 150), // utile 600
  a('lavanderia', 'Lavanderia', ['servizi'], 3600, 150, 12, 2, 600, 180), // utile 900
  a('food-truck', 'Food truck', ['ristorazione'], 4000, 275, 8, 3, 375, 200), // utile 1.000
  a('panetteria', 'Panetteria', ['ristorazione'], 4500, 400, 6, 3, 300, 220), // utile 900
  a('gelateria', 'Gelateria', ['ristorazione'], 4800, 350, 8, 3, 550, 240), // utile 1.200
  a('barbiere', 'Barbiere', ['benessere'], 5000, 100, 25, 5, 1000, 250), // utile 1.000
  a('bar', 'Bar', ['ristorazione', 'bar'], 6000, 800, 5, 2, 900, 300), // utile 1.500
  a('telefonia', 'Negozio di telefonia', ['servizi'], 6000, 60, 50, 30, 200, 350), // utile 1.000
  a('salone', 'Salone', ['benessere'], 7200, 105, 40, 10, 1350, 360), // utile 1.800
  a('pizzeria', 'Pizzeria', ['ristorazione'], 7500, 200, 25, 5, 1500, 350), // utile 2.500
  a('centro-estetico', 'Centro estetico', ['benessere'], 8000, 80, 50, 10, 1200, 400), // utile 2.000
  a('palestra', 'Palestra', ['benessere'], 9000, 150, 30, 5, 2250, 500), // utile 1.500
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
