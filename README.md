# Open Creator SDK

Local-first creator tools with server-side provider keys. One Node.js SDK, seven workflows and a browser studio. No runtime dependencies, hosted account or shared API key.

[Try the free preview](https://sunaliagus.github.io/open-creator-sdk/) · [Connect a provider](docs/KEYS.md) · [Security](SECURITY.md) · [Report an issue](https://github.com/sunaliagus/open-creator-sdk/issues)

**0.1.0 · Developer preview.** The public demo produces local outlines and production briefs. It cannot accept keys or call a model. Live generation requires your own computer and a supported provider account. Adapter tests use simulated responses. Live, billable generations have not been independently verified.

## Start in two minutes

Install [Node.js](https://nodejs.org/en/download) 22.14 or later. Download and extract the [source ZIP](https://github.com/sunaliagus/open-creator-sdk/archive/refs/heads/main.zip), then open a terminal inside the extracted folder. Alternatively, clone the repository:

```sh
git clone https://github.com/sunaliagus/open-creator-sdk.git
cd open-creator-sdk
node studio.js
```

Open the local URL printed by the terminal. Choose a tool, click **Use example**, then **Build preview**. Use **Save Markdown** or **Print / PDF** for text. Drafts are kept in the current tab and clear on reload.

To generate with AI, stop the server with Ctrl+C. Run:

```sh
node studio.js --connect
```

Paste one key at the matching **hidden terminal prompt**. Press Enter to skip other providers. Open the newly printed address. Select a provider, verify the model ID against your account, enter a brief and confirm the paid request. See the [step-by-step key guide](docs/KEYS.md). Never enter a key in the browser, brief or model field.

## Choose a workflow

| Tool | Output with a connected provider |
| --- | --- |
| RankForge AI | SEO article with metadata, headings, FAQ and review flags. No live keyword or ranking data. |
| PixelForge AI | One image per request from OpenAI or Grok. Save the image before a temporary URL expires. |
| ReelForge AI | A short Grok video with duration and frame controls. The server polls the job and returns a temporary link. |
| StoryCanvas AI | Text storyboard, shot timings, continuity notes and visual prompts. Paste each prompt into PixelForge for individual frames. |
| LyricForge AI | Original lyrics and production brief. Play a local recording alongside the text. Audio synthesis is a separate step in ChatGPT with Sound enabled. |
| AffiliatePilot AI | Disclosure, campaign copy, hooks and email from supplied facts. A local commission and ROI calculator uses only the fields you enter. |
| BookForge AI | A short Markdown ebook with chapters, exercises and a closing checklist. Print to PDF using the browser. |

The four text adapters support OpenAI, Claude, Gemini and Grok. Images use OpenAI or Grok. Video uses Grok. No automated posting, link scraping, background retries or automatic switching between providers.

## Server-side JavaScript

Run from the repository with an environment variable provided by your operating system or secret manager. Save this example as `example.mjs` beside `sdk.js`. Running the example makes one billable request.

```js
import { createCreator } from './sdk.js'
import { writeFile } from 'node:fs/promises'

const creator = createCreator()
if (!creator.connected.includes('openai')) throw Error('Set OPENAI_API_KEY first')
const result = await creator.generate({
  tool: 'rank',
  provider: 'openai',
  brief: 'A beginner guide to container gardening for apartment balconies.'
})
await writeFile('article.md', result.text, { flag: 'wx' })
```

Tool IDs are `rank`, `pixel`, `reel`, `story`, `lyric`, `affiliate` and `book`. Provider IDs are `openai`, `claude`, `gemini` and `grok`. Pass an optional `model` ID from the chosen provider. For video, set `seconds` to 5, 8 or 10 and `ratio` to 16:9, 9:16 or 1:1 where supported. Returns `{type, text}` for text or `{type, url}` for media. The URL can be a temporary HTTPS address or image data URL.

## Maintenance

Run `node --test` for offline checks. Run `node preview.js` to rebuild the static preview at `dist/index.html`. Only this generated page belongs in the public demo directory. Never deploy the local server to shared hosting. See [contributing](CONTRIBUTING.md) and the [MIT license](LICENSE).
