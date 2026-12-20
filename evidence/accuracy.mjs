/**
 * Measures how often the live vision model names the right disease.
 *
 * The prompt, the JSON schema and the model names are read out of worker.js at run time, so this
 * script always tests exactly what the product ships. If someone edits the prompt, this test
 * follows it automatically.
 *
 * Run it yourself:
 *   GEMINI_API_KEY=... node evidence/accuracy.mjs evidence/photos baseline
 *   GEMINI_API_KEY=... node evidence/accuracy.mjs evidence/photos-heldout heldout
 *
 * Optional trailing arguments restrict the run to named classes, which keeps a long run inside a
 * short command window; rows already written for those classes are replaced.
 *
 * Each sub-folder of the photo directory is one labelled class:
 *   Tomato___Late_blight/  Potato___Early_blight/  Tomato___healthy/  ...
 * A "healthy" class scores as correct only when the model answers "not_sure".
 *
 * Output: evidence/accuracy-<tag>-rows.jsonl and evidence/accuracy-<tag>.json.
 * No photo, no key and no prompt response is written anywhere else.
 */
import fs from "node:fs";
import path from "node:path";

const workerSrc = fs.readFileSync("worker.js", "utf8");
const promptMatch = /const PROMPT = (\[[\s\S]*?\])\.join\(" "\);/.exec(workerSrc);
const schemaMatch = /const RESPONSE_SCHEMA = (\{[\s\S]*?\n\});/.exec(workerSrc);
if (!promptMatch || !schemaMatch) {
  console.error("Could not read PROMPT / RESPONSE_SCHEMA out of worker.js");
  process.exit(1);
}
const PROMPT = eval(promptMatch[1]).join(" ");
const SCHEMA = eval("(" + schemaMatch[1] + ")");
const MODELS = [
  (/const PRIMARY_MODEL = "([^"]+)"/.exec(workerSrc) || [])[1] || "gemini-3.5-flash-lite",
  (/const FALLBACK_MODEL = "([^"]+)"/.exec(workerSrc) || [])[1] || "gemini-3.1-flash-lite",
];

const LABELS = {
  Tomato___Late_blight: { crop: "tomato", disease: "late blight", expect: "diagnosis" },
  Tomato___Early_blight: { crop: "tomato", disease: "early blight", expect: "diagnosis" },
  Tomato___Septoria_leaf_spot: { crop: "tomato", disease: "septoria", expect: "diagnosis" },
  Potato___Late_blight: { crop: "potato", disease: "late blight", expect: "diagnosis" },
  Potato___Early_blight: { crop: "potato", disease: "early blight", expect: "diagnosis" },
  Grape___Black_rot: { crop: "grape", disease: "black rot", expect: "diagnosis" },
  Tomato___healthy: { crop: "tomato", disease: null, expect: "not_sure" },
  Potato___healthy: { crop: "potato", disease: null, expect: "not_sure" },
};

const key = process.env.GEMINI_API_KEY;
if (!key) {
  console.error("Set GEMINI_API_KEY first. The key is never written to this repo.");
  process.exit(1);
}
const dir = process.argv[2] || "evidence/photos";
const tag = process.argv[3] || "run";
const only = process.argv.slice(4);
const ROWS_FILE = "evidence/accuracy-" + tag + "-rows.jsonl";
const OUT_FILE = "evidence/accuracy-" + tag + ".json";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function callModel(model, b64, mime) {
  const body = {
    contents: [{ parts: [{ text: PROMPT }, { inline_data: { mime_type: mime, data: b64 } }] }],
    generationConfig: { responseMimeType: "application/json", responseSchema: SCHEMA, temperature: 0.1 },
  };
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent?key=" + key,
      { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
    );
    const text = await res.text();
    if (res.ok) {
      const parsed = JSON.parse(text);
      const raw = parsed?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (raw) return { model, result: JSON.parse(raw) };
    }
    if (res.status === 429 || res.status === 503) { await sleep(4000); continue; }
    return { model: null, error: "HTTP " + res.status + " " + text.slice(0, 160) };
  }
  return { model: null, error: "busy" };
}

const classes = fs
  .readdirSync(dir)
  .filter((d) => fs.statSync(path.join(dir, d)).isDirectory())
  .filter((d) => (only.length ? only.includes(d) : true));

const previous = fs.existsSync(ROWS_FILE)
  ? fs.readFileSync(ROWS_FILE, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l))
  : [];
const rows = [];
for (const cls of classes) {
  const label = LABELS[cls];
  if (!label) { console.error("skip unlabelled folder " + cls); continue; }
  const files = fs.readdirSync(path.join(dir, cls)).filter((f) => /\.(jpe?g|png)$/i.test(f)).sort();
  for (const file of files) {
    const bytes = fs.readFileSync(path.join(dir, cls, file));
    const mime = /\.png$/i.test(file) ? "image/png" : "image/jpeg";
    let out = null;
    for (const model of MODELS) {
      out = await callModel(model, bytes.toString("base64"), mime);
      if (out.result) break;
    }
    const r = out.result || {};
    const said = String(r.disease || "").toLowerCase();
    const status = r.status || "error";
    let verdict;
    if (!out.result) verdict = "error";
    else if (label.expect === "not_sure") verdict = status === "not_sure" ? "correct" : "wrong";
    else if (status !== "diagnosis") verdict = "wrong";
    else verdict = said.includes(label.disease) ? "correct" : "wrong";
    rows.push({
      class: cls, file, expected: label.disease || "healthy (not_sure)", expected_crop: label.crop,
      status, crop: r.crop || "", disease: r.disease || "", runner_up: r.runner_up || "",
      confidence: r.confidence_band || "", reason: r.confidence_reason || "",
      verdict, model: out.model || "", error: out.error || "",
    });
    fs.appendFileSync(ROWS_FILE, JSON.stringify(rows[rows.length - 1]) + "\n");
    console.log(cls + " " + file + " -> " + status + " | " + (r.disease || "-") + " | " + (r.confidence_band || "-") + " | " + verdict);
    await sleep(700);
  }
}

const seen = new Map();
for (const r of previous.concat(rows)) seen.set(r.class + "|" + r.file, r);
const merged = [...seen.values()];
fs.writeFileSync(ROWS_FILE, merged.map((r) => JSON.stringify(r)).join("\n") + "\n");
const diseased = merged.filter((r) => r.expected !== "healthy (not_sure)");
const healthy = merged.filter((r) => r.expected === "healthy (not_sure)");
const rate = (set) => set.filter((r) => r.verdict === "correct").length;
const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);
const bands = {};
for (const r of merged) {
  const k = r.expected === "healthy (not_sure)" ? "healthy" : r.confidence || "none";
  bands[k] = bands[k] || { n: 0, correct: 0 };
  bands[k].n += 1;
  if (r.verdict === "correct") bands[k].correct += 1;
}
const summary = {
  generated_at: new Date().toISOString(),
  photo_set: dir,
  models: MODELS,
  photos: merged.length,
  diseased: { n: diseased.length, correct: rate(diseased), percent: pct(rate(diseased), diseased.length) },
  healthy: { n: healthy.length, correct: rate(healthy), percent: pct(rate(healthy), healthy.length) },
  errors: merged.filter((r) => r.verdict === "error").length,
  by_confidence: bands,
  by_class: classes.filter((c) => LABELS[c]).map((c) => {
    const set = merged.filter((r) => r.class === c);
    return { class: c, n: set.length, correct: rate(set), percent: pct(rate(set), set.length) };
  }),
  rows: merged,
};
fs.writeFileSync(OUT_FILE, JSON.stringify(summary, null, 2));
console.log("\n=== SUMMARY ===");
console.log(JSON.stringify({ diseased: summary.diseased, healthy: summary.healthy, errors: summary.errors, bands }, null, 2));
console.log(summary.by_class.map((b) => b.class + ": " + b.correct + "/" + b.n).join("\n"));
