# Winner Lab

SkyVisory-Kunden sehen jede Woche, welche Meta-Ads sie stoppen, skalieren, iterieren oder weiter testen sollen, mit einem Satz Begründung nach den SkyVisory-Regeln.

- Bauplan: [docs/plan.md](docs/plan.md)
- Konventionen für Claude Code: [CLAUDE.md](CLAUDE.md)
- Stand: [docs/progress.md](docs/progress.md), Phase 0: [docs/phase0.md](docs/phase0.md), Regeln: [docs/rules.md](docs/rules.md)

## Start

```bash
npm install
npm run check            # Typecheck, Tests, Em-Dash-Prüfung
cp .env.example .env     # Meta-Token eintragen, nie committen
npm run spike:meta -- --account act_<id> --conversion purchase
npm run import:csv -- --file packages/meta/test/fixtures/ads-manager-export-en.csv --conversion-column Purchases
npm run demo:report      # Wochenbericht für das Demo-Konto
npm run report -- --account <id> --week 2026-W50 --csv <export.csv> --sample 10
```

Node 22 oder neuer.
