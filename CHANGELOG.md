# Changes

## 0.2.4

- Add free keyless Pollinations text and image generation in the local Studio (opt out with POLLINATIONS_FREE=0), Together AI text and free FLUX image, fal.ai image and video queue models, and Replicate MiniMax video. Every tool now lists multiple providers, with free options labelled.
- Provider dropdowns are selectable before connecting; choosing or submitting with an unconnected provider surfaces a clear API key guide under the Build preview button covering creating, connecting, changing and revoking keys, with official console links.
- Poll only fal.ai's fixed queue origin, including for resumed jobs.

## 0.2.3

- Reject explicit Ollama cloud tags and remote aliases identified by the current local catalog. Check manual selections and discovered models before sending a prompt.
- Reject catalog errors and skip malformed entries while retaining valid model IDs.
- Keep filtered, incomplete and failed text responses out of completed history. Preserve terminal remote failures and classify custom abort reasons correctly.
- Use a provider's higher reported total when input and output token counts omit overhead.

## 0.2.2

- Block retries from superseded history entries. Keep Studio within its startup estimate limit.
- Stop streaming at cancellation or the terminal event. Await asynchronous consumers. Avoid fallback after a partial response or an accepted remote prediction.
- Reject invalid callback settings and non-finite estimates. Detect configured credentials even when JSON escapes characters.
- Preserve credential storage warnings and ignore obsolete connection test results in desktop Settings.
- Include the installable SDK tarball alongside verified desktop previews.

## 0.2.1

- Validate preset models, explicit model IDs and remote identifiers before reserving funds or submitting requests. Preserve exact microdollar amounts.
- Protect the original brief during fallback. A poll cannot silently become a new request. Stop double retries while the previous retry is active.
- Reject unrecognized queue fields, remove cancelled waiting entries and distinguish terminal remote failures from interruptions that allow polling.
- Handle streamed content blocks, CRLF and final events without a newline. Reject failed responses and results that arrive after cancellation.
- Isolate speech and video settings, invalidate stale estimates and ask before replacing a different draft from history. Recover the UI when a watched job disappears.
- Exercise the offline preview and a simulated connected session in Chromium on CI.
