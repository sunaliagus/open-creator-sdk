# Open Creator

**All in One Creator AI Tools** — seven creator workflows in one local browser studio, powered by your own API keys.

Open Creator combines 7 AI tools for independent creators:

1. **AffiliatePilot AI** — affiliate content that converts.
2. **BookForge AI** — book creation from idea to manuscript.
3. **RankForge AI** — SEO ranking and content optimization.
4. **PixelForge AI** — image generation for covers and social media.
5. **ReelForge AI** — short-form video creation, with voiceover narration.
6. **StoryCanvas AI** — storytelling, narrative content, and audiobook narration.
7. **LyricForge AI** — songwriting, lyric generation, and vocal demos.

## BYOK: bring your own keys

Open Creator is **BYOK (Bring Your Own Key)**. There is no bundled AI subscription and no shared credits: each user connects their own provider accounts and API keys (OpenAI, Claude, Gemini, Grok, ElevenLabs, and more), and generation is billed directly by the provider to that user's account. Keys stay in the local backend or optional native credential store, are sent only to the selected provider in request headers, and are never stored in the browser, in Git, or on any Open Creator server — because there is no Open Creator server. You run the studio locally and pay only your own provider usage.

Build text, image, video and speech workflows with a single-user Node.js SDK and a local studio. The SDK has no runtime package dependencies.

[Try the offline demo](https://sunaliagus.github.io/open-creator-sdk/) · [Desktop releases](https://github.com/sunaliagus/open-creator-sdk/releases) · [Provider setup](https://github.com/sunaliagus/open-creator-sdk/blob/main/docs/KEYS.md) · [API reference](https://github.com/sunaliagus/open-creator-sdk/blob/main/docs/API.md)

## Choose a starting point

- **Explore** the demo for free. It builds outlines and production briefs locally. It cannot call a model.
- **Desktop preview** bundles its runtime. Choose a published installer for your system, verify its SHA256 checksum and open Open Creator. In native **Settings**, select a provider, enter the key, optionally enable OS storage, click **Test Connection**, then **Start / restart Studio**. Keep Settings open. In the browser choose the provider instead of Local preview, list models and confirm each submission.
- **Node.js 22.14+** users can download the [source](https://github.com/sunaliagus/open-creator-sdk/archive/refs/heads/main.zip), extract it and run `node studio.js --connect`. Use `node studio.js` for local preview plus free Pollinations generation without any key.
- **Developers** can install the ESM package with `npm install https://github.com/sunaliagus/open-creator-sdk/releases/download/v0.2.4/open-creator-sdk-0.2.4.tgz`. TypeScript declarations are included. Use it only in a trusted server process.

```js
import { createCreator } from 'open-creator-sdk'

// Enable a local Ollama server with a downloaded text model.
const client = createCreator({ env: { OLLAMA_LOCAL: '1' } })
const { models } = await client.testConnection('ollama')
if (!models.includes('llama3.2')) throw Error('Install llama3.2 locally first.')
const result = await client.generate({
  tool: 'story', provider: 'ollama', model: 'llama3.2',
  brief: 'Three shots of a kite getting caught in a tree.'
})
if (result.type === 'text') process.stdout.write(result.text)
```

## Provider coverage

| Output | Supported adapters |
| --- | --- |
| Text | Pollinations (free, no key), OpenAI, Claude, Gemini, Grok, DeepSeek, Mistral, Groq (free tier), OpenRouter (free models), Together AI, Ollama (local, free) |
| Image | Pollinations FLUX (free, no key), OpenAI, Grok, Stability AI Core, Replicate FLUX Schnell, Together FLUX.1 Schnell Free, fal.ai FLUX Schnell |
| Video | Grok, Replicate MiniMax Video-01, fal.ai MiniMax Hailuo-02 (plus other fal.ai models by ID) |
| Narration | ElevenLabs text to speech |

**Free generation:** in the local Studio, Pollinations generates text (articles, lyrics, ebooks, campaigns, storyboards) and images with no account or API key — briefs are sent to Pollinations, quality and rate limits vary, and image briefs are limited to 1,800 characters because they travel in the request URL. Set `POLLINATIONS_FREE=0` to disable it. Ollama is free and fully local. Groq and OpenRouter free tiers and Together's free FLUX model still need their own free account keys. The hosted demo page stays offline: it shows every provider and the API key guide, but generation runs only in your local Studio.

Model availability, pricing and access vary. The lyrics template returns text. Speech is separate. A successful read-only connection check cannot guarantee generation access. Catalog entries can include incompatible models.

## Desktop preview and privacy

The desktop launcher opens Studio in your default browser at a random loopback port. Installation targets are Windows x64 (EXE), Apple silicon macOS (DMG) and Ubuntu 22.04+ amd64 (DEB). Builds have no publisher signature or Apple notarization. Your OS may block them. Respect system warnings. If an installer is unavailable or blocked, use the source instructions above. See [desktop notes](https://github.com/sunaliagus/open-creator-sdk/blob/main/docs/DESKTOP.md).

Use a trusted personal computer. Never paste credentials into a browser brief, a URL, Git, logs or issue reports. Keys stay in the local backend or optional native credential store and go to the selected provider in request headers. Provider routers can forward prompts. Drafts, queued jobs, output and estimated spending live in memory until Studio stops. Save important results before restarting. Local cancellation cannot reverse an accepted charge. Set provider billing controls independently.

## Development

Run `node --test` for offline tests, `node preview.js` for the static demo and `npm pack --dry-run` to inspect the package. The CI suite uses simulated provider responses and real local HTTP requests. Desktop CI launches bundled runtimes and checks Docker startup. No paid API account is required for CI. See [security](https://github.com/sunaliagus/open-creator-sdk/blob/main/SECURITY.md) and [contributing](https://github.com/sunaliagus/open-creator-sdk/blob/main/CONTRIBUTING.md).

MIT licensed.

## Open to Remote Work

I'm Sunali Agus Eko Purnomo — 10+ years in digital marketing, AI training, AI evaluation, and AI automation. Open to remote roles and freelance projects worldwide, ready to start immediately, 40+ hours/week.

- Email: sunali.agus313@gmail.com
- LinkedIn: https://www.linkedin.com/in/sunaliagus/
- Portfolio: https://sunaliagus.github.io/
- GitHub: https://github.com/sunaliagus
