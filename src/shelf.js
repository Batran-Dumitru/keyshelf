import { createClient } from "@1claw/sdk";

// Every key lives under this one vault folder; the agent's policy only needs `keys/**`.
export const ROOT = "keys/";
const SEGMENT = /^[A-Za-z0-9._-]+$/;

// "openai/prod" -> "keys/openai/prod". Rejects empty, absolute and ".." paths.
export function toVaultPath(name) {
  const parts = String(name ?? "").split("/");
  if (!parts.every((p) => SEGMENT.test(p) && p !== "." && p !== ".."))
    throw new Error(`Bad key name "${name}". Use <project>/<name> with letters, digits, . _ -`);
  return ROOT + parts.join("/");
}

export async function connect(env = process.env, makeClient = createClient) {
  const apiKey = env.ONECLAW_AGENT_API_KEY;
  if (!apiKey) throw new Error("ONECLAW_AGENT_API_KEY is not set (see .env.example)");
  const client = makeClient({ baseUrl: env.ONECLAW_BASE_URL || "https://api.1claw.co", apiKey });

  let vaultId = env.ONECLAW_VAULT_ID;
  if (!vaultId) {
    const res = await client.vault.list();
    check(res, "list vaults");
    vaultId = res.data.vaults[0]?.id;
    if (!vaultId) throw new Error("1Claw: this agent can see no vault. Set ONECLAW_VAULT_ID or grant access.");
  }
  return { client, vaultId };
}

// Metadata only: values are never fetched.
export async function list({ client, vaultId }) {
  const res = await client.secrets.list(vaultId, ROOT);
  check(res, "list keys");
  return latest(res.data.secrets)
    .filter((s) => s.path.startsWith(ROOT))
    .map((s) => ({ name: s.path.slice(ROOT.length), type: s.type, version: s.version, updated: s.created_at }));
}

export async function add(shelf, name, value, type = "api_key") {
  const path = toVaultPath(name);
  requireValue(value);
  if (await find(shelf, path)) throw new Error(`"${name}" already exists. Use \`keyshelf rotate ${name}\`.`);
  const res = await shelf.client.secrets.set(shelf.vaultId, path, value, { type });
  check(res, `add "${name}"`);
  return res.data;
}

export async function rotate(shelf, name, value) {
  const path = toVaultPath(name);
  requireValue(value);
  const old = await find(shelf, path);
  if (!old) throw new Error(`"${name}" does not exist. Use \`keyshelf add ${name}\`.`);
  // set() defaults the type to "generic", so carry the old type over.
  const res = await shelf.client.secrets.rotate(shelf.vaultId, path, value, { type: old.type });
  check(res, `rotate "${name}"`);
  return { ...res.data, previous: old.version };
}

async function find({ client, vaultId }, path) {
  const res = await client.secrets.list(vaultId, path);
  check(res, "look up key");
  return latest(res.data.secrets).find((s) => s.path === path);
}

// The list endpoint returns one row per version; keep the newest per path.
function latest(secrets) {
  const byPath = new Map();
  for (const s of secrets) if (!(byPath.get(s.path)?.version >= s.version)) byPath.set(s.path, s);
  return [...byPath.values()].sort((a, b) => a.path.localeCompare(b.path));
}

function requireValue(value) {
  if (!value) throw new Error("Empty value: nothing stored.");
}

function check({ error, meta }, what) {
  if (!error) return;
  const status = meta?.status;
  const hint = {
    401: "agent key is wrong or revoked",
    402: "quota or payment needed; check `1claw billing usage`. Not retrying.",
    403: "no policy grants this agent access to keys/**",
    404: "vault not found",
  }[status] ?? (error.detail || error.message);
  throw new Error(`1Claw: could not ${what} (HTTP ${status}): ${hint}`);
}
