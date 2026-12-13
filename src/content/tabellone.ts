import type { Business, Tile } from '../game/types';

// Le 16 attività. Tutti i numeri sono qui: il motore non ne contiene nessuno.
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
  a('pasticceria', 'Pasticceria', ['ristorazione'], 5400, 325, 10, 4, 600, 270), // utile 1.350
  a('centro-unghie', 'Centro unghie', ['benessere'], 5600, 96, 30, 5, 1000, 280), // utile 1.400
  a('bar', 'Bar', ['ristorazione', 'bar'], 6000, 800, 5, 2, 900, 300), // utile 1.500
  a('telefonia', 'Negozio di telefonia', ['servizi'], 6000, 60, 50, 30, 200, 350), // utile 1.000
  a('cocktail-bar', 'Cocktail bar', ['ristorazione'], 6600, 250, 12, 4, 680, 330), // utile 1.320
  a('profumeria', 'Profumeria', ['servizi'], 6800, 100, 40, 20, 300, 340), // utile 1.700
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

const IMPREVISTO: Tile = { kind: 'imprevisto', name: 'Imprevisto' };
const FORNITORE: Tile = { kind: 'fornitore', name: 'Fornitore' };

// Le 24 caselle ad anello, nell'ordine in cui si percorrono. La casella 0 è il Via.
// Sullo schermo il Via sta nell'angolo in alto a sinistra e si gira in senso orario:
// gli altri 3 angoli sono Imprevisti, come le caselle a metà dei lati corti; i Fornitori a metà dei lati lunghi.
// Le attività sono in ordine di prezzo: le più care arrivano alla fine del giro.
export const TABELLONE: Tile[] = [
  { kind: 'via', name: 'Via / Agenzia delle Entrate' }, // angolo in alto a sinistra
  attivita('edicola'),
  attivita('lavanderia'),
  attivita('food-truck'),
  FORNITORE, // a metà del lato in alto
  attivita('panetteria'),
  attivita('gelateria'),
  attivita('barbiere'),
  IMPREVISTO, // angolo in alto a destra
  attivita('pasticceria'),
  IMPREVISTO, // a metà del lato destro
  attivita('centro-unghie'),
  IMPREVISTO, // angolo in basso a destra
  attivita('bar'),
  attivita('telefonia'),
  attivita('cocktail-bar'),
  FORNITORE, // a metà del lato in basso
  attivita('profumeria'),
  attivita('salone'),
  attivita('pizzeria'),
  IMPREVISTO, // angolo in basso a sinistra
  attivita('centro-estetico'),
  IMPREVISTO, // a metà del lato sinistro
  attivita('palestra'),
];
