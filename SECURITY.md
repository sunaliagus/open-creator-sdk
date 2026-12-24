# Security and privacy

This is a single-user tool for a trusted local machine. Do not expose the port to a network, proxy it to the internet, use it on a shared machine or forward the port from a cloud IDE. Local programs can impersonate browser requests. Origin checks are not user authentication.

The studio binds to IPv4 loopback on a random port, checks Host and Origin, restricts JSON requests, serves only named assets and refuses provider redirects. Keys are read on the server, sent in headers to fixed provider origins and omitted from browser configuration. The application writes no request logs or key files. Avoid debug tracing, recording your terminal, untrusted extensions and network inspection tools. JavaScript cannot guarantee immediate erasure of process memory.

Live requests send the brief and model settings to the chosen provider. Media links can contact the provider's CDN directly. Browser downloads, clipboard content, signed links, provider records and operating system history are outside the application's controls. Avoid confidential briefs. Check exported Markdown and generated links before use.

For a suspected key exposure, revoke the key first. Report issues privately to the maintainer through an available private GitHub channel. Never post real secrets, private prompts, signed URLs or exploit details publicly.

Desktop persistence is opt-in and uses the OS credential backend only. Studio keeps up to 12 recent jobs and one brief per template in memory. Clear completed history and drafts from Studio, then close the native launcher to stop the server. Docker uses an internal network listener, so keep the provided host loopback binding. A local process with access to the service can submit requests and read session data.

The SDK does not move work to another adapter unless your approval callback returns true. Treat routing services and cloud-backed models as third-party processing. Selecting a provider authorizes its processing chain. Prefer a direct provider or a local-only model for sensitive workflows. Never reuse a credential across providers.
