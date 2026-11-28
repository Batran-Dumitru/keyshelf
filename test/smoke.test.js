// Opt-in live check against 1Claw: about 7 API calls. Run with `npm run smoke`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { connect, list, add, rotate, toVaultPath } from "../src/shelf.js";

test("add, rotate and list a throwaway key", { skip: process.env.ONECLAW_SMOKE !== "1" }, async () => {
  const shelf = await connect();
  const name = `smoke/test-${Date.now()}`;
  try {
    assert.equal((await add(shelf, name, "first")).version, 1);
    assert.equal((await rotate(shelf, name, "second")).version, 2);
    assert.ok((await list(shelf)).some((k) => k.name === name && k.version === 2));
    console.log("OK: add, rotate and list work against the live vault");
  } finally {
    await shelf.client.secrets.delete(shelf.vaultId, toVaultPath(name));
  }
});
