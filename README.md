# PR Tracker

A Chrome extension for tracking GitHub pull requests across repositories — yours, your teammates', and any PRs you're watching.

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

   This produces a `dist/` directory containing the unpacked extension.

3. **Load into Chrome**

   1. Open Chrome and navigate to `chrome://extensions`
   2. Enable **Developer mode** (toggle in the top-right corner)
   3. Click **Load unpacked**
   4. Select the `dist/` folder from this project

   The PR Tracker icon will appear in your Chrome toolbar.

4. **Connect to GitHub**

   Click the extension icon and follow the setup prompt to add a GitHub personal access token. Fine-grained tokens are recommended — the setup screen links directly to the GitHub token creation page with the required permissions pre-filled.

### Development

Run the dev server with hot reload (use `pnpm build` and reload the extension in Chrome to see changes):

```bash
pnpm dev
```

Type-check without building:

```bash
pnpm typecheck
```
