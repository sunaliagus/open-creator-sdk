# Connect your own API key

Each user runs a separate studio on their own computer. The hosted GitHub Pages demo never accepts provider credentials. No key is required to try the demo.

## 1. Choose a provider

Use the provider's official developer console. Check that the account, region and project support the model you need. API usage can be billed separately from a consumer subscription. Prefer a separate project, minimal permissions, small budgets and spending alerts.

### OpenAI · Text and images

1. Sign in at [OpenAI API keys](https://platform.openai.com/api-keys) and choose your project.
2. Choose **Create new secret key**, label it for this studio and restrict access to the endpoints you plan to use.
3. Copy the key once and store it in your password manager. Check the project's API billing and model access.
4. Use the **OPENAI_API_KEY** terminal prompt. See [API key safety](https://help.openai.com/en/articles/5112595-best-practices-for-api-key-safety) and [image generation](https://developers.openai.com/api/docs/guides/image-generation).

### Anthropic Claude · Text

1. Open the [Claude developer console](https://platform.claude.com/settings/keys), select your workspace and open API Keys.
2. Create a key for the workspace, give it a descriptive name and copy it into your password manager.
3. Use **ANTHROPIC_API_KEY**. Check [developer key instructions](https://platform.claude.com/docs/en/manage-claude/api-keys) if your organization controls key creation.

### Google Gemini · Text

1. Open [Google AI Studio](https://aistudio.google.com/apikey). Select or import the project you want to bill.
2. Choose **Create API key**, select the project and apply the appropriate API restrictions. Copy the key securely.
3. Use **GEMINI_API_KEY**. The adapter uses the Interactions endpoint. See [Google's key guide](https://ai.google.dev/gemini-api/docs/api-key).

### Grok · Text, images and video

1. Open the [developer console](https://console.x.ai/), choose your team and check credits.
2. Open API Keys, create a key, and enable only the model capabilities you intend to use.
3. Use **XAI_API_KEY**. Check [Grok's quickstart](https://docs.grok.com/developers/quickstart) and [video documentation](https://docs.grok.com/developers/model-capabilities/video/generation). Video billing can depend on duration.

### More providers

Open the linked dashboard, create a dedicated credential in the correct project, restrict its permissions to account or catalog reads and the generation task, check available credits, then copy it into the matching **native** Settings field. If the issuer shows the key only once, use your OS vault. Clear the clipboard.

| Provider and console | Variable | First check |
| --- | --- | --- |
| [DeepSeek](https://platform.deepseek.com/api_keys) | DEEPSEEK_API_KEY | Create an API key and choose an available chat model. |
| [OpenRouter](https://openrouter.ai/settings/keys) | OPENROUTER_API_KEY | Set a key limit. Review routing and upstream privacy settings before sending content. |
| [Mistral](https://console.mistral.ai/api-keys/) | MISTRAL_API_KEY | Create a workspace key and choose a chat model. |
| [Groq](https://console.groq.com/keys) | GROQ_API_KEY | Generate a developer key and check rate limits. Groq is separate from xAI Grok. |
| [ElevenLabs](https://elevenlabs.io/app/settings/api-keys) | ELEVENLABS_API_KEY | Allow model reads and text to speech, then select Speech and use an authorized voice ID. |
| [Stability AI](https://platform.stability.ai/account/keys) | STABILITY_API_KEY | Create a key with account read and image generation access. Use the Core preset. |
| [Replicate](https://replicate.com/account/api-tokens) | REPLICATE_API_TOKEN | Create a token for account reads and predictions. Use the FLUX Schnell preset. |
| [Together AI](https://api.together.ai/settings/api-keys) | TOGETHER_API_KEY | Create an API key. Text models plus the free FLUX.1 Schnell image model. |
| [fal.ai](https://fal.ai/dashboard/keys) | FAL_KEY | Create an API key. Image and video queue models; type another fal model ID to use it. No read-only probe, so Test Connection lists presets. |
| Pollinations | POLLINATIONS_FREE | No account or key. Free text and image generation in the local Studio; briefs go to Pollinations. Set POLLINATIONS_FREE=0 to disable. |
| [Ollama](https://ollama.com/download) | OLLAMA_LOCAL | Install Ollama, download a text model and enable Ollama in Settings or enter 1 at its terminal prompt. No key is sent. Select an installed local model. Cloud tags are blocked. For strict isolation, [disable cloud features](https://docs.ollama.com/faq) on the Ollama server itself using OLLAMA_NO_CLOUD=1 and restart that server. |

See [Desktop setup](DESKTOP.md) for the no-terminal option. In Studio, use **Test connection & list models** after choosing a provider. A denied catalog read may indicate insufficient scope even for a key that can generate. Set a spending ceiling in the provider console if supported, enable alerts and monitor usage. Free tiers, subscriptions and limits vary.

## 2. Connect locally

Open PowerShell, Terminal or a Linux terminal in the extracted project folder. Check `node --version` and use Node 22.14 or newer. Run `node studio.js --connect`. The studio asks for each provider in turn. Paste your key **only when the matching prompt appears**, then press Enter. No characters appear while typing. Press Enter at unused prompts. Clear the clipboard after pasting.

Open the exact local address shown in the terminal. It starts with `http://127.0.0.1:` and changes each session. In the studio select a tool, choose the provider and verify its model ID. The configured count means a credential is present. It does not certify that billing or access is active.

For a small live test, select RankForge and request "Give me one title about urban gardening." Choose a low-cost model available to your account. Review the confirmation. The provider may charge for the request. Check the result and usage in your provider dashboard. Start with text before trying image or video generation.

## 3. End, change or delete a key

Save any results, then press Ctrl+C in the terminal. Start a new session with `node studio.js --connect` and paste the replacement key at its prompt to change it; nothing is stored between sessions. In the desktop app, edit or clear the field in native Settings and restart Studio.

To **delete** access completely, revoke or delete the key in the provider's console (the same official links in section 1). Revocation takes effect immediately everywhere, including copies you may have forgotten. Do this first if a key was shared, pasted into a brief, or committed to Git, then create a replacement and check the provider's usage page for unexpected activity. The studio does not create a key file. For unattended local use, inject the named variables through a trusted secret manager and run `node studio.js --env`. Without a flag, the studio runs in demo mode even if keys exist in the environment. The SDK itself reads process variables by default.

## Troubleshooting

- **Provider unavailable:** check the matching prompt and tool. The public preview is intentionally offline.
- **Access denied:** check project, credits, model entitlement and key permissions. Update the model field if your account uses another ID.
- **Quota reached:** check provider limits before requesting again. There is no automatic paid retry.
- **Video timeout:** inspect the provider dashboard first. A remote job can finish after the local request ends.
- **Temporary link expired:** retrieve the asset from your provider if available. Keep signed URLs private.
- **Key accidentally shared:** revoke it immediately, review usage, then create a replacement. Never paste credentials, full headers or private media URLs in an issue.
