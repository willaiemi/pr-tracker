# PR Tracker

A browser extension (Chrome and Firefox) for tracking GitHub pull requests across repositories — yours, your teammates', and any PRs you're watching.

## Building and installing

### Prerequisites

- [Node.js](https://nodejs.org/) 18+
- [pnpm](https://pnpm.io/) (`npm install -g pnpm`)

### Steps

1. **Install dependencies**

   ```bash
   pnpm install
   ```

2. **Build the extension**

   ```bash
   pnpm build
   ```

   This produces `dist/chrome/` and `dist/firefox/`. To build a single target:

   ```bash
   pnpm build:chrome
   pnpm build:firefox
   ```

3. **Load into Chrome**

   1. Open Chrome and navigate to `chrome://extensions`
   2. Enable **Developer mode** (toggle in the top-right corner)
   3. Click **Load unpacked**
   4. Select the `dist/chrome/` folder from this project

   The PR Tracker icon will appear in your Chrome toolbar.

4. **Load into Firefox (temporary)**

   1. Open Firefox and navigate to `about:debugging#/runtime/this-firefox`
   2. Click **Load Temporary Add-on…**
   3. Select `dist/firefox/manifest.json`

   > **Note:** Temporary add-ons are removed when Firefox restarts. For a persistent install, the extension must be signed via AMO — see [Distributing on Firefox](#distributing-on-firefox) below.

5. **Connect to GitHub**

   Click the extension icon and follow the setup prompt to add a GitHub personal access token. Fine-grained tokens are recommended — the setup screen links directly to the GitHub token creation page with the required permissions pre-filled.

### Development

Chrome dev server with hot reload:

```bash
pnpm dev
```

Firefox dev server:

```bash
pnpm dev:firefox
```

Or use [`web-ext run`](https://extensionworkshop.com/documentation/develop/getting-started-with-web-ext/) for Firefox auto-reload without a dev server:

```bash
pnpx web-ext run --source-dir dist/firefox
```

Type-check without building:

```bash
pnpm typecheck
```

### Distributing on Firefox

To distribute a persistent, signed `.xpi` for Firefox, you need a [Mozilla developer account](https://addons.mozilla.org/developers/) and AMO API credentials, then:

```bash
pnpx web-ext sign --source-dir dist/firefox --api-key <AMO_KEY> --api-secret <AMO_SECRET>
```

This is not part of the current build pipeline — the development temporary-install workflow covers local use.
