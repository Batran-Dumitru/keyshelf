#!/usr/bin/env node
import { connect, list, add, rotate } from "./shelf.js";

const USAGE = `keyshelf: your API keys, stored in a 1Claw vault under keys/

  keyshelf list                     names, types and versions (never values)
  keyshelf add <project>/<name>     store a new key (typed hidden, or piped on stdin)
  keyshelf rotate <project>/<name>  store a new value as the next version`;

// Values come from a hidden prompt or stdin, never argv, so they stay out of shell history.
async function readValue(prompt) {
  if (!process.stdin.isTTY) {
    let s = "";
    for await (const chunk of process.stdin) s += chunk;
    return s.trim();
  }
  process.stderr.write(prompt);
  process.stdin.setRawMode(true); // raw mode: the terminal echoes nothing
  let value = "";
  try {
    for await (const chunk of process.stdin) {
      for (const ch of chunk.toString("utf8")) {
        if (ch === "\r" || ch === "\n") return value.trim();
        if (ch === "\u0003") throw new Error("Cancelled."); // Ctrl-C
        if (ch === "\u007f" || ch === "\b") value = value.slice(0, -1);
        else if (ch >= " ") value += ch;
      }
    }
    return value.trim();
  } finally {
    process.stdin.setRawMode(false);
    process.stdin.pause();
    process.stderr.write("\n");
  }
}

async function main([cmd, name]) {
  try { process.loadEnvFile(); } catch {} // optional .env in the current folder

  if (cmd === "list") {
    const rows = await list(await connect());
    if (!rows.length) return console.log("No keys yet. Try: keyshelf add myproject/openai");
    const w = Math.max(4, ...rows.map((r) => r.name.length));
    console.log(`${"NAME".padEnd(w)}  ${"TYPE".padEnd(8)}  VER  UPDATED`);
    for (const r of rows) console.log(`${r.name.padEnd(w)}  ${r.type.padEnd(8)}  ${String(r.version).padStart(3)}  ${r.updated?.slice(0, 10) ?? ""}`);
  } else if ((cmd === "add" || cmd === "rotate") && name) {
    const value = await readValue(`${cmd === "add" ? "Value" : "New value"} for ${name}: `); // prompt first, so typing never races the network
    const shelf = await connect();
    if (cmd === "add") {
      const s = await add(shelf, name, value);
      console.log(`Added ${name} (v${s.version}).`);
    } else {
      const s = await rotate(shelf, name, value);
      console.log(`Rotated ${name}: v${s.previous} -> v${s.version}. Older versions stay in the vault history.`);
    }
  } else {
    console.log(USAGE);
    process.exitCode = cmd && cmd !== "help" ? 1 : 0;
  }
}

main(process.argv.slice(2)).catch((e) => {
  console.error(`error: ${e.message}`);
  process.exitCode = 1;
});
