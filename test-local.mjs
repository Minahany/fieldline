/**
 * Local test: runs worker.js with a stubbed model, so no account and no network are touched.
 * It also proves that photo metadata is removed before the image leaves the Worker.
 *
 *   node test/local-test.mjs [path-to-jpeg]
 */
import worker from "./worker.js";
import fs from "node:fs";

const imgPath = process.argv[2] || "/tmp/fieldline/test_exif.jpg";
if (!fs.existsSync(imgPath)) {
  console.error("No test image at " + imgPath + ". Pass a JPEG path.");
  process.exit(1);
}
const img = fs.readFileSync(imgPath).toString("base64");
let upstream = null;

globalThis.fetch = async (url, opts) => {
  upstream = { url, body: JSON.parse(opts.body) };
  const canned = {
    status: "diagnosis",
    crop: "tomato",
    disease: "late blight",
    confidence_band: "medium",
    confidence_reason: "test",
    visual_evidence: ["dark lesion"]
  };
  return new Response(
    JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(canned) }] } }] }),
    { status: 200 }
  );
};

const env = { GEMINI_API_KEY: "test-key" };
const res = await worker.fetch(
  new Request("https://worker.test/api/diagnose", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ image: img, mimeType: "image/jpeg" })
  }),
  env
);
const data = await res.json();
const sentBytes = Buffer.from(upstream.body.contents[0].parts[1].inline_data.data, "base64");

const checks = [
  ["diagnosis returned", res.status === 200 && data.status === "diagnosis"],
  ["reference table matched", data.in_reference_table === true && data.reference.name === "Late blight"],
  ["three actions", Array.isArray(data.actions) && data.actions.length === 3],
  ["nothing stored", data.stored === false],
  ["EXIF marker removed", !sentBytes.includes(Buffer.from("Exif"))],
  ["GPS payload removed", !sentBytes.includes(Buffer.from("TestPhone"))]
];

let failed = 0;
for (const [name, ok] of checks) {
  console.log((ok ? "PASS " : "FAIL ") + name);
  if (!ok) failed++;
}
process.exit(failed ? 1 : 0);
