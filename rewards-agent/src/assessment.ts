/** Read-only estimate in millionths of a euro; never a trade or claim. */
export interface EuroQuote {
  /** Micro-euros per whole token, supplied by a trusted source. */
  microEuroPerToken: bigint;
  observedAtMs: number;
  source: string;
}
export interface Opportunity {
  id: string;
  rewardUnits: bigint;
  rewardDecimals: number;
  rewardQuote?: EuroQuote;
  gasWei: bigint;
  nativeBalanceWei: bigint;
  nativeQuote?: EuroQuote;
  claimable: boolean;
  verified: boolean;
  expiresAtMs?: number;
}
export interface Assessment {
  id: string;
  status: 'interessant' | 'nicht-lohnend' | 'ungeprüft';
  reason: string;
  grossMicroEuro?: bigint;
  gasMicroEuro?: bigint;
  netMicroEuro?: bigint;
}

export function assessOpportunity(o: Opportunity, nowMs: number, maxQuoteAgeMs: number): Assessment {
  const unknown = (reason: string): Assessment => ({ id: o.id, status: 'ungeprüft', reason });
  if (!Number.isSafeInteger(nowMs) || !Number.isSafeInteger(maxQuoteAgeMs) || maxQuoteAgeMs <= 0) return unknown('Ungültiger Bewertungszeitpunkt');
  if (!o.id || !o.verified) return unknown('Anbieter und Anspruch noch nicht verifiziert');
  if (!Number.isInteger(o.rewardDecimals) || o.rewardDecimals < 0 || o.rewardDecimals > 36 || o.rewardUnits < 0n || o.gasWei < 0n || o.nativeBalanceWei < 0n) return unknown('Ungültige Mengen oder Gebühren');
  if (o.expiresAtMs !== undefined && !Number.isSafeInteger(o.expiresAtMs)) return unknown('Ungültige Frist');
  if (!o.claimable) return { id: o.id, status: 'nicht-lohnend', reason: 'Aktuell nicht abrufbar' };
  if (o.expiresAtMs !== undefined && o.expiresAtMs <= nowMs) return { id: o.id, status: 'nicht-lohnend', reason: 'Frist abgelaufen' };
  if (o.gasWei > o.nativeBalanceWei) return { id: o.id, status: 'nicht-lohnend', reason: 'Guthaben für Netzwerkgebühr reicht nicht' };
  const valid = (q?: EuroQuote): q is EuroQuote => !!q && q.microEuroPerToken > 0n && !!q.source.trim() && Number.isSafeInteger(q.observedAtMs) && q.observedAtMs <= nowMs && nowMs - q.observedAtMs <= maxQuoteAgeMs;
  if (!valid(o.rewardQuote) || !valid(o.nativeQuote)) return unknown('Preise fehlen oder sind veraltet');
  // Round reward down and costs up. Price and gas are estimates, not proceeds.
  const gross = o.rewardUnits * o.rewardQuote.microEuroPerToken / (10n ** BigInt(o.rewardDecimals));
  const gasNumerator = o.gasWei * o.nativeQuote.microEuroPerToken;
  const gas = (gasNumerator + 10n ** 18n - 1n) / (10n ** 18n);
  const net = gross - gas;
  return { id: o.id, status: net > 0n ? 'interessant' : 'nicht-lohnend', reason: net > 0n ? 'Geschätzter Überschuss vor weiteren Kosten und Steuern' : 'Gebühren übersteigen den geschätzten Wert', grossMicroEuro: gross, gasMicroEuro: gas, netMicroEuro: net };
}

export function rankOpportunities(items: Opportunity[], nowMs: number, maxQuoteAgeMs: number): Assessment[] {
  const order = { interessant: 0, 'nicht-lohnend': 1, 'ungeprüft': 2 };
  return items.map(x => assessOpportunity(x, nowMs, maxQuoteAgeMs)).sort((a, b) => {
    const category = order[a.status] - order[b.status];
    if (category) return category;
    if (a.netMicroEuro === undefined || b.netMicroEuro === undefined || a.netMicroEuro === b.netMicroEuro) return 0;
    return a.netMicroEuro > b.netMicroEuro ? -1 : 1;
  });
}
