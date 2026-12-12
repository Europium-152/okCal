/** Lowercase without accents, so that "ragu" finds "ragù" and "cote" finds "Côte d'Ivoire". */
export const foldText = (text: string): string =>
  text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
