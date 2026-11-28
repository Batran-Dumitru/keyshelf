# keyshelf

A tiny CLI that **lists, adds and rotates the API keys you use across projects**. The keys don't live in `.env` files scattered over your disk. They live in a [1Claw](https://1claw.co) vault under one folder, `keys/`.

![demo](docs/demo.gif)

## How 1Claw is used

| Feature | Where | 1Claw endpoint |
|---|---|---|
| Agent key auth (`ocv_…`), vault auto-discovery | `src/shelf.js` `connect()` | `POST /v1/auth/agent-token`, `GET /v1/vaults` |
| `keyshelf list`: metadata only, values never fetched | `src/shelf.js` `list()` | `GET /v1/vaults/:id/secrets?prefix=keys/` |
| `keyshelf add`: store a new `api_key` secret | `src/shelf.js` `add()` | `PUT /v1/vaults/:id/secrets/keys/<project>/<name>` |
| `keyshelf rotate`: new value becomes the next version, old versions stay in history | `src/shelf.js` `rotate()` | `PUT /v1/vaults/:id/secrets/...` (version +1) |
| Scoped agent: a path policy on `keys/**` only, so any other path gets a 403 | setup step 3 | `POST /v1/vaults/:id/policies` |

How it keeps values safe:
- You type each value into a **hidden prompt** or pipe it on stdin. It never goes in argv, so it stays out of shell history.
- `list` prints names, types and versions, never values.
- `add` refuses to overwrite a key that already exists. `rotate` refuses a key that doesn't exist.

## Setup

Needs Node 22.9+.

1. Install and link the CLI:
   ```bash
   git clone https://github.com/Batran-Dumitru/keyshelf && cd keyshelf
   npm install && npm link
   ```
2. Log in to 1Claw and let your editor's agent reach the vault:
   ```bash
   npx @1claw/cli login
   npx @1claw/cli setup
   npx @1claw/cli vault create keyshelf
   ```
3. Create a scoped agent and give it access to `keys/**` only:
   ```bash
   npx @1claw/cli agent create keyshelf --token-ttl 300 --vault-ids <vault-id>
   npx @1claw/cli policy create -v <vault-id> --principal-type agent --principal-id <agent-id> \
     --path 'keys/**' --permissions read,write,delete
   ```
4. Copy `.env.example` to `.env` and paste the agent key. `keyshelf` reads `.env` from the current folder, or you can export `ONECLAW_AGENT_API_KEY` in your shell.

## Usage

```bash
keyshelf list                      # NAME  TYPE  VER  UPDATED
keyshelf add myapp/openai          # prompts for the value (hidden)
keyshelf rotate myapp/openai       # v1 -> v2
xclip -o -sel clip | keyshelf add myapp/stripe  # or pipe the value in
```

To use a key in a project, read it from the vault at runtime, for example with `npx @1claw/cli env run -- <cmd>` or `@1claw/sdk` `secrets.get(vaultId, "keys/myapp/openai")`. Don't copy it back into a file.

## Tests

```bash
npm test        # mocked, no API calls
npm run smoke   # live: adds, rotates, lists and deletes a throwaway key (about 7 calls)
```

## License

MIT
