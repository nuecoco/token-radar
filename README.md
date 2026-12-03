[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/nuecoco/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard)
[![reward](https://make.fun/badge/token-radar-01/nuecoco/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01)

# Token Radar

A dashboard ranking 198 pre-token protocols — all 40 watchlist slugs — by implied token value, priced from the snapshot's own numbers (TVL, 7-day growth, age without a token, chains) via the "radar-2" model. Category multiples come from live mcap/TVL medians, not hardcoded names. Every protocol ships a concrete farm plan (cost + time).

The dashboard is fully offline (no network): sortable and filterable table with a per-protocol detail view. `main.ts` is deterministic — two runs write byte-identical output.
