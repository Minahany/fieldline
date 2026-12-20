import { ANALYSIS, DEMO_LABEL, analyseLeaf } from "./analysis.js";

const SAMPLE_REPORTS = [
  { district: "Beheira",  crop: "tomato", disease: "Late blight",               date: "2026-12-18", sample: true },
  { district: "Beheira",  crop: "potato", disease: "Late blight",               date: "2026-12-19", sample: true },
  { district: "Beheira",  crop: "tomato", disease: "Late blight",               date: "2026-12-20", sample: true },
  { district: "Sharqia",  crop: "wheat",  disease: "Leaf rust (brown rust)",     date: "2026-12-19", sample: true },
  { district: "Sharqia",  crop: "wheat",  disease: "Leaf rust (brown rust)",     date: "2026-12-20", sample: true },
  { district: "Minya",    crop: "tomato", disease: "Early blight",              date: "2026-12-17", sample: true },
  { district: "Minya",    crop: "tomato", disease: "Early blight",              date: "2026-12-19", sample: true },
  { district: "Minya",    crop: "potato", disease: "Early blight",              date: "2026-12-20", sample: true },
  { district: "Fayoum",   crop: "grape",  disease: "Black rot (grape)",         date: "2026-12-18", sample: true },
  { district: "Dakahlia", crop: "maize",  disease: "Northern corn leaf blight", date: "2026-12-20", sample: true },
  { district: "Sohag",    crop: "cucumber", disease: "Downy mildew (cucurbits)", date: "2026-12-09", sample: true }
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

const TODAY = "2026-12-20";
const DAY = 24 * 60 * 60 * 1000;
const REPORTS_KEY = "fieldline.demo.reports";
const ALERT_WINDOW_DAYS = 7;

function loadReports() {
  let saved = [];
  try { saved = JSON.parse(localStorage.getItem(REPORTS_KEY) || "[]"); } catch (e) { saved = []; }
  return SAMPLE_REPORTS.concat(Array.isArray(saved) ? saved : []);
}
function saveReport(report) {
  try {
    const saved = JSON.parse(localStorage.getItem(REPORTS_KEY) || "[]");
    saved.push(report);
    localStorage.setItem(REPORTS_KEY, JSON.stringify(saved));
  } catch (e) { /* storage blocked: the board still shows sample data */ }
}

function daysAgo(dateStr) {
  return (Date.parse(TODAY + "T00:00:00Z") - Date.parse(dateStr + "T00:00:00Z")) / DAY;
}
function splitReports(reports, windowDays) {
  const inWindow = reports.filter((r) => {
    const age = daysAgo(r.date);
    return age >= 0 && age <= windowDays;
  });
  const groups = new Map();
  for (const r of inWindow) {
    if (!r.disease || daysAgo(r.date) > ALERT_WINDOW_DAYS) continue;
    const key = r.district + "|" + r.disease;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }
  const clusters = [];
  const clusteredKeys = new Set();
  for (const [key, rows] of groups) {
    if (rows.length < 3) continue;
    clusteredKeys.add(key);
    const parts = key.split("|");
    clusters.push({ district: parts[0], disease: parts[1], count: rows.length, latest: rows[rows.length - 1].date });
  }
  const singles = inWindow.filter((r) => !clusteredKeys.has(r.district + "|" + (r.disease || "")));
  return { inWindow, clusters: clusters.sort((a, b) => b.count - a.count), singles };
}

async function checkPhotoQuality(file) {
  const reasons = [];
  let bitmap;
  try { bitmap = await createImageBitmap(file); }
  catch (e) { return { reasons: ["This file could not be read as an image. Try a JPEG photo."] }; }
  if (Math.max(bitmap.width, bitmap.height) < 700) {
    reasons.push("The photo is small (" + bitmap.width + "×" + bitmap.height + "). Move closer, or use a higher resolution.");
  }
  const w = 160;
  const h = Math.max(1, Math.round((bitmap.height / bitmap.width) * w));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(bitmap, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  const gray = new Float32Array(w * h);
  let sum = 0;
  for (let i = 0; i < w * h; i++) {
    const v = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
    gray[i] = v;
    sum += v;
  }
  const brightness = sum / (w * h);
  if (brightness < 45) reasons.push("The photo looks too dark. Take it in daylight, not in shade or at night.");
  if (brightness > 225) reasons.push("The photo looks overexposed, or mostly white or sky.");
  let lap = 0;
  let n = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      lap += Math.abs(4 * gray[i] - gray[i - 1] - gray[i + 1] - gray[i - w] - gray[i + w]);
      n++;
    }
  }
  const sharpness = n ? lap / n : 0;
  if (sharpness < 6) {
    reasons.push("The photo looks soft or out of focus. Hold the phone steady and tap the screen on the leaf before shooting.");
  }
  return { reasons };
}

const views = ["home", "check", "result", "district", "how", "about"];

function showView() {
  const id = (location.hash || "#home").replace("#", "");
  const target = views.includes(id) ? id : "home";
  for (const v of views) {
    const section = document.getElementById(v);
    if (!section) continue;
    if (v === target) { section.hidden = false; section.removeAttribute("hidden"); }
    else { section.hidden = true; section.setAttribute("hidden", ""); }
  }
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
  if (data.demo) {
    banner.textContent = data.photoAnalysed === false
      ? "Demo output: no photo was analysed. This is a stored sample result, shown so the flow can be seen."
      : DEMO_LABEL;
  }

  const fromPhoto = el("section", "block from-photo");
  fromPhoto.setAttribute("aria-labelledby", "fromPhotoHeading");
  const eyebrow = el("h2", "eyebrow", "From your photo");
  eyebrow.id = "fromPhotoHeading";
  fromPhoto.appendChild(eyebrow);

  const head = el("div", "result-head");
  if (data.status === "not_sure") {
    head.appendChild(el("h3", "disease", "Not sure from this photo"));
  } else {
    head.appendChild(el("h3", "disease", data.disease || "Unnamed problem"));
  }
  fromPhoto.appendChild(head);

  const estimate = data.status === "not_sure"
    ? "The photo was not clear enough to name a problem. This is not a diagnosis."
    : "Estimated: " + (data.confidence_band || "low") + ". An estimate from one photo, not a confirmed diagnosis.";
  fromPhoto.appendChild(el("p", "estimate", estimate));
  if (data.confidence_reason) fromPhoto.appendChild(el("p", "evidence", data.confidence_reason));
  if (Array.isArray(data.visual_evidence) && data.visual_evidence.length) {
    fromPhoto.appendChild(el("p", "evidence", "What the model saw: " + data.visual_evidence.join(", ")));
  }
  body.appendChild(fromPhoto);

  const general = el("section", "block general-info");
  general.setAttribute("aria-labelledby", "generalHeading");
  const generalHeading = el("h2", "eyebrow", "General information, not from your photo");
  generalHeading.id = "generalHeading";
  general.appendChild(generalHeading);
  if (data.reference) {
    const dl = el("dl");
    const add = (k, v) => { dl.appendChild(el("dt", null, k)); dl.appendChild(el("dd", null, v)); };
    add("Crops this hits", data.reference.host_crops.join(", "));
    add("Spread risk", data.reference.spread_risk);
    add("How it spreads", data.reference.spread_note);
    add("Source", data.reference.source);
    general.appendChild(dl);
  } else {
    general.appendChild(el("p", "note", "This problem is not in our reference table, so the steps below are general."));
  }

  general.appendChild(el("h3", "block-title", data.status === "not_sure" ? "What to do next" : "General steps for this problem"));
  const list = el("ol", "actions");
  for (const action of data.actions || []) {
    const li = el("li");
    li.appendChild(el("strong", null, action.title));
    li.appendChild(document.createTextNode(action.detail));
    list.appendChild(li);
  }
  general.appendChild(list);

  const officer = el("div", "callout");
  officer.appendChild(el("p", null, "Before you buy any chemical, confirm the product and the dose with an extension officer."));
  const officerBtn = el("button", "btn", "Ask an extension officer");
  officerBtn.type = "button";
  officerBtn.addEventListener("click", shareSummary);
  officer.appendChild(officerBtn);
  general.appendChild(officer);
  body.appendChild(general);

  for (const note of data.notices || []) body.appendChild(el("p", "note", note));

  document.getElementById("reportNote").hidden = true;
  document.getElementById("shareNote").hidden = true;
}

function renderDistrict() {
  const windowDays = Number((document.getElementById("recency") || {}).value || 14);
  const split = splitReports(loadReports(), windowDays);

  const clusterBox = document.getElementById("alertList");
  clusterBox.innerHTML = "";
  if (!split.clusters.length) {
    const empty = el("div", "empty-state");
    empty.appendChild(el("h3", null, "No district has three reports yet"));
    empty.appendChild(el("p", null, "The board fills up when three farmers in the same district report the same problem inside a week. Two reports are shown below as single reports, and a single report is never an alert."));
    clusterBox.appendChild(empty);
  }
  for (const c of split.clusters) {
    const card = el("div", "alert");
    card.appendChild(el("span", "tag", "Unconfirmed district cluster"));
    card.appendChild(el("h3", null, c.disease + " in " + c.district));
    card.appendChild(el("p", null, c.count + " separate reports in the last seven days. Latest report " + c.latest + ". This is a signal to go and look, not a confirmed outbreak."));
    card.appendChild(el("p", "sample-badge", "Sample data: built from invented demo reports."));
    clusterBox.appendChild(card);
  }

  const singleBox = document.getElementById("singleList");
  singleBox.innerHTML = "";
  if (!split.singles.length) singleBox.appendChild(el("p", "note", "No single reports in this period."));
  for (const r of split.singles) {
    const card = el("div", "single");
    card.appendChild(el("span", "tag", "Single report · not an alert"));
    card.appendChild(el("h3", null, (r.disease || "not sure") + " in " + r.district));
    card.appendChild(el("p", null, (r.crop || "crop not given") + " · " + r.date));
    singleBox.appendChild(card);
  }

  const tbody = document.querySelector("#reportTable tbody");
  tbody.innerHTML = "";
  for (const r of split.inWindow.slice().sort((a, b) => (a.date < b.date ? 1 : -1))) {
    const tr = document.createElement("tr");
    for (const value of [r.district, r.crop || "—", r.disease || "not sure", r.date, r.sample ? "sample" : "your report"]) {
      tr.appendChild(el("td", null, value));
    }
    tbody.appendChild(tr);
  }
}

async function shareSummary() {
  const last = window.__lastResult;
  const note = document.getElementById("shareNote");
  note.hidden = false;
  if (!last) { note.textContent = "Check a leaf first."; return; }
  const disease = last.status === "diagnosis" ? (last.reference ? last.reference.name : last.disease) : "not sure from the photo";
  const lines = [
    "Fieldline — leaf check summary" + (last.demo ? " (DEMO OUTPUT, not a live analysis)" : ""),
    "Crop: " + (last.crop || "not given"),
    "Likely problem: " + disease,
    "Confidence: " + (last.confidence_band || "low"),
    "District: " + (last.district || "not given"),
    "Date: " + TODAY,
    "",
    "Suggested steps:",
    ...(last.actions || []).map((a, i) => (i + 1) + ". " + a.title + " — " + a.detail),
    "",
    "General information from " + (last.reference ? last.reference.source : "public extension sources") + ", not read from the photo.",
    "Any chemical treatment must be confirmed with a local extension officer."
  ];
  const text = lines.join("\n");
  const photo = window.__lastPhoto;
  try {
    if (navigator.share) {
      const payload = { title: "Fieldline summary", text: text };
      if (photo) {
        const file = new File([photo], "leaf.jpg", { type: photo.type || "image/jpeg" });
        if (navigator.canShare && navigator.canShare({ files: [file] })) payload.files = [file];
      }
      await navigator.share(payload);
      note.textContent = "Shared from your device. Nothing left the device until you tapped share.";
      return;
    }
  } catch (e) { /* cancelled or failed: fall through to saving the text */ }
  const blob = new Blob([text], { type: "text/plain" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "fieldline-summary.txt";
  link.click();
  note.textContent = "Saved fieldline-summary.txt on your device. The photo stays with you; add it yourself if you want to send it.";
}

document.getElementById("modeBadge").textContent = ANALYSIS.endpoint ? "Live analysis" : "Demo mode";
document.getElementById("homeDemoNote").textContent = ANALYSIS.endpoint
  ? "Analysis is live."
  : "This build runs on demo output: the analysis switch is off, so every result you see here is a stored sample, clearly labelled.";

const sourceList = document.getElementById("sourceList");
for (const s of SOURCES) {
  const li = document.createElement("li");
  li.appendChild(el("strong", null, s[0] + ": "));
  li.appendChild(document.createTextNode(s[1]));
  sourceList.appendChild(li);
}

const qualityPanel = document.getElementById("qualityPanel");
const qualityReasons = document.getElementById("qualityReasons");
let pendingForce = false;

async function runAnalysis(photo, district, crop) {
  const btn = document.getElementById("analyseBtn");
  btn.disabled = true;
  btn.textContent = "Analysing…";
  try {
    const result = await analyseLeaf(photo || new Blob([], { type: "image/jpeg" }));
    result.crop = result.crop || crop;
    result.photoAnalysed = Boolean(photo);
    window.__lastPhoto = photo || null;
    window.__lastResult = { ...result, district, crop };
    renderResult(window.__lastResult);
    location.hash = "#result";
  } catch (err) {
    alert(ANALYSIS.endpoint
      ? "Could not reach the analysis service. Check your connection and try again; your photo was not stored."
      : "Could not read that photo. Try a different JPEG.");
  } finally {
    btn.disabled = false;
    btn.textContent = "Analyse";
  }
}

document.getElementById("checkForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const photo = document.getElementById("photo").files[0];
  const district = document.getElementById("districtSelect").value;
  const crop = document.getElementById("crop").value.trim();
  if (!district) { alert("Choose your district so the report can be counted."); return; }
  if (!photo && ANALYSIS.endpoint) { alert("Choose a photo first."); return; }
  if (photo && !pendingForce) {
    const quality = await checkPhotoQuality(photo);
    if (quality.reasons.length) {
      qualityReasons.innerHTML = "";
      for (const reason of quality.reasons) qualityReasons.appendChild(el("li", null, reason));
      qualityPanel.hidden = false;
      qualityPanel.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
  }
  qualityPanel.hidden = true;
  pendingForce = false;
  await runAnalysis(photo, district, crop);
});

document.getElementById("retakeBtn").addEventListener("click", () => {
  qualityPanel.hidden = true;
  document.getElementById("photo").value = "";
  document.getElementById("photo").focus();
});

document.getElementById("forceBtn").addEventListener("click", () => {
  pendingForce = true;
  qualityPanel.hidden = true;
  document.getElementById("checkForm").requestSubmit();
});

document.getElementById("recency").addEventListener("change", renderDistrict);

document.getElementById("reportBtn").addEventListener("click", () => {
  const last = window.__lastResult;
  const note = document.getElementById("reportNote");
  note.hidden = false;
  if (!last) { note.textContent = "Check a leaf first."; return; }
  const disease = last.status === "diagnosis" ? (last.reference ? last.reference.name : last.disease) : "";
  saveReport({ district: last.district, crop: last.crop || "—", disease: disease, date: TODAY, sample: Boolean(last.demo) });
  note.textContent = last.demo
    ? "Added to the demo board as a sample report. It is counted like a real one only to show how the rule works."
    : "Added to the district board as an unconfirmed report.";
});

document.getElementById("shareBtn").addEventListener("click", shareSummary);
window.addEventListener("hashchange", showView);
showView();
