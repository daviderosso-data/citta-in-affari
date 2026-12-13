// Tutto ciò che ha un'illustrazione: per ogni id qui dentro deve esistere il file
// public/illustrazioni/<id>.webp (lo controlla un test). Chi non ha illustrazione si vede come
// prima, senza disegno: l'elenco può restare incompleto, o anche vuoto.
//
// Gli id: attività = id dell'attività; caselle speciali = il tipo di casella ("imprevisto",
// "fornitore", "via"); eventi di mercato = id dell'evento ("ev-…"); investimenti = "inv-" + id;
// in più "banca" e "asta".
//
// Le illustrazioni sono state create con Gemini e ritagliate con scripts/ritaglia-icone.py.

export const ILLUSTRAZIONI: ReadonlySet<string> = new Set<string>([
  'edicola',
  'lavanderia',
  'food-truck',
  'panetteria',
  'gelateria',
  'barbiere',
  'pasticceria',
  'centro-unghie',
  'bar',
  'telefonia',
  'cocktail-bar',
  'profumeria',
  'salone',
  'pizzeria',
  'centro-estetico',
  'palestra',
  // Caselle speciali, banca e asta (tappa f6)
  'imprevisto',
  'fornitore',
  'via',
  'banca',
  'asta',
  // Eventi di mercato
  'ev-inflazione',
  'ev-turisti',
  'ev-nuova-catena',
  'ev-festa-patronale',
  'ev-caro-energia',
  'ev-tassi-in-salita',
  'ev-sgravio-fiscale',
  'ev-sciopero-trasporti',
  'ev-moda-benessere',
  'ev-materie-prime',
  'ev-mese-tranquillo',
  // Investimenti
  'inv-esperto',
  'inv-social',
  'inv-locale',
  'inv-insegna',
  'inv-volantini',
  'inv-macchinari',
]);
