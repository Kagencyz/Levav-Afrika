# PDR-0026 amendment: Claude as the AI provider (PROPOSED, owner-stated)

**State:** PROPOSED. The owner stated on 21 Dec 2026 in chat that the provider is Claude and asked for it to be wired in. Written approval is still to be recorded in DECISION_LOG.md.
**Amends:** PDR-0026 (approved 2026-12-10, provider Kimi). The adapter, validation, redaction and cost rules stay as written.

## Decision
1. Claude (Anthropic Messages API) is added as a second provider in `server/lib/ai/kimi.ts`, selected with `AI_PROVIDER=anthropic`.
2. The default stays `kimi` until the owner sets `AI_PROVIDER=anthropic` in Vercel. Changing the code default is a separate decision and is not made here.
3. Keys are set only as Vercel environment variables: `ANTHROPIC_API_KEY`. Default model `claude-haiku-5-5`, the lowest list price in the current range ($0.10 input / $0.50 output per million tokens for prompts up to 100,000 tokens, per Anthropic's pricing page, checked 21 Dec 2026).
4. Claude has no web-search path in Levav. `webSearch` refuses under this provider.
5. Contact-detail redaction, `chatJson` validation and the single repair turn apply unchanged.

## Open before live use
- **Auth header.** Resolved against Anthropic's getting-started page (21 Dec 2026): `Authorization: Bearer <key>` is primary and `x-api-key` is a legacy fallback. The adapter sends `Authorization: Bearer` and `anthropic-version: 2026-10-21`. One live smoke call still has to pass before pilot use.
- **Retention and residency.** Confirm the provider's retention terms before any member data is sent (PDR-0038 provider requirements).
- **Monitoring.** `ai_usage` records the model and cost of each call, so pilot spend can be compared with the budget.
