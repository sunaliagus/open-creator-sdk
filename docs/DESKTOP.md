# Open Creator Desktop preview

Download from [GitHub Releases](https://github.com/sunaliagus/open-creator-sdk/releases). Match the file hash to SHA256SUMS.txt using your operating system's checksum utility. These checks help detect a damaged download. The preview has no verified publisher certificate. Do not disable OS protections.

| Platform | Install | Optional credential store |
| --- | --- | --- |
| Windows x64 | Open the EXE, then Open Creator in Start | Windows Credential Manager |
| Apple silicon Mac | Open the DMG and drag OpenCreator to Applications | Login Keychain |
| Ubuntu 22.04+ amd64 | Open the DEB with the software installer and launch Open Creator | Secret Service in an unlocked desktop session |

1. In the native window choose a provider. For Ollama, start Ollama and install a local model first. For cloud services follow [provider setup](KEYS.md).
2. Enter a key in the masked field. Select OS storage only on your own computer. Click **Enable** or **Test Connection**. Repeat for each provider. A test may store a key when the checkbox is selected. On later launches choose **Use saved key** for each saved credential.
3. Click **Start / restart Studio**. Use the displayed address if your default browser did not open. Leave the window running. Changing credentials requires restarting Studio, which clears session data.
4. Choose a template and connected provider. Click **Test connection & list models**, choose a compatible model and review spending settings. A paid request starts only after confirmation. Review the history for results and export them before closing.
5. **Remove & stop** clears the selected session credential, tries to delete its saved entry and stops the local server. Removing the app may leave entries under OpenCreatorStudio in the OS store. Revoke a compromised key at the provider.

The launcher sends enabled credentials to the bundled process through a private stdin pipe. It does not write a credential file. If the secure backend is unavailable use session mode. Never paste a key into the browser. Closing only the browser leaves jobs running.

## Building from a trusted checkout

Use Python 3.12 with Tk, Node 24 and the platform packaging tool (Inno Setup 6, hdiutil or dpkg-deb). In an isolated Python environment run `python -m pip install -r desktop/requirements.txt` and `python desktop/build.py`. Builds target the architecture of the specified CI runners. The smoke test checks the packaged server and provider count. It does not validate a real system keychain, installation permissions or AI responses.

## Docker for local developers

Use a local Docker Engine, a trusted private host and no untrusted containers on the same network. From the repository, set CREATOR_SECRET_FILE to the absolute path of a read-only secret supplied by your secret manager outside the checkout, accessible to container UID 1000. Run `docker compose up --build`, visit http://127.0.0.1:4319/ and use `docker compose down` to stop. The example maps the secret to OPENAI_API_KEY_FILE. Replace this variable with the matching provider variable plus _FILE for another service. Do not bake keys into the image. The container listens on all internal interfaces, so keep the host binding restricted to loopback. Host loopback Ollama is not accessible inside this isolated container.
