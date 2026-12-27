# Souveränwerk Rewards-Agent – Entwicklungsstand

Dieses Projekt ist ein **Prototyp im Testmodus**. Es zeigt keine echten Guthaben und erzeugt keine Einnahmen. Es sind noch keine verifizierten Rewards-Anbieter oder Preisquellen angeschlossen. Live-Claims sind im Code gesperrt.

## Was bereits funktioniert

- Kandidaten im Testlauf gegen die Sicherheitsrichtlinie (`config/security.schema.json`) prüfen: erlaubte Netzwerke, Contracts und Empfänger, Mindest- und Höchstmenge, Gebührenlimit, Obergrenze für das Netzwerkguthaben und ob es für die Gebühr reicht. Das Limit gilt je Lauf und zählt auch im Testlauf. Bei `maxGasWei: 0` wird jeder Kandidat gesperrt.
- Für spätere Live-Claims vorbereitet, aber gesperrt: manuelle Freigabe je Transaktion (an den Request-Digest gebunden, 5 Minuten gültig, nur einmal verwendbar), externe Signatur und ein Audit-Protokoll als Hash-Kette.
- `src/assessment.ts` vergleicht Belohnungen und Netzwerkkosten anhand bereitgestellter EUR-Preise und sortiert nach geschätztem Überschuss. Fehlende, alte oder nicht verifizierte Daten werden als ungeprüft markiert.
- Preisangaben sind externe Eingaben, keine integrierten Live-Kurse. Ein positiver Überschuss ist keine Zusage: Verkaufbarkeit, Kursabweichung, weitere Gebühren und Steuern sind nicht eingerechnet.
- Der vorhandene Mindestwert `minRewardWei` ist eine Menge in den kleinsten Einheiten des jeweiligen Tokens, kein Euro-Wert. Bei unterschiedlichen Tokens darf er nicht als einheitliche Geldgrenze interpretiert werden.
- Die Wallet-Abfrage ist lesend. Bei RPC-Fehlern meldet sie `status: error`; der Platzhalter `balanceWei: "0"` ist dann **kein nachgewiesenes Guthaben**.

## Noch offen

Verifizierte Anbieter, echte Kursquellen und Wallet-Anbindung, verlässliche Gebühren inklusive aller Netzwerkteile, Liquiditätsprüfung, Transaktionssimulation, Tageslimits und eine bedienbare App. Keine Zugangsdaten, Seed-Phrasen oder privaten Schlüssel in das Projekt schreiben. Freischaltung echter Transaktionen erst nach vollständiger Prüfung und Nutzerfreigabe.

## Tests für Entwickler

Node.js 22 oder neuer: `npm ci` und `npm test`. Die Tests verwenden ausschließlich Beispieldaten.

Dieselben Schritte laufen automatisch bei GitHub Actions (`.github/workflows/main.yml`) und bei CircleCI (`.circleci/config.yml`).

## Echte lesende Merkl-Abfrage

Unter Node.js ab Version 18 ist auch ohne npm-Installation ein gezielter Live-Test möglich:

```sh
node live/start.mjs --wallet 0xDEINE_OEFFENTLICHE_ADRESSE
```

Mehrere `--wallet`-Angaben sind möglich. Ohne `--netz` werden Ethereum (1), Optimism (10), Polygon (137), Arbitrum (42161) und Base (8453) abgefragt. Es werden ausschließlich öffentliche Wallet-Adressen an Merkl übermittelt. Keine Zugangsdaten eingeben. Der Status `NICHT GEPRÜFT` bedeutet Fehler, nicht null. Ein leeres Ergebnis gilt nur für den abgefragten Merkl-Dienst und das jeweilige Netzwerk. Börsenkonten und andere Anbieter sind nicht enthalten. Bereits beanspruchte und noch ausstehende Beträge werden getrennt. Es gibt keine Signatur oder Transaktion. Die Ausgabe ist keine Bewertung der Verkaufbarkeit, der Gebühren oder des tatsächlichen Erlöses. Automatisches Claiming, Oberfläche und dauerhafte Ausführung fehlen weiterhin.

Die direkte Abfrage wurde mit einer öffentlichen Beispieladresse im Browser erreicht; ein umfassender Test mit echten Nutzerpositionen und ein mobiler Anwendungstest stehen noch aus. Tests der Verarbeitung: `node --test live/merkl.test.mjs`.
