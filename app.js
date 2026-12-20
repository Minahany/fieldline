import { ANALYSIS, DEMO_LABEL, SAMPLE_RESULT, analyseLeaf } from "./analysis.js?v=20261220y";
import { t, getLang, setLanguage, savedLanguage, districtName, diseaseName, cropList, riskName } from "./i18n.js?v=20261220y";

const SAMPLE_REPORTS = [
  { district: "Beheira",  crop: "tomato", disease: "Late blight",                date: "2026-12-18", sample: true },
  { district: "Beheira",  crop: "potato", disease: "Late blight",                date: "2026-12-19", sample: true },
  { district: "Beheira",  crop: "tomato", disease: "Late blight",                date: "2026-12-20", sample: true },
  { district: "Sharqia",  crop: "wheat",  disease: "Leaf rust (brown rust)",      date: "2026-12-19", sample: true },
  { district: "Sharqia",  crop: "wheat",  disease: "Leaf rust (brown rust)",      date: "2026-12-20", sample: true },
  { district: "Minya",    crop: "tomato", disease: "Early blight",               date: "2026-12-17", sample: true },
  { district: "Minya",    crop: "tomato", disease: "Early blight",               date: "2026-12-19", sample: true },
  { district: "Minya",    crop: "potato", disease: "Early blight",               date: "2026-12-20", sample: true },
  { district: "Fayoum",   crop: "grape",  disease: "Black rot (grape)",          date: "2026-12-18", sample: true },
  { district: "Dakahlia", crop: "maize",  disease: "Northern corn leaf blight",  date: "2026-12-20", sample: true },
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
  catch (e) { return { reasons: [getLang() === "ar" ? "هذا الملف ليس صورة يمكن قراءتها. جرّب صورة JPEG." : "This file could not be read as an image. Try a JPEG photo."] }; }
  if (Math.max(bitmap.width, bitmap.height) < 700) {
    reasons.push((getLang() === "ar" ? "الصورة صغيرة (" : "The photo is small (") + bitmap.width + "×" + bitmap.height + (getLang() === "ar" ? "). اقرب شوية أو استخدم دقة أعلى." : "). Move closer, or use a higher resolution."));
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
  if (brightness < 45) reasons.push(getLang() === "ar" ? "الصورة مظلمة. صوّرها في نور النهار." : "The photo looks too dark. Take it in daylight.");
  if (brightness > 225) reasons.push(getLang() === "ar" ? "الصورة فاتحة زيادة، أو أغلبها سما." : "The photo looks overexposed, or mostly white or sky.");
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
  if (sharpness < 6) reasons.push(getLang() === "ar" ? "الصورة غير واضحة. ثبّت الهاتف واضغط على الورقة قبل التصوير." : "The photo looks soft or out of focus. Hold the phone steady and tap the screen on the leaf before shooting.");
  return { reasons };
}

const views = ["home", "check", "result", "district", "evidence", "business", "how", "about"];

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
  if (target === "evidence") renderEvidence();
  window.scrollTo({ top: 0 });
}

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}

function lang() { return getLang(); }

function renderResult(data) {
  const body = document.getElementById("resultBody");
  const banner = document.getElementById("demoBanner");
  body.innerHTML = "";
  banner.hidden = !data.demo;
  if (data.demo) banner.textContent = data.demoBusy ? t("busy_note") : (data.photoAnalysed === false ? t("demo_no_photo") : (t("demo_label") || DEMO_LABEL));

  const fromPhoto = el("section", "block from-photo");
  fromPhoto.setAttribute("aria-labelledby", "fromPhotoHeading");
  const eyebrow = el("h2", "eyebrow", t("result_from_photo"));
  eyebrow.id = "fromPhotoHeading";
  fromPhoto.appendChild(eyebrow);

  const head = el("div", "result-head");
  if (data.status === "not_sure") head.appendChild(el("h3", "disease", t("result_not_sure")));
  else if (data.status === "outside_list") head.appendChild(el("h3", "disease", t("result_outside")));
  else {
    const nameShown = data.reference ? diseaseName(data.reference.name, lang()) : (data.disease || "—");
    const probable = data.confidence_band === "medium" && data.status === "diagnosis";
    head.appendChild(el("h3", "disease", (probable ? t("result_probable") : "") + nameShown));
  }
  fromPhoto.appendChild(head);

  const bandNames = { high: { en: "high", ar: "عالي" }, medium: { en: "medium", ar: "متوسط" }, low: { en: "low", ar: "منخفض" } };
  const band = (bandNames[data.confidence_band] || bandNames.low)[lang()];
  const estimate = data.status === "not_sure"
    ? t("result_not_sure_note")
    : data.status === "outside_list"
      ? t("result_outside_note")
      : data.confidence_band === "medium"
        ? t("estimate") + ": " + band + ". " + t("estimate_medium")
        : t("estimate") + ": " + band + ". " + t("estimate_note");
  fromPhoto.appendChild(el("p", "estimate", estimate));
  const ar = lang() === "ar" ? data.ar || null : null;
  const refAr = lang() === "ar" ? ((ar && ar.reference) || (data.reference && data.reference.ar) || null) : null;
  const reason = (ar && ar.confidence_reason) || data.confidence_reason;
  const seen = (ar && ar.visual_evidence) || data.visual_evidence;
  if (reason) fromPhoto.appendChild(el("p", "evidence", reason));
  const LOW_TRUST = ["septoria leaf spot", "early blight"];
  const namedDisease = String((data.reference && data.reference.name) || data.disease || "").toLowerCase();
  if (data.status === "diagnosis" && LOW_TRUST.some((d) => namedDisease === d)) {
    fromPhoto.appendChild(el("p", "note warn", t("low_trust_note")));
  }
  if (data.runner_up && data.runner_up !== "none" && data.status === "diagnosis") {
    fromPhoto.appendChild(el("p", "evidence", t("result_runner_up") + " " + data.runner_up + "."));
  }
  if (Array.isArray(seen) && seen.length) {
    fromPhoto.appendChild(el("p", "evidence", t("model_saw") + ": " + seen.join(", ")));
  }
  body.appendChild(fromPhoto);

  const general = el("section", "block general-info");
  const generalHeading = el("h2", "eyebrow", t("result_general"));
  general.appendChild(generalHeading);
  if (data.reference) {
    const dl = el("dl");
    const add = (k, v) => { dl.appendChild(el("dt", null, k)); dl.appendChild(el("dd", null, v)); };
    add(t("crops_hits"), cropList(data.reference.host_crops, lang()));
    add(t("spread_risk"), riskName(data.reference.spread_risk, lang()));
    add(t("how_spreads"), (refAr && refAr.spreadNote) || (ar && ar.reference && ar.reference.spread_note) || data.reference.spread_note);
    add(t("source"), data.reference.source);
    general.appendChild(dl);
  } else if (data.status === "outside_list") {
    general.appendChild(el("p", "note", t("not_in_table")));
  }

  general.appendChild(el("h3", "block-title", data.status === "not_sure" || data.status === "outside_list" ? t("result_actions_next") : t("result_actions")));
  const list = el("ol", "actions");
  const actions = (refAr && refAr.actions) || (ar && ar.actions) || data.actions || [];
  for (const action of actions) {
    const li = el("li");
    li.appendChild(el("strong", null, action.title));
    li.appendChild(document.createTextNode(" " + action.detail));
    list.appendChild(li);
  }
  general.appendChild(list);

  const officer = el("div", "callout");
  officer.appendChild(el("p", null, t("result_officer")));
  const officerBtn = el("button", "btn", t("result_officer_btn"));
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
    empty.appendChild(el("h3", null, t("empty_clusters_h")));
    empty.appendChild(el("p", null, t("empty_clusters")));
    clusterBox.appendChild(empty);
  }
  for (const c of split.clusters) {
    const card = el("div", "alert");
    card.appendChild(el("span", "tag", t("tag_cluster")));
    card.appendChild(el("h3", null, diseaseName(c.disease, lang()) + " — " + districtName(c.district, lang())));
    card.appendChild(el("p", null, c.count + " " + t("cluster_body") + " " + c.latest + ". " + t("cluster_note")));
    card.appendChild(el("p", "sample-badge", t("board_sample")));
    clusterBox.appendChild(card);
  }

  const singleBox = document.getElementById("singleList");
  singleBox.innerHTML = "";
  if (!split.singles.length) singleBox.appendChild(el("p", "note", t("no_singles")));
  for (const r of split.singles) {
    const card = el("div", "single");
    card.appendChild(el("span", "tag", t("tag_single")));
    card.appendChild(el("h3", null, diseaseName(r.disease || "not sure", lang()) + " — " + districtName(r.district, lang())));
    card.appendChild(el("p", null, (r.crop || "—") + " · " + r.date));
    singleBox.appendChild(card);
  }

  const tbody = document.querySelector("#reportTable tbody");
  tbody.innerHTML = "";
  for (const r of split.inWindow.slice().sort((a, b) => (a.date < b.date ? 1 : -1))) {
    const tr = document.createElement("tr");
    for (const value of [districtName(r.district, lang()), r.crop || "—", diseaseName(r.disease || "not sure", lang()), r.date, r.sample ? t("status_sample") : t("status_yours")]) {
      tr.appendChild(el("td", null, value));
    }
    tbody.appendChild(tr);
  }
}

function classLabel(cls, arabic) {
  const raw = String(cls);
  if (!arabic) return raw.replace(/___/g, " · ").replace(/_/g, " ");
  const parts = raw.split("___");
  const crop = parts[0] || "";
  const dis = String(parts[1] || "").replace(/_/g, " ");
  const disAr = dis.toLowerCase() === "healthy" ? "سليمة" : diseaseName(dis, "ar");
  return cropList([crop], "ar") + " · " + disAr;
}

let evidenceLoaded = false;
async function renderEvidence() {
  if (evidenceLoaded) return;
  const verdict = document.getElementById("evidenceVerdict");
  const tbody = document.querySelector("#evidenceTable tbody");
  const bandPanel = document.getElementById("bandPanel");
  const confusionPanel = document.getElementById("confusionPanel");
  try {
    const res = await fetch("evidence/accuracy-heldout.json", { cache: "no-store" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const data = await res.json();
    evidenceLoaded = true;
    const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);
    const d = data.diseased, h = data.healthy;
    const arabic = lang() === "ar";
    verdict.className = "verdict " + (d.percent >= 70 ? "pass" : "miss");
    verdict.textContent = arabic
      ? "من " + data.photos + " صورة: سمّى المرض صح في " + d.correct + " من " + d.n + " ورقة مريضة (" + d.percent + "٪)، وأعاد «غير متأكد» في " + h.correct + " من " + h.n + " ورقة سليمة (" + h.percent + "٪). الحد الذي حددناه قبل التشغيل كان ٧٠٪ للأوراق المريضة، فقد أُلغي هذا الادعاء من الموقع ويرى الناس الرقم كما هو."
      : "Across " + data.photos + " photos: the disease was named correctly on " + d.correct + " of " + d.n + " diseased leaves (" + d.percent + "%), and \"not sure\" came back on " + h.correct + " of " + h.n + " healthy leaves (" + h.percent + "%). The bar set before the run was 70% on diseased leaves, so the claim was dropped from this site and the number is published instead.";
    tbody.innerHTML = "";
    for (const row of data.by_class) {
      const tr = document.createElement("tr");
      const cls = classLabel(row.class, arabic);
      const clsCell = el("td", null, cls);
      const rawCls = String(row.class).toLowerCase();
      if (rawCls.includes("septoria") || rawCls.includes("early_blight") || rawCls.includes("early blight")) {
        tr.className = "unreliable";
        clsCell.appendChild(el("span", "tag", " " + t("evidence_row_tag")));
      }
      tr.appendChild(clsCell);
      tr.appendChild(el("td", null, String(row.n)));
      tr.appendChild(el("td", null, row.correct + " / " + row.n + " (" + row.percent + "%)"));
      tbody.appendChild(tr);
    }
    // What it confuses with what: computed here from the per-photo rows in the same JSON.
    const confusions = {};
    for (const row of data.rows || []) {
      if (row.verdict === "correct" || row.verdict === "error") continue;
      const said = row.status === "not_sure" ? (arabic ? "غير متأكد" : "not sure") : classLabel(row.disease || "—", arabic);
      const key = classLabel(row.expected, arabic) + " → " + said;
      confusions[key] = (confusions[key] || 0) + 1;
    }
    const top = Object.entries(confusions).sort((a, b) => b[1] - a[1]).slice(0, 5);
    confusionPanel.innerHTML = "";
    confusionPanel.appendChild(el("h3", null, arabic ? "أكثر الخلط: المتوقع ← ما قاله" : "The most common confusions: expected → what it said"));
    if (!top.length) {
      confusionPanel.appendChild(el("p", "note", arabic ? "لا أخطاء في هذه المجموعة." : "No misses in this set."));
    } else {
      for (const [key, count] of top) {
        const p = el("p", "band-row");
        p.appendChild(el("strong", null, key + " "));
        p.appendChild(document.createTextNode("— " + count + " " + (arabic ? (count === 1 ? "مرة" : "مرات") : count === 1 ? "time" : "times")));
        confusionPanel.appendChild(p);
      }
    }

    bandPanel.innerHTML = "";
    const bandLabel = { high: { en: "high", ar: "عالي" }, medium: { en: "medium", ar: "متوسط" }, low: { en: "low", ar: "منخفض" }, healthy: { en: "healthy leaf", ar: "ورقة سليمة" } };
    for (const [key, value] of Object.entries(data.by_confidence)) {
      const p = el("p", "band-row");
      p.appendChild(el("strong", null, (bandLabel[key] || { en: key, ar: key })[lang()] + ": "));
      p.appendChild(document.createTextNode(value.correct + " / " + value.n + " (" + pct(value.correct, value.n) + "%)"));
      bandPanel.appendChild(p);
    }
  } catch (err) {
    verdict.textContent = t("evidence_unavailable");
  }
}

async function shareSummary() {
  const last = window.__lastResult;
  const note = document.getElementById("shareNote");
  note.hidden = false;
  if (!last) { note.textContent = t("share_first"); return; }
  const arabic = getLang() === "ar";
  const diseaseRaw = last.status === "diagnosis" ? (last.reference ? last.reference.name : last.disease) : null;
  const sourceLine = last.reference ? last.reference.source : (arabic ? "مصادر إرشادية عامة" : "public extension sources");
  const steps = (last.actions || []).map((a, i) => (i + 1) + ". " + a.title + " — " + a.detail);
  const lines = arabic ? [
    "فيلدلاين — ملخص فحص ورقة" + (last.demo ? " (نتيجة تجريبية، وليست تحليلًا حقيقيًا)" : ""),
    "المحصول: " + (last.crop ? cropList([last.crop], "ar") : "غير محدد"),
    "الاحتمال الأكبر: " + (diseaseRaw ? diseaseName(diseaseRaw, "ar") : "غير متأكد من الصورة"),
    "درجة التقدير: " + riskName(last.confidence_band || "low", "ar"),
    "المركز: " + (last.district ? districtName(last.district, "ar") : "غير محدد"),
    "التاريخ: " + TODAY,
    "",
    "خطوات مقترحة:",
    ...steps,
    "",
    "معلومات عامة من " + sourceLine + "، غير مقروءة من الصورة.",
    "أي علاج كيميائي لازم يتأكد مع مرشد الإرشاد الزراعي في منطقتك."
  ] : [
    "Fieldline — leaf check summary" + (last.demo ? " (DEMO OUTPUT, not a live analysis)" : ""),
    "Crop: " + (last.crop || "not given"),
    "Likely problem: " + (diseaseRaw || "not sure from the photo"),
    "Confidence: " + (last.confidence_band || "low"),
    "District: " + (last.district || "not given"),
    "Date: " + TODAY,
    "",
    "Suggested steps:",
    ...steps,
    "",
    "General information from " + sourceLine + ", not read from the photo.",
    "Any chemical treatment must be confirmed with a local extension officer."
  ];
  const text = lines.join("\n");
  const photo = window.__lastPhoto;
  try {
    if (navigator.share) {
      const payload = { title: arabic ? "ملخص فيلدلاين" : "Fieldline summary", text: text };
      if (photo) {
        const file = new File([photo], "leaf.jpg", { type: photo.type || "image/jpeg" });
        if (navigator.canShare && navigator.canShare({ files: [file] })) payload.files = [file];
      }
      await navigator.share(payload);
      note.textContent = getLang() === "ar" ? "تمت المشاركة من جهازك. لم يغادر شيء الجهاز حتى ضغطت مشاركة." : "Shared from your device. Nothing left the device until you tapped share.";
      return;
    }
  } catch (e) { /* cancelled or failed: fall through to saving the text */ }
  const blob = new Blob([text], { type: "text/plain" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "fieldline-summary.txt";
  link.click();
  note.textContent = getLang() === "ar" ? "حُفظ fieldline-summary.txt على جهازك. وتبقى الصورة معك." : "Saved fieldline-summary.txt on your device. The photo stays with you.";
}

function showSample() {
  const sample = { ...SAMPLE_RESULT, demo: true, photoAnalysed: false, district: "Beheira", crop: "tomato" };
  window.__lastPhoto = null;
  window.__lastResult = sample;
  renderResult(sample);
  location.hash = "#result";
}

const qualityPanel = document.getElementById("qualityPanel");
const qualityReasons = document.getElementById("qualityReasons");
let pendingForce = false;

async function runAnalysis(photo, district, crop) {
  const btn = document.getElementById("analyseBtn");
  if (window.hideCheckError) window.hideCheckError();
  window.__lastAttempt = { photo, district, crop };
  btn.disabled = true;
  const label = btn.textContent;
  btn.textContent = getLang() === "ar" ? "جارٍ التحليل…" : "Analysing…";
  try {
    const result = await analyseLeaf(photo || new Blob([], { type: "image/jpeg" }));
    result.crop = result.crop || crop;
    result.photoAnalysed = Boolean(photo);
    window.__lastPhoto = photo || null;
    window.__lastResult = { ...result, district, crop };
    renderResult(window.__lastResult);
    location.hash = "#result";
  } catch (err) {
    const message = String((err && err.message) || "");
    window.showCheckError(/read|decode|image|blob/i.test(message) ? t("read_fail") : t("check_err_analysis"));
  } finally {
    btn.disabled = false;
    btn.textContent = label;
  }
}


// Reveal on scroll. The hidden state is added here, never in the base CSS, so a page
// without JavaScript shows everything.
let revealObserver = null;
function initReveal() {
  const reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce || !("IntersectionObserver" in window)) return;
  const view = [...document.querySelectorAll(".view")].find((v) => !v.hidden);
  if (!view) return;
  const targets = [...view.querySelectorAll(".card, .stat, .panel, .section, .specimen, .owner-card, .solves li")]
    .filter((el) => !el.classList.contains("reveal-in") && !el.closest(".sheet"));
  if (!targets.length) return;
  if (!revealObserver) {
    revealObserver = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("reveal-in");
        revealObserver.unobserve(entry.target);
      }
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
  }
  targets.forEach((el, index) => {
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.92) return; // already in view: leave it alone
    el.classList.add("reveal-init");
    el.style.transitionDelay = Math.min(index % 4, 3) * 55 + "ms";
    revealObserver.observe(el);
  });
}

function renderText() {
  document.title = t("doc_title");
  document.getElementById("modeBadge").textContent = ANALYSIS.endpoint ? t("mode_live") : t("mode_demo");
  document.getElementById("footerMode").textContent = ANALYSIS.endpoint ? "" : t("footer_mode_demo");
  document.getElementById("homeDemoNote").textContent = ANALYSIS.endpoint
    ? (getLang() === "ar" ? "التحليل مُفعَّل." : "Analysis is live.")
    : (getLang() === "ar"
      ? "هذه النسخة تعمل بنتائج تجريبية: مفتاح التحليل مغلق، فكل نتيجة تراها نموذج محفوظ ومكتوب عليه ذلك."
      : "This build runs on demo output: the analysis switch is off, so every result you see here is a stored sample, clearly labelled.");

  const sourceList = document.getElementById("sourceList");
  sourceList.innerHTML = "";
  for (const s of SOURCES) {
    const li = document.createElement("li");
    li.appendChild(el("strong", null, diseaseName(s[0], lang()) + ": "));
    li.appendChild(document.createTextNode(s[1]));
    sourceList.appendChild(li);
  }

}

function wireOnce() {
  const errorPanel = document.getElementById("analyseError");
  const errorText = document.getElementById("analyseErrorText");
  window.showCheckError = function (message) {
    if (!errorPanel) return;
    errorText.textContent = message;
    errorPanel.hidden = false;
    errorPanel.scrollIntoView({ behavior: "smooth", block: "center" });
  };
  window.hideCheckError = function () { if (errorPanel) errorPanel.hidden = true; };

  const sheet = document.getElementById("sheet");
  const menuBtn = document.getElementById("menuBtn");
  const setSheet = (open) => {
    sheet.classList.toggle("open", open);
    if (menuBtn) menuBtn.setAttribute("aria-expanded", String(open));
    document.body.classList.toggle("sheet-open", open);
  };
  if (menuBtn) menuBtn.addEventListener("click", () => setSheet(true));
  const sheetClose = document.getElementById("sheetClose");
  if (sheetClose) sheetClose.addEventListener("click", () => setSheet(false));
  sheet.querySelectorAll("nav a").forEach((a) => a.addEventListener("click", () => setSheet(false)));
  document.addEventListener("keydown", (event) => { if (event.key === "Escape") setSheet(false); });
  const langBtn2 = document.getElementById("langToggle2");
  if (langBtn2) langBtn2.addEventListener("click", () => { setSheet(false); document.getElementById("langToggle").click(); });

  const themeBtn = document.getElementById("themeToggle");
  const applyTheme = (theme) => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem("fieldline-theme", theme); } catch (e) { /* private mode */ }
    if (themeBtn) themeBtn.setAttribute("aria-pressed", String(theme === "dark"));
  };
  try {
    const savedTheme = localStorage.getItem("fieldline-theme");
    applyTheme(savedTheme || (window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
  } catch (e) { applyTheme("light"); }
  if (themeBtn) themeBtn.addEventListener("click", () => applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"));
  document.getElementById("checkForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const photo = document.getElementById("photo").files[0];
    const district = document.getElementById("districtSelect").value;
    const crop = document.getElementById("crop").value.trim();
    if (!district) { window.showCheckError(t("check_err_district")); return; }
    if (!photo && ANALYSIS.endpoint) { window.showCheckError(t("check_err_photo")); return; }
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

  const retryBtn = document.getElementById("retryBtn");
  if (retryBtn) retryBtn.addEventListener("click", () => {
    const last = window.__lastAttempt;
    if (last) runAnalysis(last.photo, last.district, last.crop);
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
    if (!last) { note.textContent = t("share_first"); return; }
    const disease = last.status === "diagnosis" ? (last.reference ? last.reference.name : last.disease) : "";
    saveReport({ district: last.district, crop: last.crop || "—", disease: disease, date: TODAY, sample: Boolean(last.demo) });
    note.textContent = last.demo ? t("added_sample") : t("added_live");
  });
  document.getElementById("shareBtn").addEventListener("click", shareSummary);
  for (const id of ["sampleBtn", "sampleBtn2"]) {
    const node = document.getElementById(id);
    if (node) node.addEventListener("click", showSample);
  }
  document.getElementById("langToggle").addEventListener("click", () => {
    setLanguage(getLang() === "ar" ? "en" : "ar");
    evidenceLoaded = false;
    renderText();
    if (window.__lastResult) renderResult(window.__lastResult);
    renderDistrict();
    renderEvidence();
    showView();
  });
  window.addEventListener("hashchange", () => { showView(); initReveal(); });
}

setLanguage(savedLanguage(), { remember: false });
wireOnce();
renderText();
showView();
if (document.readyState !== "loading") setTimeout(initReveal, 60); else document.addEventListener("DOMContentLoaded", () => setTimeout(initReveal, 60));
document.addEventListener("fieldline:lang", () => {
  document.getElementById("modeBadge").textContent = ANALYSIS.endpoint ? t("mode_live") : t("mode_demo");
  document.getElementById("footerMode").textContent = ANALYSIS.endpoint ? "" : t("footer_mode_demo");
});
