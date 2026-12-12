// Formati italiani per importi e numeri. Uso un formato scritto a mano (e non Intl)
// perché in italiano Intl scrive "1000" senza punto sotto 10.000: noi vogliamo sempre "1.000 €".

const SPAZIO_FISSO = ' '; // impedisce di andare a capo tra numero e simbolo

/** 1000 -> "1.000", -2500 -> "-2.500" */
export function numero(n: number): string {
  const intero = Math.round(Math.abs(n)).toString();
  const conPunti = intero.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (n < 0 ? '-' : '') + conPunti;
}

/** 1000 -> "1.000 €" */
export function euro(n: number): string {
  return `${numero(n)}${SPAZIO_FISSO}€`;
}

/** Con il segno sempre visibile: 300 -> "+300 €", -300 -> "-300 €" */
export function euroConSegno(n: number): string {
  return (n > 0 ? '+' : '') + euro(n);
}
