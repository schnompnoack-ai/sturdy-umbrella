import { scanMerkl, formatUnits } from './merkl.mjs';
const args = process.argv.slice(2);
if (!args.length || args.includes('--hilfe')) {
  console.log('Rewards-Prüfung (nur lesend)\n\nnode live/start.mjs --wallet 0x... [--wallet 0x...] [--netz 1,10,137,42161,8453]\n\nBenötigt nur öffentliche Wallet-Adressen. Prüft Merkl; Börsenguthaben und andere Rewards-Anbieter sind nicht enthalten.');
  process.exit(args.length ? 0 : 1);
}
const addresses = []; let chains = [1, 10, 137, 42161, 8453];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--wallet' && args[i + 1]) addresses.push(args[++i]);
  else if (args[i] === '--netz' && args[i + 1]) { const raw = args[++i]; if (!/^\d+(,\d+)*$/.test(raw)) { console.error('Ungültige Netzwerkliste'); process.exit(1); } chains = raw.split(',').map(Number); }
  else { console.error(`Unbekannte oder unvollständige Eingabe: ${args[i]}`); process.exit(1); }
}
try {
  const results = await scanMerkl(addresses, chains);
  for (const result of results) {
    console.log(`\nWallet ${result.address} | Netzwerk ${result.chainId} | ${result.checkedAt}`);
    if (result.status === 'fehler') { console.log(`NICHT GEPRÜFT: ${result.error}`); continue; }
    if (!result.rewards.length) { console.log('Merkl meldet keine Rewards für diese Kombination.'); continue; }
    for (const reward of result.rewards) console.log(`${reward.symbol} (${reward.token}): ${formatUnits(reward.claimable, reward.decimals)} abrufbar, ${formatUnits(reward.pending, reward.decimals)} ausstehend`);
  }
  console.log('\nNur Merkl, Momentaufnahme. Beträge und Handelbarkeit sind nicht unabhängig bestätigt. Gebühren und Steuern fehlen. Keine Transaktion ausgeführt.');
  if (results.some(x => x.status !== 'ok')) process.exitCode = 2;
} catch (error) { console.error(error instanceof Error ? error.message : 'Fehler'); process.exitCode = 1; }
