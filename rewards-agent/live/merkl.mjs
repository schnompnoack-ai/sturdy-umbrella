// Merkl read-only reward discovery. Never signs or sends transactions.
const ADDRESS = /^0x[0-9a-f]{40}$/i;
const UINT = /^(0|[1-9][0-9]*)$/;
function uint(value, label) {
  if (typeof value !== 'string' || !UINT.test(value)) throw new Error(`Ungültige Anbieterantwort: ${label}`);
  return BigInt(value);
}
export function parseMerkl(data, chainId) {
  if (!Array.isArray(data)) throw new Error('Ungültige Anbieterantwort: keine Liste');
  const rewards = [];
  for (const chain of data) {
    if (!chain || chain.chain?.id !== chainId || !Array.isArray(chain.rewards)) throw new Error('Ungültiges Netzwerk oder Antwortformat');
    for (const row of chain.rewards) {
      if (!row || !row.token || !ADDRESS.test(row.token.address) || typeof row.token.symbol !== 'string' || row.token.symbol.length > 40 || !Number.isInteger(row.token.decimals) || row.token.decimals < 0 || row.token.decimals > 36) throw new Error('Ungültige Tokenangaben');
      const amount = uint(row.amount, 'amount');
      const claimed = uint(row.claimed, 'claimed');
      const pending = uint(row.pending, 'pending');
      if (claimed > amount) throw new Error('Ungültige Anbieterantwort: claimed größer als amount');
      rewards.push({ token: row.token.address.toLowerCase(), symbol: row.token.symbol, decimals: row.token.decimals, claimable: (amount - claimed).toString(), pending: pending.toString() });
    }
  }
  return rewards;
}
export async function fetchMerkl(address, chainId, { fetchImpl = fetch, timeoutMs = 12000 } = {}) {
  if (typeof address !== 'string' || !ADDRESS.test(address)) throw new Error('Ungültige öffentliche Wallet-Adresse');
  if (!Number.isSafeInteger(chainId) || chainId < 1) throw new Error('Ungültige Netzwerk-ID');
  try {
    const response = await fetchImpl(`https://api.merkl.xyz/v4/users/${address.toLowerCase()}/rewards?chainId=${chainId}`, { signal: AbortSignal.timeout(timeoutMs), headers: { accept: 'application/json' } });
    if (!response.ok) throw new Error(`Anbieter antwortet mit HTTP ${response.status}`);
    const rewards = parseMerkl(await response.json(), chainId);
    return { address: address.toLowerCase(), chainId, status: 'ok', checkedAt: new Date().toISOString(), rewards };
  } catch (error) {
    return { address: address.toLowerCase(), chainId, status: 'fehler', checkedAt: new Date().toISOString(), error: error instanceof Error ? error.message : 'Unbekannter Fehler' };
  }
}
export function formatUnits(raw, decimals) {
  const amount = uint(raw, 'Betrag').toString().padStart(decimals + 1, '0');
  if (decimals === 0) return amount;
  const fraction = amount.slice(-decimals).replace(/0+$/, '');
  return amount.slice(0, -decimals) + (fraction ? `,${fraction}` : '');
}
export async function scanMerkl(addresses, chains, options = {}) {
  if (!Array.isArray(addresses) || !addresses.length || !Array.isArray(chains) || !chains.length) throw new Error('Mindestens eine Wallet und ein Netzwerk angeben');
  const results = [];
  // Deliberately sequential to avoid excessive API load and make partial failures visible.
  for (const address of [...new Set(addresses.map(a => a.toLowerCase()))]) {
    for (const chain of [...new Set(chains)]) results.push(await fetchMerkl(address, chain, options));
  }
  return results;
}
