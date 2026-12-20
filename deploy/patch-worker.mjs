/**
 * Inserts the Fieldline route into the live Baraka Worker.
 *
 * It never rewrites Baraka's code. It does two things and nothing else:
 *   1. adds one dispatch line as the first statement inside the existing fetch handler,
 *   2. appends the handler from route.js at the end of the file.
 *
 * Run it as: node deploy/patch-worker.mjs <live-worker.js> <patched-worker.js>
 * It prints what it did, and it refuses to run twice on the same file.
 */
import fs from "node:fs";

const [livePath, outPath] = process.argv.slice(2);
if (!livePath || !outPath) {
  console.error("usage: node deploy/patch-worker.mjs <live-worker.js> <patched-worker.js>");
  process.exit(1);
}

const live = fs.readFileSync(livePath, "utf8");
const route = fs.readFileSync(new URL("./route.js", import.meta.url), "utf8");

if (live.includes("handleFieldline")) {
  console.log("already patched: handleFieldline is already in this file, nothing written");
  process.exit(0);
}

// Find the fetch handler: `async fetch(request, env` and the `{` that opens it.
const signature = /async\s+fetch\s*\(\s*([A-Za-z_$][\w$]*)\s*,\s*([A-Za-z_$][\w$]*)[^)]*\)\s*\{/.exec(live);
if (!signature) {
  console.error("could not find an async fetch(request, env) handler in the live worker; stopping");
  process.exit(2);
}
const open = signature.index + signature[0].length;
const requestVar = signature[1];
const envVar = signature[2];
const dispatch =
  "\n    // Fieldline route. Answers only /fieldline/*, everything else falls through to Baraka.\n" +
  "    if (new URL(" + requestVar + ".url).pathname.startsWith(\"/fieldline/\")) return handleFieldline(" + requestVar + ", " + envVar + ");\n";

const patched = live.slice(0, open) + dispatch + live.slice(open) + "\n" + route;
fs.writeFileSync(outPath, patched);

const added = patched.length - live.length;
console.log("patched: dispatch inserted after `" + signature[0].replace(/\s+/g, " ").slice(0, 60) + "...`");
console.log("appended handler from route.js, " + route.length + " bytes");
console.log("total " + live.length + " -> " + patched.length + " bytes (+" + added + ")");
console.log("wrote " + outPath);
