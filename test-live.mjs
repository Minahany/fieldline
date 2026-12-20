/**
 * Runs the five test photos against a deployed Worker. Needs the live endpoint and a running
 * Worker with the Gemini secret set. Usage:
 *
 *   node test/run-live-tests.mjs https://fieldline-ai.minahany.workers.dev /tmp/leaves
 */
import fs from "node:fs";
import path from "node:path";

const endpoint = (process.argv[2] || "").replace(/\/$/, "");
const dir = process.argv[3] || "/tmp/leaves";
if (!endpoint) {
  console.error("Usage: node test/run-live-tests.mjs <worker-url> <photo-dir>");
  process.exit(1);
}

const files = fs.readdirSync(dir).filter((f) => /\.(jpe?g|png)$/i.test(f));
for (const f of files) {
  const b64 = fs.readFileSync(path.join(dir, f)).toString("base64");
  const res = await fetch(endpoint + "/api/diagnose", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ image: b64, mimeType: f.toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg" })
  });
  const data = await res.json();
  console.log(
    f,
    "->",
    res.status,
    data.status || data.error,
    data.crop || "",
    data.disease || "",
    data.confidence_band || "",
    data.model || ""
  );
}
