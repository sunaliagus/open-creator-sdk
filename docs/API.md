# SDK reference · 0.2.4

Import named exports from `open-creator-sdk` in a trusted Node.js 22.14+ ESM process. See [index.d.ts](../index.d.ts) for the complete type signatures. Give each user a separate process and a separate credential set.

## Configuration

- `tools` maps seven template IDs to title, category, hint and task instruction. `rank`, `book`, `story`, `affiliate` and `lyric` produce text. `pixel` requests images, `reel` requests video. The additional `speech` action requests narration.
- `providers` maps provider IDs to default model IDs by capability. Treat entries as suggestions. For environment names see [Keys](KEYS.md).
- `configured(env = process.env)` lists configured IDs. Presence does not prove validity.
- `createCreator({env = process.env, limitUSD = Infinity} = {})` snapshots configuration, exposes `connected` and creates an independent usage ledger. Recreate the client after rotating credentials. Never return the client to a browser.
- Provider IDs are `openai`, `claude`, `gemini`, `grok`, `deepseek`, `openrouter`, `groq`, `mistral`, `ollama`, `stability`, `replicate`, `together`, `fal`, `pollinations` and `elevenlabs`. Pollinations is free and keyless (text and image; set `POLLINATIONS_FREE=0` to disable) and counts as configured by default.

## Client methods

`await client.testConnection(provider, {signal} = {})` and `await client.discover(provider, {signal} = {})` validate local credential syntax and perform the same read-only probe. Both return `{provider, models, source}`. Source is catalog (first response page, filtered for valid IDs) or preset (Stability and Replicate after account lookup; fal.ai has no read-only probe, so it lists presets without contacting the provider). OpenRouter checks the key and user catalog. Ollama checks the local server. Local mode rejects explicit :cloud and -cloud tags and aliases identified as remote in the last discovery response. The local daemon controls how other names resolve. Disable cloud features in Ollama for strict local-only use. APIs can provide public catalogs or restrict read access. Neither a complete entitlement list nor billing access is guaranteed. Studio loads the list on demand so opening a page does not contact every provider.

`await client.generate(input, options = {})` requires a tool, compatible provider and nonblank brief up to 6,000 JavaScript code units. Optional fields include model ID, estimateUSD, ratio (16:9, 9:16 or 1:1), seconds (5, 8 or 10) and ElevenLabs voice ID. For Replicate and Stability use the preset for the output type. fal.ai accepts other queue model IDs. Pollinations image briefs are limited to 1,800 characters. Text returns `{type:'text', text, usage?}`. Media returns `{type, url}` with an HTTPS temporary URL or data URL. Validate output before publishing. Keep signed links private.

```js
import { createCreator, estimate, createQueue } from 'open-creator-sdk'

const client = createCreator({ limitUSD: 1 })
const provider = 'mistral'
const { models } = await client.discover(provider)
const model = models.find(id => id.startsWith('mistral-small'))
if (!model) throw Error('Choose a compatible model for this account.')
const brief = 'Outline an ebook about balcony gardens.'
// Illustrative rates only. Substitute your current contract rates.
const estimateUSD = estimate(brief, {
  inputPerMillion: 1, outputPerMillion: 3, outputTokens: 2000
})
const input = { provider, model, tool: 'book', brief, estimateUSD }
const controller = new AbortController()
// Attach controller.abort() to your Cancel action.
const result = await client.generate(input, {
  signal: controller.signal,
  onDelta: chunk => process.stdout.write(chunk)
})
const usage = client.usage()
```

- `onDelta(text)` enables incremental text for OpenAI Responses, Claude Messages and compatible chat endpoints supporting SSE. Gemini and non-streaming replies return the final result. The final object includes the full text, so avoid appending it twice.
- `signal` cancels local processing. Accepted remote work may finish and incur charges. Default discovery deadline is 45 seconds. Generation transport is limited to 250 seconds, with individual write timeouts of 180 seconds and reads of 12 seconds. Network failures on reads and HTTP 502/503/504 allow two extra GET attempts. POST is never automatically replayed.
- `onJob(id)` exposes the remote ID for Replicate, fal.ai or Grok video. Supply `remote: id` with the original provider and tool to poll again without starting another job.
- `fallback: {provider, model?, estimateUSD?}` enables a single alternate attempt for denied, busy or failed requests. Supply `approveFallback: async ({from,to,model,estimateUSD}) => boolean`. Only literal true permits sending the same brief. Once streaming output begins or a remote job ID arrives, fallback stops to avoid merging results or duplicating accepted work. The SDK waits for asynchronous onDelta and onJob callbacks and sanitizes callback failures. Present the destination, data and possible second charge before asking. Each new submission reserves separately. Studio instead lets the user switch providers manually and confirm.
- `client.checkContent(value)` checks JSON-serializable data for literal configured secrets. Returns serialized length or throws. This is a defensive check, not a general secret scanner.

## Spending and usage

`estimate(brief, {inputPerMillion, outputPerMillion, outputTokens = 1500})` approximates input as UTF-8 bytes divided by four rounded up. Add a margin for template instructions, model reasoning, variable output and other fees. For fixed-price media use `estimate(brief,{fixedUSD})`. Missing rates return null.

`client.setLimit(usd)` sets the session estimate cap from 0 to 1,000,000 dollars or Infinity to disable it. With a finite cap, every cloud submission requires a positive estimate. Each estimate rounds up to microdollars and stays reserved after cancellation or failure. Unknown costs with no cap, Ollama requests and free Pollinations requests count as zero, including under a finite cap. Set a cap before starting. Studio's initial limit is its maximum. With --env or --container, set CREATOR_LIMIT_USD to establish this maximum. The browser may lower it or restore it up to that amount. The estimate cannot constrain actual billing or account activity outside this client.

`client.usage()` returns input, output, total (reported tokens from successful text results only, including a higher provider-reported total when present), requests (reservations), reservedUSD and limitUSD (null when disabled). Missing usage, local cloud forwarding, failed work, media and partial streams can make these totals incomplete.

## Queue and session state

`const queue = createQueue(client)` creates a single-worker FIFO with up to 12 jobs. The oldest terminal entry is evicted when full. The queue runs while the process lives.

| Call | Effect |
| --- | --- |
| queue.submit(input) | Returns a local job ID. Inspect state for asynchronous validation or generation errors. |
| queue.list() | Newest-first metadata with id, tool, provider, model, state, error and hasRemote. |
| queue.read(id) | Adds input, partial text and optional result. States are queued, running, done, failed and cancelled. |
| queue.cancel(id) | Stops waiting or aborts the active local request. |
| queue.resume(id, true) | Returns a new local ID for failed or cancelled work. Polls a resumable remote ID, otherwise submits again with possible new charges. A provider-reported terminal failure clears the remote ID. Text restarts from the original brief. Each history entry can start only one retry. Resume the latest attempt if it fails. The canResume flag indicates availability. |
| queue.clear() | Removes terminal entries. Usage counters remain. |

SDK failures use short sanitized messages and codes input, key, denied, busy, failed, filtered, local, ceiling, terminal, pending, cancelled, limit or timeout. Inspect access and billing before retrying. Never log raw provider traffic or credentials.

## Local Studio protocol

This internal single-user interface requires the exact loopback Host, same Origin, JSON content type and X-Studio header set to 1 on POST. It is unsuitable as a public authenticated service. GET /config supplies catalog and configured IDs. POST /test accepts provider, /generate and /submit accept generation input, /read and /cancel accept id, /resume accepts id and confirmed, /limit accepts amount or null. POST /draft accepts tool and brief. Use empty objects for /drafts, /status and /clear. Studio autosaves briefs after 250 ms in connected sessions. Clearing history also clears saved drafts. A restart removes all session state. See [Docker and desktop](DESKTOP.md).
