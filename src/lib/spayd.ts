/** Odstraní diakritiku a znaky, které SPAYD nepodporuje (hlavně '*'). */
export function spaydText(input: string, maxLength = 60): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\*/g, ' ')
    .replace(/[^\x20-\x7e]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

export interface SpaydOptions {
  iban: string;
  amount: number;
  currency: string;
  variableSymbol: string;
  message: string;
  recipientName?: string;
}

/** Sestaví řetězec ve formátu Short Payment Descriptor (český QR standard). */
export function buildSpayd(o: SpaydOptions): string {
  const parts = [
    'SPD*1.0',
    `ACC:${o.iban.replace(/\s+/g, '').toUpperCase()}`,
    `AM:${o.amount.toFixed(2)}`,
    `CC:${o.currency}`,
    `X-VS:${o.variableSymbol.replace(/\D/g, '').slice(0, 10)}`,
    `MSG:${spaydText(o.message)}`,
  ];
  if (o.recipientName) parts.push(`RN:${spaydText(o.recipientName, 35)}`);
  return parts.join('*');
}

/**
 * Unikátní variabilní symbol: RRMMDD + 4 náhodné číslice (10 číslic = maximum pro VS).
 * @param isoDate datum objednávky ve formátu YYYY-MM-DD
 */
export function generateVariableSymbol(isoDate: string): string {
  const [y, m, d] = isoDate.split('-');
  const rand = String(crypto.getRandomValues(new Uint32Array(1))[0] % 10000).padStart(4, '0');
  return `${y.slice(-2)}${m}${d}${rand}`;
}
