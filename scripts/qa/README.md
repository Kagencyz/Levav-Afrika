# Levav QA tools

Used by the `levav-qa` agent and by the lead before merges that change UI.

| Script | What it checks |
|---|---|
| `contrast_sweep.py [base_url] [chrome]` | Every route at 390 px: axe colour-contrast violations, page errors, screenshots in `/tmp/levav-qa/`. Baseline: 12 exempt findings (faded locked items). |
| `../jobs-db-test.sh` | Jobs router against real Postgres as `levav_app` (grants, RLS, constraints, negative security tests). Runs in CI. |

Local stack: `npm run build:server`, start `dist-server/boot.js` with a local `.env`, and `npx vite --port 5173`. Never point these at production accounts or payments.
