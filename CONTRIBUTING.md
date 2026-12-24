# Contributing

Use Node 22.14 or later. Run `node --test`, `node --check web/app.js` and `node preview.js`. Try seven local previews with `node studio.js`. No provider account is required.

Use synthetic fixtures in tests. Cover success, denied access, provider errors and unknown responses for each new adapter. Preserve fixed HTTPS destinations and sanitized failures. Do not add client-side credentials, third-party analytics, request logging or fallback calls that could incur extra costs.

For live checks, use your own low-limit project. Share only redacted steps, platform, model ID and expected behavior. Review staged files and `npm pack --dry-run` before release. Never include configuration containing secrets.

For the browser regression suite, install Python Playwright and Chromium in a development environment. Run `node preview.js` followed by `python test/browser.py`. Set CHROME_PATH to use an existing Chrome executable. The tests inject synthetic provider responses and never require live credentials.
