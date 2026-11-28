import { test } from "node:test";
import assert from "node:assert/strict";
import { toVaultPath, connect, list, add, rotate } from "../src/shelf.js";

// In-memory stand-in for the 1Claw SDK client; records every write.
function fakeShelf(secrets = []) {
  const writes = [];
  const ok = (data) => ({ data, error: null });
  const set = async (vaultId, path, value, opts) => {
    writes.push({ vaultId, path, value, opts });
    const old = secrets.find((s) => s.path === path);
    return ok({ path, type: opts.type, version: (old?.version ?? 0) + 1 });
  };
  const client = {
    secrets: {
      list: async (_v, prefix) => ok({ secrets: secrets.filter((s) => s.path.startsWith(prefix)) }),
      set,
      rotate: set,
    },
  };
  return { shelf: { client, vaultId: "v1" }, writes };
}

test("key names map under keys/ and bad names are rejected", () => {
  assert.equal(toVaultPath("openai/prod"), "keys/openai/prod");
  for (const bad of ["", "/abs", "a/../b", "a//b", "a b", "x/.", undefined])
    assert.throws(() => toVaultPath(bad), /Bad key name/);
});

test("list shows only keys/ entries, newest version once, no values", async () => {
  const { shelf } = fakeShelf([
    { path: "keys/openai/prod", type: "api_key", version: 2, created_at: "2026-11-29T10:00:00Z" },
    { path: "keys/openai/prod", type: "api_key", version: 1, created_at: "2026-11-28T10:00:00Z" },
    { path: "keysmith/other", type: "note", version: 1 },
  ]);
  assert.deepEqual(await list(shelf), [
    { name: "openai/prod", type: "api_key", version: 2, updated: "2026-11-29T10:00:00Z" },
  ]);
});

test("add stores a new api_key and refuses to overwrite", async () => {
  const { shelf, writes } = fakeShelf([{ path: "keys/a/old", type: "api_key", version: 1 }]);
  assert.equal((await add(shelf, "a/new", "s3cret")).version, 1);
  assert.deepEqual(writes[0], { vaultId: "v1", path: "keys/a/new", value: "s3cret", opts: { type: "api_key" } });
  await assert.rejects(add(shelf, "a/old", "x"), /already exists/);
  await assert.rejects(add(shelf, "a/empty", ""), /Empty value/);
  assert.equal(writes.length, 1);
});

test("rotate bumps the version, keeps the type, and needs an existing key", async () => {
  const { shelf, writes } = fakeShelf([
    { path: "keys/gh/token", type: "password", version: 3 },
    { path: "keys/gh/token", type: "password", version: 2 },
  ]);
  const res = await rotate(shelf, "gh/token", "new");
  assert.equal(res.previous, 3);
  assert.equal(res.version, 4);
  assert.equal(writes[0].opts.type, "password");
  await assert.rejects(rotate(shelf, "gh/missing", "x"), /does not exist/);
});

test("connect needs a key, discovers the vault, and explains 403/402", async () => {
  await assert.rejects(connect({}), /ONECLAW_AGENT_API_KEY/);
  const env = { ONECLAW_AGENT_API_KEY: "test-key" };
  const mk = (vaults) => () => ({ vault: { list: async () => ({ data: { vaults }, error: null }) } });
  assert.equal((await connect(env, mk([{ id: "v7" }]))).vaultId, "v7");
  assert.equal((await connect({ ...env, ONECLAW_VAULT_ID: "v9" }, mk([]))).vaultId, "v9");
  await assert.rejects(connect(env, mk([])), /no vault/);

  for (const [status, re] of [[403, /keys\/\*\*/], [402, /Not retrying/]]) {
    const client = { secrets: { list: async () => ({ data: null, error: { message: "x" }, meta: { status } }) } };
    await assert.rejects(list({ client, vaultId: "v1" }), re);
  }
});
