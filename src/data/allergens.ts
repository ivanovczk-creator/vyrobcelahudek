/**
 * Číselník 14 alergenů podle přílohy II nařízení EU č. 1169/2011 (standardní české označení).
 * Sdílí ho katalog, administrace i frontend e-shopu.
 */
export const ALLERGENS: Record<number, string> = {
  1: 'Obiloviny obsahující lepek',
  2: 'Korýši',
  3: 'Vejce',
  4: 'Ryby',
  5: 'Podzemnice olejná (arašídy)',
  6: 'Sójové boby',
  7: 'Mléko',
  8: 'Skořápkové plody',
  9: 'Celer',
  10: 'Hořčice',
  11: 'Sezamová semena',
  12: 'Oxid siřičitý a siřičitany',
  13: 'Vlčí bob (lupina)',
  14: 'Měkkýši',
};

/** Zkrácené názvy pro stručné zobrazení u produktu (např. „1 (lepek)“). */
export const ALLERGEN_SHORT: Record<number, string> = {
  1: 'lepek',
  2: 'korýši',
  3: 'vejce',
  4: 'ryby',
  5: 'arašídy',
  6: 'sója',
  7: 'mléko',
  8: 'skořápkové plody',
  9: 'celer',
  10: 'hořčice',
  11: 'sezam',
  12: 'siřičitany',
  13: 'vlčí bob',
  14: 'měkkýši',
};

/** Čísla všech alergenů (1–14). */
export const ALLERGEN_IDS: number[] = Object.keys(ALLERGENS).map(Number);

/** Z libovolného vstupu udělá seřazené pole unikátních čísel 1–14 (neplatné hodnoty zahodí). */
export function parseAllergens(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  const valid = value.map((n) => (typeof n === 'string' && n.trim() !== '' ? Number(n) : n)).filter((n): n is number => Number.isInteger(n) && n in ALLERGENS);
  return [...new Set(valid)].sort((a, b) => a - b);
}

/** Řádek pro zákazníka: „1 (lepek), 3 (vejce), 7 (mléko)“; bez alergenů prázdný řetězec. */
export function allergenSummary(allergens: readonly number[] | undefined): string {
  return parseAllergens(allergens ? [...allergens] : [])
    .map((n) => `${n} (${ALLERGEN_SHORT[n]})`)
    .join(', ');
}
