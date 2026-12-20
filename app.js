import { ANALYSIS, DEMO_LABEL, analyseLeaf } from "./analysis.js";

/* ---- sample data: every row is invented for the demo ---- */
const SAMPLE_REPORTS = [
  { district: "Beheira",  crop: "tomato", disease: "Late blight",        date: "2026-12-18", sample: true },
  { district: "Beheira",  crop: "potato", disease: "Late blight",        date: "2026-12-19", sample: true },
  { district: "Beheira",  crop: "tomato", disease: "Late blight",        date: "2026-12-20", sample: true },
  { district: "Sharqia",  crop: "wheat",  disease: "Leaf rust (brown rust)", date: "2026-12-19", sample: true },
  { district: "Sharqia",  crop: "wheat",  disease: "Leaf rust (brown rust)", date: "2026-12-20", sample: true },
  { district: "Minya",    crop: "tomato", disease: "Early blight",       date: "2026-12-17", sample: true },
  { district: "Minya",    crop: "tomato", disease: "Early blight",       date: "2026-12-19", sample: true },
  { district: "Minya",    crop: "potato", disease: "Early blight",       date: "2026-12-20", sample: true },
  { district: "Fayoum",   crop: "grape",  disease: "Black rot (grape)",  date: "2026-12-18", sample: true },
  { district: "Dakahlia", crop: "maize",  disease: "Northern corn leaf blight", date: "2026-12-20", sample: true }
];

const SOURCES = [
  ["Late blight", "Penn State Extension, Tomato/Potato Late Blight in the Home Garden"],
  ["Early blight", "Penn State Extension, Diagnosing Common Problems in the Vegetable Garden"],
  ["Septoria leaf spot", "Penn State Extension, Tomato Diseases and Disorders in the Home Garden"],
  ["Leaf rust (brown rust)", "CIMMYT RustTracker; USDA-ARS, Tracking wheat rust on a continental scale"],
  ["Stem rust", "CIMMYT RustTracker"],
  ["Bacterial blight (rice)", "IRRI Rice Doctor"],
  ["Black rot (grape)", "Penn State Extension, Grape Disease — Black Rot"],
  ["Northern corn leaf blight", "Purdue Extension, Pest & Crop Newsletter"],
  ["Downy mildew (cucurbits)", "Penn State Extension, Cucurbit Downy Mildew updates"]
];

const REPORTS_KEY = "fieldline.demo.reports";
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

function loadReports() {
  try {
    const saved = JSON.parse(localStorage.getItem(REPORTS_KEY) || "[]");
    return SAMPLE_REPORTS.concat(Array.isArray(saved) ? saved : []);
  } catch (e) {
    return SAMPLE_REPORTS.slice();
  }
}
function saveReport(report) {
  try {
    const saved = JSON.parse(localStorage.getItem(REPORTS_KEY) || "[]");
    saved.push(report);
    localStorage.setItem(REPORTS_KEY, JSON.stringify(saved));
  } catch (e) { /* storage may be blocked; the board still shows sample data */ }
}

/* ---- district rule: 3+ same disease in one district within 7 days ---- */
function alertsFor(reports) {
  const now = Date.parse("2026-12-20T00:00:00Z");
  const groups = new Map();
  for (const r of reports) {
    if (!r.disease) continue;
    const t = Date.parse(r.date + "T00:00:00Z");
    if (!(now - t <= WEEK_MS && now - t >= 0)) continue;
    const key = r.district + "|" + r.disease;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }
  const alerts = [];
  for (const [key, rows] of groups) {
    if (rows.length < 3) continue;
    const [district, disease] = key.split("|");
    alerts.push({ district, disease, count: rows.length, latest: rows[rows.length - 1].date });
  }
  return alerts.sort((a, b) => b.count - a.count);
}

/* ---- rendering ---- */
const views = ["home", "check", "result", "district", "how", "about"];

function showView() {
  const id = (location.hash || "#home").replace("#", "");
  const target = views.includes(id) ? id : "home";
  for (const v of views) document.getElementById(v).hidden = v !== target;
  if (target === "district") renderDistrict();
  window.scrollTo({ top: 0 });
}

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}

function renderResult(data) {
  const body = document.getElementById("resultBody");
  const banner = document.getElementById("demoBanner");
  body.innerHTML = "";
  banner.hidden = !data.demo;
  if (data.demo) banner.textContent = DEMO_LABEL;

  const head = el("div", "result-head");
  if (data.status === "not_sure") {
    head.appendChild(el("span", "disease", "Not sure from this photo"));
  } else {
    head.appendChild(el("span", "disease", data.disease || "Unnamed problem"));
    const band = el("span", "band " + (data.confidence_band || "low"), (data.confidence_band || "low") + " confidence");
    head.appendChild(band);
  }
  body.appendChild(head);

  if (data.confidence_reason) body.appendChild(el("p", "evidence", data.confidence_reason));
  if (Array.isArray(data.visual_evidence) && data.visual_evidence.length) {
    body.appendChild(el("p", "evidence", "What the model says it saw: " + data.visual_evidence.join(", ")));
  }

  if (data.reference) {
    const facts = el("div", "facts");
    const dl = el("dl");
    const add = (k, v) => { dl.appendChild(el("dt", null, k)); dl.appendChild(el("dd", null, v)); };
    add("Host crops", data.reference.host_crops.join(", "));
    add("Spread risk", data.reference.spread_risk);
    add("Spread", data.reference.spread_note);
    add("Source", data.reference.source);
    facts.appendChild(dl);
    facts.appendChild(el("p", "source", "General information about this disease from the named source, not read from your photo."));
    body.appendChild(facts);
  }

  const list = el("ol", "actions");
  for (const a of data.actions || []) {
    const li = el("li");
    li.appendChild(el("strong", null, a.title));
    li.appendChild(document.createTextNode(a.detail));
    list.appendChild(li);
  }
  body.appendChild(list);

  for (const n of data.notices || []) body.appendChild(el("p", "note", n));

  document.getElementById("reportBtn").dataset.disease =
    data.status === "diagnosis" ? (data.reference ? data.reference.name : data.disease) : "";
  document.getElementById("reportNote").hidden = true;
}

function renderDistrict() {
  const reports = loadReports();
  const alerts = alertsFor(reports);
  const list = document.getElementById("alertList");
  list.innerHTML = "";
  if (!alerts.length) {
    list.appendChild(el("p", "note", "No district has three reports of the same disease in the last seven days."));
  }
  for (const a of alerts) {
    const card = el("div", "alert");
    card.appendChild(el("span", "tag", "Unconfirmed alert"));
    card.appendChild(el("h3", null, a.disease + " in " + a.district));
    card.appendChild(el("p", null,
      a.count + " reports in the last seven days. Latest report " + a.latest +
      ". This is a signal to look, not a confirmed outbreak."));
    card.appendChild(el("p", "sample-badge", "Sample data: built from invented demo reports."));
    list.appendChild(card);
  }

  const tbody = document.querySelector("#reportTable tbody");
  tbody.innerHTML = "";
  for (const r of reports.slice().sort((a, b) => (a.date < b.date ? 1 : -1))) {
    const tr = document.createElement("tr");
    for (const value of [r.district, r.crop || "—", r.disease || "not sure", r.date, r.sample ? "sample" : "your report"]) {
      tr.appendChild(el("td", null, value));
    }
    tbody.appendChild(tr);
  }
}

/* ---- wiring ---- */
document.getElementById("modeBadge").textContent = ANALYSIS.endpoint ? "Live analysis" : "Demo mode";
document.getElementById("homeDemoNote").textContent = ANALYSIS.endpoint
  ? "Analysis is live."
  : "This build runs on demo output: the analysis switch is off, so every result you see here is a stored sample, clearly labelled.";

const sourceList = document.getElementById("sourceList");
for (const [name, source] of SOURCES) {
  const li = document.createElement("li");
  li.appendChild(el("strong", null, name + ": "));
  li.appendChild(document.createTextNode(source));
  sourceList.appendChild(li);
}

document.getElementById("checkForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const photo = document.getElementById("photo").files[0];
  const district = document.getElementById("district").value;
  const crop = document.getElementById("crop").value.trim();
  const btn = document.getElementById("analyseBtn");
  if (!photo && ANALYSIS.endpoint) {
    alert("Choose a photo first.");
    return;
  }
  if (!district) {
    alert("Choose your district so the report can be counted.");
    return;
  }
  btn.disabled = true;
  btn.textContent = "Analysing…";
  try {
    const result = photo
      ? await analyseLeaf(photo)
      : { ...(await analyseLeaf(new Blob([], { type: "image/jpeg" }))), demo: true };
    result.crop = result.crop || crop;
    window.__lastResult = { ...result, district, crop };
    renderResult(window.__lastResult);
    location.hash = "#result";
  } catch (err) {
    alert("Could not analyse that photo. Try again, or use a smaller JPEG.");
  } finally {
    btn.disabled = false;
    btn.textContent = "Analyse the photo";
  }
});

document.getElementById("reportBtn").addEventListener("click", () => {
  const last = window.__lastResult;
  const note = document.getElementById("reportNote");
  note.hidden = false;
  if (!last) {
    note.textContent = "Check a leaf first.";
    return;
  }
  const disease = last.status === "diagnosis" ? (last.reference ? last.reference.name : last.disease) : "";
  saveReport({
    district: last.district,
    crop: last.crop || "—",
    disease: disease,
    date: "2026-12-20",
    sample: Boolean(last.demo)
  });
  note.textContent = last.demo
    ? "Added to the demo board as a sample report. It is counted like a real one only to show how the rule works."
    : "Added to the district board as an unconfirmed report.";
});

window.addEventListener("hashchange", showView);
showView();
