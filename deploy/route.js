/* ---------------------------------------------------------------- */
/* Fieldline route. Added 20 Dec 2026. Baraka's own handler above is */
/* untouched: this only answers paths that start with /fieldline/.    */
/* ---------------------------------------------------------------- */

const FIELDLINE_PROMPT = [
  "You are looking at a photo a farmer took of one crop leaf with a phone camera.",
  "Report only what you can actually see in this photo. Do not guess beyond the image.",
  "Answer from this fixed list of diseases only, because these are the ones the product has sourced facts for:",
  "late blight, early blight, Septoria leaf spot, leaf rust (brown rust), stem rust, bacterial blight (rice), black rot (grape), northern corn leaf blight, downy mildew (cucurbits).",
  "Use these differences before you answer:",
  "Septoria leaf spot: many small round spots with grey-white centres and dark edges, no concentric rings, lower leaves first.",
  "Early blight: fewer, larger brown spots with clear concentric rings and often a yellow halo, starting on older lower leaves.",
  "Early blight and late blight are the pair that gets confused. If you can see concentric rings, answer early blight. Late blight has no rings: it is large, irregular, water-soaked, pale grey-green, and it crosses the whole leaf in cool wet weather.",
  "Late blight: large water-soaked grey-green patches that spread fast, with white fuzzy growth underneath in wet weather.",
  "Black rot (grape): small brown leaf spots with dark borders and tiny black dots inside them.",
  "Northern corn leaf blight: long cigar-shaped grey-green lesions running along the leaf.",
  "Leaf rust: small orange-brown powdery pustules that rub off. Stem rust: larger dark red-brown pustules on stems as well as leaves.",
  "Downy mildew (cucurbits): angular yellow patches limited by the leaf veins, with grey-purple growth underneath.",
  "Bacterial blight (rice): water-soaked streaks from the leaf tip that turn yellow-white.",
  "If the leaf looks healthy with no disease signs, or the photo does not show one leaf clearly, or the symptoms are too generic to name a disease, set status to 'not_sure' and leave disease empty.",
  "If the symptoms clearly match a disease that is not on the list, set status to 'outside_list' and name it in disease; the product has no sourced facts for it and will send the farmer to an officer.",
  "Otherwise set status to 'diagnosis' and name the single most likely disease from the list.",
  "Name the crop only if the leaf clearly shows it; use 'uncertain' otherwise.",
  "Set confidence_band to 'high' only when one listed disease explains every symptom you can see and the others are ruled out by what you see; 'medium' when two listed diseases remain plausible; 'low' when the photo is poor, the crop is uncertain, or the symptoms are generic.",
  "Name the second most likely disease from the list in runner_up, or 'none' if no second disease is plausible.",
  "Give a one-sentence reason for the confidence band.",
  "List the visual evidence you actually used, one short phrase each.",
  "Do not list treatments, do not list host crops, and do not say how fast the disease spreads: other parts of the system handle those.",
].join(" ");

const FIELDLINE_SCHEMA = {
  type: "object",
  properties: {
    status: { type: "string", enum: ["diagnosis", "not_sure", "outside_list"] },
    crop: { type: "string" },
    disease: { type: "string" },
    runner_up: { type: "string" },
    confidence_band: { type: "string", enum: ["high", "medium", "low"] },
    confidence_reason: { type: "string" },
    visual_evidence: { type: "array", items: { type: "string" } },
  },
  required: [
    "status",
    "crop",
    "disease",
    "runner_up",
    "confidence_band",
    "confidence_reason",
    "visual_evidence",
  ],
};

const FIELDLINE_MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-4-hydrogen"];
const FIELDLINE_ORIGINS = ["https://minahany.github.io"];
const FL_LIMITS = { perIpPerHour: 60, perDayTotal: 500 };
const FL_UPSTREAM = "https://generativelanguage.googleapis.com/v1beta";

const flHits = new Map();
let flDay = { day: "", count: 0 };
let flPreferred = null; // { shape, model } that worked last time, tried first

function flRateLimited(ip) {
  const now = Date.now();
  const day = new Date(now).toISOString().slice(0, 10);
  if (flDay.day !== day) flDay = { day: day, count: 0 };
  if (flDay.count >= FL_LIMITS.perDayTotal) return "day";
  const entry = flHits.get(ip);
  if (!entry || entry.resetAt <= now) {
    flHits.set(ip, { count: 1, resetAt: now + 3600000 });
  } else {
    if (entry.count >= FL_LIMITS.perIpPerHour) return "ip";
    entry.count += 1;
  }
  if (flHits.size > 5000) flHits.clear();
  flDay.count += 1;
  return null;
}

function fieldlineCors(request) {
  const origin = request.headers.get("Origin") || "";
  const headers = {
    "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
  if (FIELDLINE_ORIGINS.includes(origin)) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}

function flJson(obj, status, extra) {
  return new Response(JSON.stringify(obj), {
    status: status,
    headers: Object.assign(
      { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
      extra || {}
    ),
  });
}

function flKey(env) {
  return env.GEMINI_KEY || env.GEMINI_API_KEY || "";
}

function flTextFromInteractions(data) {
  const steps = data && Array.isArray(data.steps) ? data.steps : [];
  const parts = [];
  for (const step of steps) {
    if (step.type !== "model_output" || !Array.isArray(step.content)) continue;
    for (const block of step.content) if (block.type === "text" && block.text) parts.push(block.text);
  }
  return parts.join("\n").trim();
}

function flTextFromCandidate(data) {
  const c = data && data.candidates && data.candidates[0];
  const parts = c && c.content && Array.isArray(c.content.parts) ? c.content.parts : [];
  return parts.map(function (p) { return p && p.text ? p.text : ""; }).join("").trim();
}

function flBody(shape, model, image, mime) {
  if (shape === "generateContent") {
    return {
      url: FL_UPSTREAM + "/models/" + model + ":generateContent",
      body: {
        contents: [
          { role: "user", parts: [{ text: FIELDLINE_PROMPT }, { inline_data: { mime_type: mime, data: image } }] },
        ],
        generationConfig: { responseMimeType: "application/json", responseSchema: FIELDLINE_SCHEMA, temperature: 0.1 },
      },
    };
  }
  const format = { type: "text", mime_type: "application/json", schema: FIELDLINE_SCHEMA };
  if (shape === "interactionsImage") {
    return {
      url: FL_UPSTREAM + "/interactions",
      body: {
        model: model,
        input: [
          { type: "text", text: FIELDLINE_PROMPT },
          { type: "image", mime_type: mime, data: image },
        ],
        response_format: format,
      },
    };
  }
  // interactionsInline: same endpoint, inline_data part shape
  return {
    url: FL_UPSTREAM + "/interactions",
    body: {
      model: model,
      input: [
        { type: "text", text: FIELDLINE_PROMPT },
        { type: "inline_data", inline_data: { mime_type: mime, data: image } },
      ],
      response_format: format,
    },
  };
}

async function flAttempt(shape, model, key, image, mime) {
  const spec = flBody(shape, model, image, mime);
  let res;
  try {
    res = await fetch(spec.url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify(spec.body),
      signal: AbortSignal.timeout(25000),
    });
  } catch (e) {
    return { shape: shape, model: model, status: 0, error: "network" };
  }
  const text = await res.text().catch(function () { return ""; });
  if (!res.ok) {
    return { shape: shape, model: model, status: res.status, error: text.slice(0, 200) };
  }
  let data = null;
  try { data = JSON.parse(text); } catch (e) { data = null; }
  const raw = shape === "generateContent" ? flTextFromCandidate(data) : flTextFromInteractions(data);
  if (!raw) return { shape: shape, model: model, status: res.status, error: "empty" };
  let parsed = null;
  try { parsed = JSON.parse(raw); } catch (e) { parsed = null; }
  if (!parsed || typeof parsed !== "object") {
    return { shape: shape, model: model, status: res.status, error: "not_json" };
  }
  return { shape: shape, model: model, status: 200, result: parsed };
}

function flB64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function flBytesToB64(bytes) {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

/* JPEG: drop APP1..APP15 (EXIF, XMP, IPTC, ICC) and COM. Keep APP0 (JFIF) and the image data. */
function flStripJpeg(b) {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return b;
  const out = [0xff, 0xd8];
  let i = 2;
  while (i + 3 < b.length) {
    if (b[i] !== 0xff) return b; // not a marker where one must be: leave the file alone
    const marker = b[i + 1];
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      out.push(0xff, marker);
      i += 2;
      continue;
    }
    if (marker === 0xd9) {
      out.push(0xff, marker);
      i += 2;
      break;
    }
    const len = (b[i + 2] << 8) | b[i + 3];
    const end = i + 2 + len;
    if (len < 2 || end > b.length) return b;
    if (marker === 0xda) {
      for (let j = i; j < b.length; j++) out.push(b[j]);
      i = b.length;
      break;
    }
    const drop = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
    if (!drop) for (let j = i; j < end; j++) out.push(b[j]);
    i = end;
  }
  return Uint8Array.from(out);
}

/* PNG: drop eXIf, tEXt, iTXt, zTXt and tIME. Keep everything else. */
function flStripPng(b) {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  if (b.length < 8) return b;
  for (let k = 0; k < 8; k++) if (b[k] !== sig[k]) return b;
  const out = Array.from(b.subarray(0, 8));
  const drop = { eXIf: 1, tEXt: 1, iTXt: 1, zTXt: 1, tIME: 1 };
  let i = 8;
  while (i + 8 <= b.length) {
    const len = ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
    const type = String.fromCharCode(b[i + 4], b[i + 5], b[i + 6], b[i + 7]);
    const end = i + 12 + len;
    if (end > b.length) return b;
    if (!drop[type]) for (let j = i; j < end; j++) out.push(b[j]);
    i = end;
    if (type === "IEND") break;
  }
  return Uint8Array.from(out);
}

function flStripMetadata(bytes, mime) {
  return mime === "image/png" ? flStripPng(bytes) : flStripJpeg(bytes);
}

async function handleFieldline(request, env) {
  const cors = fieldlineCors(request);
  const url = new URL(request.url);

  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

  if (url.pathname === "/fieldline/api/health") {
    return flJson(
      { ok: true, service: "fieldline-route", models: FIELDLINE_MODELS, preferred: flPreferred, stores_images: false },
      200,
      cors
    );
  }

  if (url.pathname !== "/fieldline/api/diagnose" || request.method !== "POST") {
    return flJson({ ok: false, error: "not_found" }, 404, cors);
  }

  const origin = request.headers.get("Origin") || "";
  if (origin && !FIELDLINE_ORIGINS.includes(origin)) {
    return flJson({ ok: false, error: "origin_not_allowed" }, 403, cors);
  }

  const key = flKey(env);
  if (!key) return flJson({ ok: false, error: "missing_key" }, 500, cors);

  let payload = null;
  try { payload = await request.json(); } catch (e) { payload = null; }

  let image = payload && typeof payload.image === "string" ? payload.image : "";
  let mime = String((payload && payload.mimeType) || "image/jpeg").toLowerCase();
  const dataUrl = /^data:([^;]+);base64,(.*)$/i.exec(image);
  if (dataUrl) { mime = dataUrl[1] || mime; image = dataUrl[2]; }
  if (mime === "image/jpg") mime = "image/jpeg";
  if (mime !== "image/jpeg" && mime !== "image/png") {
    return flJson({ ok: false, error: "unsupported_type" }, 415, cors);
  }
  if (!image || image.length < 1024) return flJson({ ok: false, error: "no_image" }, 400, cors);

  // Same promise the site makes: EXIF, GPS and text chunks are removed here, before the
  // photo is sent to the model. If the strip cannot be done safely, nothing is sent.
  try {
    const cleaned = flStripMetadata(flB64ToBytes(image), mime);
    if (cleaned && cleaned.length > 512) image = flBytesToB64(cleaned);
  } catch (e) {
    return flJson({ ok: false, error: "bad_image" }, 400, cors);
  }

  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const limited = flRateLimited(ip);
  if (limited) return flJson({ ok: false, error: limited === "day" ? "daily_limit" : "rate_limit" }, 429, cors);

  const shapes = ["generateContent", "interactionsImage", "interactionsInline"];
  const order = [];
  if (flPreferred) order.push(flPreferred);
  for (const shape of shapes) {
    for (const model of FIELDLINE_MODELS) {
      const combo = { shape: shape, model: model };
      if (flPreferred && flPreferred.shape === shape && flPreferred.model === model) continue;
      order.push(combo);
    }
  }

  const tried = [];
  for (const combo of order) {
    const out = await flAttempt(combo.shape, combo.model, key, image, mime);
    if (out.result) {
      flPreferred = { shape: combo.shape, model: combo.model };
      const r = out.result;
      return flJson(
        {
          ok: true,
          status: r.status === "diagnosis" ? "diagnosis" : r.status === "outside_list" ? "outside_list" : "not_sure",
          crop: r.crop || "uncertain",
          disease: r.disease || "",
          runner_up: r.runner_up || "",
          confidence_band: r.confidence_band || "low",
          confidence_reason: r.confidence_reason || "",
          visual_evidence: Array.isArray(r.visual_evidence) ? r.visual_evidence : [],
          model: out.model,
          metadata_stripped: true,
          stored: false,
        },
        200,
        cors
      );
    }
    tried.push({ shape: out.shape, model: out.model, status: out.status, error: out.error });
    // a network failure or a hard auth error will not improve by changing shape
    if (out.status === 0 || out.status === 401 || out.status === 403) break;
  }

  return flJson({ ok: false, error: "model_unavailable", tried: tried.slice(0, 6) }, 503, cors);
}
