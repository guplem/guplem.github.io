# 0003. Recommend models from a dated benchmark and live prices, and upscale without AI too

## Context

OpenRouter lists more than 60 image models that take a photo. A reader cannot tell them apart by name, and the page first showed a short hand-picked list with a few words each. That list said nothing a reader could check: not how good a model is, not what it costs, not how new it is.

Three facts are needed to choose well, and each has its own source:

- **Quality.** No API gives it. The Artificial Analysis image-editing leaderboard rates models by blind votes between two edits of the same photo (Elo). Its page can be read; the LMArena leaderboard refuses automated readers, so it is not used.
- **Price.** OpenRouter publishes each model's price rows at `GET /api/v1/images/models/{id}/endpoints`, with no key and with CORS open. A row is per image, per token, or per megapixel, and some rows depend on the resolution or the quality.
- **Size.** The catalogue lists each model's resolutions.

Some readers also want more pixels and nothing else: no invented detail, no cost, no upload.

## Decision

- Keep the scores in one table in `modelGuide.js` (`EDIT_SCORES`), copied from the leaderboard, with its version and the day it was read. Match an OpenRouter model only when the leaderboard names the same model. Never estimate a missing score.
- Read every model's prices live, and estimate one run in `pricing.js` at the resolution and quality the page sends. A per-token price uses the token counts that Google publishes; a model whose token count is not published falls back to the leaderboard's measured price, marked as such.
- Rank with `recommend()` for the task and one priority the reader picks: best result (the score), best value (the score minus 50 points for each doubling of the price), or lowest cost (the cheapest model within 75 points of the best).
- Let a model the leaderboard has not measured be suggested only as a hand pick (`HAND_PICKS`): a model tried by hand on a real photo, for one task, with the reason and the day. It leads "Best result" and follows the ranked models for the other priorities, always labelled "tried by hand". Riverflow V2.6 Pro is the first: it gave an excellent cut-out, and neither leaderboard lists it. Do not estimate a score from a price, a name or a related model: no data supports it.
- Make the task part of the ranking. An upscale suggests only models that list 4K, and ranks their price only from OpenRouter's own rows. A cut-out suggests only models that return transparency.
- Until the reader picks a model, use the top pick. Show the score, the price and the release month on every card, and every model in a sortable table that says where each number comes from.
- Add a classic upscale: Lanczos-3 resampling with an optional unsharp mask, in a worker, in the browser. It needs no key and sends nothing.

## Consequences

- A reader can see why a model is suggested, and change the reason with one press.
- The table goes stale. A new model has no score until someone reads the leaderboard again; it still appears in the table and in the search, with "Not scored yet". `AGENTS.md` says how to refresh it.
- The leaderboard measures editing in general, not upscaling or cut-outs alone. The page calls the score a ranking, not a promise.
- Prices from tokens and megapixels are estimates, marked with "≈". The cost of a finished run, which OpenRouter returns, is shown under the result.
- The page now makes one price call per model at start-up, six at a time. They are small, need no key, and go to the same host.
- The classic upscale caps its output at 36 megapixels, because it holds the picture in memory as floats. It adds pixels but no detail, and the page says so.
