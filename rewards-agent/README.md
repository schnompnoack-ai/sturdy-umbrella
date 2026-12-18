# Souveränwerk Rewards-Agent – Entwicklungsstand

Dieses Projekt ist ein **Prototyp im Testmodus**. Es zeigt keine echten Guthaben und erzeugt keine Einnahmen. Es sind noch keine verifizierten Rewards-Anbieter oder Preisquellen angeschlossen. Live-Claims sind im Code gesperrt.

## Was bereits funktioniert

- Kandidaten im Testlauf auf Anspruch, Mindestmenge, Gebühren und ausreichendes Netzwerkguthaben prüfen. Das Limit gilt je Lauf. Bei `maxGasWei: 0` wird jeder Kandidat gesperrt.
- `src/assessment.ts` vergleicht Belohnungen und Netzwerkkosten anhand bereitgestellter EUR-Preise und sortiert nach geschätztem Überschuss. Fehlende, alte oder nicht verifizierte Daten werden als ungeprüft markiert.
- Preisangaben sind externe Eingaben, keine integrierten Live-Kurse. Ein positiver Überschuss ist keine Zusage: Verkaufbarkeit, Kursabweichung, weitere Gebühren und Steuern sind nicht eingerechnet.
- Der vorhandene Mindestwert `minRewardWei` ist eine Menge in den kleinsten Einheiten des jeweiligen Tokens, kein Euro-Wert. Bei unterschiedlichen Tokens darf er nicht als einheitliche Geldgrenze interpretiert werden.
- Die Wallet-Abfrage ist lesend. Bei RPC-Fehlern meldet sie `status: error`; der Platzhalter `balanceWei: "0"` ist dann **kein nachgewiesenes Guthaben**.

## Noch offen

Verifizierte Anbieter, echte Kursquellen und Wallet-Anbindung, verlässliche Gebühren inklusive aller Netzwerkteile, Liquiditätsprüfung, Transaktionssimulation, Tageslimits und eine bedienbare App. Keine Zugangsdaten, Seed-Phrasen oder privaten Schlüssel in das Projekt schreiben. Freischaltung echter Transaktionen erst nach vollständiger Prüfung und Nutzerfreigabe.

## Tests für Entwickler

Node.js 22 oder neuer: `npm ci` und `npm test`. Die Tests verwenden ausschließlich Beispieldaten.
