# Fieldline

Fieldline is a crop-disease prototype for the IASC entry: a farmer photographs one leaf, gets a
plain-language report with an estimate of how sure the model is and three low-cost actions, and
the report is counted anonymously into a district board that can warn nearby farmers when the
same problem keeps appearing.

**Status: live, in Arabic and English.** The site is live, every screen works, and the analysis
switch is on: a photo you upload is sent to the Fieldline route on the existing Worker and
analysed by a Gemini vision model. Two measured runs, on two different sets of 48 PlantVillage
photos. The first run named 22 of 36 diseased leaves correctly (61.1%) and refused 11 of 12 healthy
leaves, below the 70% bar written down before it; the revised prompt was written against that set,
so its figure is not held out. On a second set, never used to write the revised prompt, the revised
run named 28 of 36 correctly (77.8%) and refused 12 of 12 healthy leaves. Read "What is built"
before judging anything here as working.

---

## What is built, what is demo, what is estimated

| Part | State | Notes |
| --- | --- | --- |
| Live analysis route | **Deployed** | `deploy/route.js` answers `/fieldline/api/health` and `/fieldline/api/diagnose` on the existing `baraka-ai` Worker, so it uses the Gemini secret that Worker already holds and no key is copied anywhere. Baraka's own code and secret are untouched; the only change to it is one dispatch line for paths starting `/fieldline/`. |
| Live vision call | **Live** | The Check a leaf page posts the photo to the route and shows the model's answer. Real calls on 20 Dec 2026 on the free tier, recorded in `test-results-2026-12-20.md`. |
| Standalone Worker (`worker.js`) | **Kept for the local tests, not the deployed one** | Runs end to end against a stubbed model in `test-local.mjs`. The deployed code is `deploy/route.js`. |
| Disease reference table | **Built** | 9 diseases, each with host crops, spread risk, three actions and a named public source. Shown in the report as general information, never as something read from the photo. |
| Photo metadata stripping | **Built and verified** | EXIF/GPS/text chunks are removed inside the Worker before the image is sent to the model. The test adds fake EXIF and checks it does not reach the model. |
| District alert rule | **Built in the demo** | Three or more reports of the same disease in one district within seven days raise an unconfirmed cluster. Every report in the demo is labelled sample data. |
| Site (`index.html`, `styles.css`, `app.js`, `i18n.js`) | **Built, live** | Eight views: Home, Check a leaf, Result, District board, Evidence, Business, How it works, About. One nav bar, dark, Arabic + English with RTL. Results come from the live route; a sample report still opens without uploading a photo and is labelled demo output. |
| Photo-quality gate | **Built** | Runs in the browser before anything is sent: size, brightness and a sharpness score produce a specific retake reason, with an "analyse anyway" option. |
| District board split | **Built** | Amber "unconfirmed district cluster" cards (3+ same disease, one district, 7 days) are visually separate from dashed grey single reports. Recency filter 7 / 14 / 30 days, default 14. |
| Share summary | **Built** | Builds a text summary for an extension officer; the photo goes only through the phone's share sheet when the user taps it. Falls back to saving a .txt on the device. |
| Accuracy on labelled photos | **Measured twice, published in full** | Two runs on 20 December 2026, 48 photos each, six per class. First run, first set: 22 of 36 diseased leaves named correctly (61.1%), 11 of 12 healthy leaves refused (91.7%), below the 70% bar written down before it; the revised prompt was written against that set, so its figure is not held out. Revised run, second set never used to write the revised prompt: 28 of 36 (77.8%), 12 of 12 healthy refused (100%). Per-class table, confidence bands and every failure are on the Evidence page. Script: `evidence/accuracy.mjs`; the published figures come from `evidence/accuracy-heldout.json`. |
| Accuracy in the field | **Not measured** | Curated close-ups are not a farmer's photo in poor light. That is what the photo-quality gate is for, and it is not part of the accuracy test. |

## How the analysis path works

1. The page converts the photo to JPEG in the browser (phone HEIC is converted there), so only
   JPEG or PNG reaches the Worker.
2. `POST /api/diagnose` with `{ "image": "<base64 or data URL>", "mimeType": "image/jpeg" }`.
3. The Worker strips photo metadata, then asks a free-tier Gemini vision model for **only**:
   `status` (`diagnosis` or `not_sure`), `crop`, `disease`, `confidence_band`
   (`high`/`medium`/`low`), a one-line reason, and the visual evidence used.
4. The Worker looks the disease up in its own sourced table and attaches host crops, spread risk
   and three low-cost actions. If the disease is not in the table, it says so and gives general
   actions. If the model says `not_sure`, the user is told to retake the photo or ask an
   extension officer instead of being given a forced diagnosis.
5. Nothing is stored: the image is not written to storage or logged, and the response says
   `stored: false`.

### The one switch

`analysis.js` is the only place that decides whether the page talks to a live Worker or shows
demo output:

```js
export const ANALYSIS = {
  endpoint: "https://baraka-ai.minahany.workers.dev/fieldline",
  demo: false       // set endpoint back to "" and every result becomes labelled sample output
};
```

With `endpoint` set, `analyseLeaf()` posts the photo to the route and the result carries
`demo: false`, so the page shows a LIVE badge and no demo banner. Set `endpoint` back to "" and
the same function returns a stored sample instead, labelled "demo output, not a live analysis",
so the site can never pretend a canned result is a live diagnosis.

## District alerts (specified, not built)

- A district shows an alert only when **three or more reports of the same disease** arrive in
  that district **within seven days**.
- Every alert is marked **unconfirmed** until a person checks it.
- In the demo, all reports are generated sample data and each card says so.
- Reports store only crop, disease, district and date. No photo, no free text, no name.

## Disease reference table and sources

| Disease | Host crops | Spread risk | Source |
| --- | --- | --- | --- |
| Late blight | tomato, potato | high | Penn State Extension, Tomato/Potato Late Blight in the Home Garden |
| Early blight | tomato, potato | medium | Penn State Extension, Diagnosing Common Problems in the Vegetable Garden |
| Septoria leaf spot | tomato | medium | Penn State Extension, Tomato Diseases and Disorders in the Home Garden |
| Leaf rust (brown rust) | wheat, triticale | high | CIMMYT RustTracker; USDA-ARS, Tracking wheat rust on a continental scale |
| Stem rust | wheat, barley | high | CIMMYT RustTracker |
| Bacterial blight (rice) | rice | high | IRRI Rice Doctor |
| Black rot (grape) | grape | medium | Penn State Extension, Grape Disease — Black Rot |
| Northern corn leaf blight | maize | medium | Purdue Extension, Pest & Crop Newsletter |
| Downy mildew (cucurbits) | cucumber, melon, squash, pumpkin | high | Penn State Extension, Cucurbit Downy Mildew updates |

Full text, aliases and the three actions per disease are in `worker.js`, served read-only at
`GET /api/reference`.

## What Fieldline does not claim

Photo diagnosis and district-level outbreak warning are both established. Do not present either
as new:

- **Photo diagnosis with treatment advice is a solved, free product.** Plantix calls itself the
  "#1 free app for crop diagnosis and treatments", reports more than 150 million answered
  crop questions, and covers 23 crops (plantix.net). PlantVillage Nuru gives free, **offline**
  diagnosis for cassava and maize pests (IITA / Penn State).
- **District-level early warning from farmer reports already runs at scale.** Plantix's Crop
  Insights product turns 8 million yearly active users and about 26,700 diagnoses a day into
  district-level disease signals for agribusiness customers (plantix.net/en/plantix-intelligence).
  Ethiopia's wheat-rust early warning system combines field scouts, weather and satellite data and
  sends weekly bulletins with roughly three weeks of warning (sen4rust.space). Rwanda's ICT4BXW
  sends banana-wilt alerts from pooled app reports (ict4bxw.com). Kerala's CPSS, Malawi's
  MaDiPHS and India's InfestSnap (80 districts) run similar surveillance.

Claims that would be too strong: "first", "only", "predicts outbreaks", "detects any crop
disease", "replaces the extension officer", "real-time spread prediction", or presenting a
district map of self-selected reports as true disease prevalence.

What can honestly be said:

1. **The warning reaches the farmer, not just the buyer.** The best-known district-level product
   sells signals to agribusiness; national systems mostly brief extension staff and policy
   makers. Fieldline's alert is written for the farmer in the district.
2. **No account and almost no data.** Crop, disease, district, date. The photo is stripped of
   metadata and never stored.
3. **The disease facts are sourced, not generated.** Host crops, spread risk and actions come
   from a fixed table with named public sources; the model only names the likely disease and its
   confidence, so it cannot invent a host crop or a spread speed.
4. **It says "not sure" on purpose.** An unclear photo or a healthy leaf gets a retake-or-ask
   message, not a forced diagnosis.
5. **An alert needs three separate reports in seven days and is marked unconfirmed**, which is a
   deliberately conservative bar for a demo built on volunteer reports.

## The evidence page, in one paragraph

The numbers the project publishes are computed, not written: `evidence/accuracy.mjs` reads the
prompt, the JSON schema and the model names out of `worker.js` and scores labelled photos, and the
site renders `evidence/accuracy-heldout.json`, the file behind every figure on the Evidence page.
Two runs are published, on two different sets of 48 photos, never mixed. The first run, on the first
set: 22 of 36 diseased leaves named correctly (61.1%) and 11 of 12 healthy leaves refused (91.7%),
below the 70% bar written down in `evidence/accuracy-preregistration.md` before it. The revised
prompt was written against that set, so its figure is not held out and is not used as one. The
revised run, on a second set of 48 photos that the revised prompt was never written against: 28 of
36 (77.8%) and 12 of 12 healthy refused (100%). The confidence band is the useful part: on the
published run high was right 14 times out of 15 and medium 14 out of 21, which is why the report
says "ask an officer" at medium.

## Business, on the page

The farmer pays nothing and gives no name. Dealers, cooperatives and extension programmes pay for a
district feed. The site states the path (one governorate, one crop, one cooperative) and the two
things that would kill it.

## Files

- `worker.js` — the Cloudflare Worker (diagnosis endpoint, reference table, metadata stripping).
- `analysis.js` — the single switch between live analysis and labelled demo output.
- `wrangler.toml` — deploy config for the Worker (name `fieldline-ai`).
- `test-local.mjs` — local test with a stubbed model; also proves EXIF stripping (`node test-local.mjs <photo.jpg>`).
- `test-live.mjs` — runs a folder of photos against a deployed Worker (`node test-live.mjs <worker-url> <photo-dir>`).
- `test-results-2026-12-20.md` — what the real model returned for five public photos.
- `i18n.js` — every user-facing string, in English and Arabic, plus the RTL switch.
- `reference.js` — the nine-disease table the site attaches to a result. The model picks the row; the row itself is never written by the model.
- `evidence/accuracy.mjs` — the accuracy test; it reads the prompt and schema out of `worker.js`.
- `evidence/fetch-photos.mjs` — downloads the exact photos the runs used, by file name.
- `evidence/accuracy-preregistration.md` — the bar, written before the run.
- `evidence/accuracy-heldout.json` — the measured result the site renders.

## The site

Open `index.html` with any static server (or the repo's GitHub Pages later). It is one page with
hash routes: `#home`, `#check`, `#result`, `#district`, `#how`, `#about`.

- The header carries a `LIVE` badge while `ANALYSIS.endpoint` is set, and a `DEMO MODE` badge when
  it is empty. Demo results open with a demo banner and any shared summary from them is marked as
  demo output; live results are not.
- The district rule lives in one function, `splitReports()`: clusters need three reports of the
  same disease in one district inside seven days; single reports are shown separately and are
  explicitly not alerts.
- The recency filter changes what is displayed, never the alert threshold.

## Accuracy set

`test/` work uses 27 labelled leaf photos from the public PlantVillage dataset (3 each for tomato
late blight, tomato early blight, tomato Septoria leaf spot, tomato healthy, potato late blight,
potato early blight, grape black rot, maize northern leaf blight, maize common rust). Run
`node test-live.mjs <worker-url> <photo-dir>` once the live path is switched on.

## Deploying

The live analysis is one extra route on the existing `baraka-ai` Worker. It reuses the Gemini
secret that Worker already holds, so no key is copied anywhere. `deploy/README.md` has the exact
commands; in short: read the live Worker, run `node deploy/patch-worker.mjs`, `node --check` the
patched file, deploy it with the same name and compatibility date, then test Baraka's own endpoint
first and `/fieldline/api/health` second. `deploy/route.js` also strips EXIF, GPS and text chunks
from the photo before it goes to the model, which is what the How it works page promises.

The key lives only as a Worker secret. It is never in this repo, never in the page, and never in
a request the browser can see.
