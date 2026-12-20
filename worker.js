/**
 * Fieldline AI worker (demo) — one crop leaf photo in, a structured JSON report out.
 *
 * What it does
 *   1. Accepts one JPEG or PNG leaf photo as base64.
 *   2. Removes photo metadata (EXIF/GPS/text chunks) before anything leaves the worker.
 *   3. Sends the stripped image to a free-tier Gemini vision model and asks only for:
 *      status (diagnosis / not_sure), crop, disease, confidence band, evidence.
 *   4. Adds host crops, spread risk and three low-cost actions from the small sourced
 *      table below. Those come from the reference table, NOT from the photo.
 *   5. Keeps nothing: the image and the request are not stored or logged.
 *
 * The API key lives here as the Worker secret GEMINI_API_KEY. It is never sent to the browser.
 *
 * Endpoints
 *   GET  /api/health     -> { ok, model, reference_diseases }
 *   GET  /api/reference  -> the sourced disease table the worker uses
 *   POST /api/diagnose   -> { image: base64 or data URL, mimeType?: "image/jpeg"|"image/png" }
 */

const PRIMARY_MODEL = "gemini-3.5-flash-lite";
const FALLBACK_MODEL = "gemini-3.1-flash-lite";
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const MAX_REQUESTS_PER_HOUR = 30;

/**
 * Small reference table. Every row is general information about the disease,
 * taken from a named public source, and is labelled that way in the response.
 * The photo only decides which row is used, never what the row says.
 */
const DISEASES = [
  {
    name: "Late blight",
    aliases: ["late blight", "phytophthora infestans", "tomato blight"],
    pathogen: "Phytophthora infestans (water mould)",
    hosts: ["tomato", "potato"],
    spreadRisk: "high",
    spreadNote:
      "Spores move on the wind and can travel between neighbouring fields in cool, wet weather. An infected field can collapse within days.",
    source:
      "Penn State Extension, Tomato/Potato Late Blight in the Home Garden — extension.psu.edu/tomato-potato-late-blight-in-the-home-garden",
    actions: [
      {
        title: "Remove and destroy infected plants",
        detail:
          "Pull out badly infected leaves or whole plants, bag them, and burn or bury them far from the field. Do not compost them and do not leave them at the field edge.",
      },
      {
        title: "Keep the canopy dry",
        detail:
          "Water at the base in the morning instead of overhead, and give plants more space so leaves dry quickly. Wet leaves for hours are what this disease needs.",
      },
      {
        title: "Ask about a protectant spray early",
        detail:
          "If the weather stays cool and wet, ask your local extension officer whether a protectant fungicide is justified. It has to go on before symptoms spread, and any product, dose and safety rule must be confirmed locally.",
      },
    ],
  },
  {
    name: "Early blight",
    aliases: ["early blight", "alternaria solani"],
    pathogen: "Alternaria solani (fungus)",
    hosts: ["tomato", "potato"],
    spreadRisk: "medium",
    spreadNote:
      "Spreads inside a field by rain splash and wind in warm, humid weather, usually more slowly than late blight. It survives between seasons on crop debris.",
    source:
      "Penn State Extension, Diagnosing Common Problems in the Vegetable Garden — extension.psu.edu/diagnosing-common-problems-in-the-vegetable-garden",
    actions: [
      {
        title: "Take off the worst lower leaves",
        detail:
          "Remove the spotted lower leaves and destroy them. They are the source of the splash that infects the leaves above.",
      },
      {
        title: "Keep leaves off the soil",
        detail:
          "Stake or mulch so lower leaves do not touch the ground, water at the base, and do not work in the field while the plants are wet.",
      },
      {
        title: "Rotate and plan the next crop",
        detail:
          "Do not plant tomato or potato in the same bed next season, and ask your extension officer which resistant varieties are available locally before spending on sprays.",
      },
    ],
  },
  {
    name: "Septoria leaf spot",
    aliases: ["septoria leaf spot", "septoria lycopersici", "septoria"],
    pathogen: "Septoria lycopersici (fungus)",
    hosts: ["tomato"],
    spreadRisk: "medium",
    spreadNote:
      "Spores spread by rain splash and on hands, tools and wet clothing, and survive on crop debris and weed hosts between seasons.",
    source:
      "Penn State Extension, Tomato Diseases and Disorders in the Home Garden — extension.psu.edu/tomato-diseases-and-disorders-in-the-home-garden",
    actions: [
      {
        title: "Remove spotted leaves and clear debris",
        detail:
          "Pick off affected leaves and clear fallen leaves at the end of the season. Do not compost infected material.",
      },
      {
        title: "Work the field dry",
        detail:
          "Avoid handling plants when they are wet, water at the base, and keep rows ventilated so leaves dry fast.",
      },
      {
        title: "Ask before spraying",
        detail:
          "If it keeps spreading, ask your extension officer about a registered fungicide and about resistant varieties for the next planting.",
      },
    ],
  },
  {
    name: "Leaf rust (brown rust)",
    aliases: ["leaf rust", "brown rust", "puccinia triticina", "wheat rust"],
    pathogen: "Puccinia triticina (fungus)",
    hosts: ["wheat", "triticale"],
    spreadRisk: "high",
    spreadNote:
      "Rust spores are carried by the wind over long distances, so an outbreak can reach new districts within days to weeks once it starts.",
    source:
      "CIMMYT RustTracker, Wheat leaf rust — rusttracker.cimmyt.org; USDA-ARS, Tracking wheat rust on a continental scale",
    actions: [
      {
        title: "Walk the field and note the varieties",
        detail:
          "Check several spots, not just the edge, and write down which varieties show rust first. That tells you what to change next season.",
      },
      {
        title: "Avoid pushing too much nitrogen",
        detail:
          "Heavy nitrogen and very late sowing keep leaves green longer, which gives rust more time. Keep the crop on its normal fertiliser plan.",
      },
      {
        title: "Report it and ask about a fungicide",
        detail:
          "Tell your extension officer where and when you saw it, and ask whether a registered fungicide is worth it at this stage. Ask which resistant varieties are recommended for your area next season.",
      },
    ],
  },
  {
    name: "Stem rust",
    aliases: ["stem rust", "black rust", "puccinia graminis"],
    pathogen: "Puccinia graminis (fungus)",
    hosts: ["wheat", "barley"],
    spreadRisk: "high",
    spreadNote:
      "Spores travel long distances on the wind, and stem rust can cause severe losses quickly in warm, humid weather.",
    source: "CIMMYT RustTracker, Wheat stem rust — rusttracker.cimmyt.org",
    actions: [
      {
        title: "Report the finding the same day",
        detail:
          "Stem rust is worth an early call to your extension officer. Note the field, the variety and how many plants are affected.",
      },
      {
        title: "Do not move infected material",
        detail:
          "Avoid moving straw, machinery or workers from an affected patch to clean fields without cleaning up first.",
      },
      {
        title: "Ask about treatment and next season's seed",
        detail:
          "Ask whether a registered fungicide is justified now, and which resistant varieties to sow next season.",
      },
    ],
  },
  {
    name: "Bacterial blight (rice)",
    aliases: [
      "bacterial blight",
      "bacterial leaf blight",
      "xanthomonas oryzae",
      "rice bacterial blight",
    ],
    pathogen: "Xanthomonas oryzae pv. oryzae (bacterium)",
    hosts: ["rice"],
    spreadRisk: "high",
    spreadNote:
      "The bacterium spreads with irrigation water, wind-driven rain, and on seed, seedlings and tools. Standing water and wounds from transplanting help it move.",
    source: "IRRI Rice Doctor, Bacterial blight — knowledgebank.irri.org",
    actions: [
      {
        title: "Drain the affected field",
        detail:
          "Drain the field for a few days and avoid letting water from it flow into other fields.",
      },
      {
        title: "Clean up stubble and weeds",
        detail:
          "Remove infected stubble and weed hosts after harvest, and clean tools and boots when moving between fields.",
      },
      {
        title: "Use clean seed next season",
        detail:
          "Ask your extension officer about certified seed and resistant varieties. There is no chemical cure for bacterial blight, so seed and water management are the main controls.",
      },
    ],
  },
  {
    name: "Black rot (grape)",
    aliases: ["black rot", "guignardia bidwellii", "grape black rot"],
    pathogen: "Guignardia bidwellii (fungus)",
    hosts: ["grape"],
    spreadRisk: "medium",
    spreadNote:
      "Spores splash from mummified berries and infected canes during rain, and the disease builds up in a vineyard over several wet seasons.",
    source:
      "Penn State Extension, Grape Disease — Black Rot — extension.psu.edu/grape-disease-black-rot",
    actions: [
      {
        title: "Remove mummified berries and infected canes",
        detail:
          "Take off shrivelled berries and badly infected wood now, and remove them from the vineyard. They are where next season's spores come from.",
      },
      {
        title: "Open up the canopy",
        detail:
          "Prune and position shoots so leaves and bunches dry quickly, and keep the ground under the vines clear of weeds.",
      },
      {
        title: "Ask about spray timing before bloom",
        detail:
          "If black rot was bad last season, ask your extension officer about registered products and the timing that matters, which is usually from early bloom onward.",
      },
    ],
  },
  {
    name: "Northern corn leaf blight",
    aliases: ["northern corn leaf blight", "northern leaf blight", "exserohilum turcicum"],
    pathogen: "Exserohilum turcicum (fungus)",
    hosts: ["maize", "corn"],
    spreadRisk: "medium",
    spreadNote:
      "Spores spread by wind and rain splash, and the fungus survives on maize residue in the field between seasons.",
    source: "Purdue Extension, Pest & Crop Newsletter — extension.entm.purdue.edu",
    actions: [
      {
        title: "Note how far up the plant it has gone",
        detail:
          "Check the leaves below and above the ear. Disease that stays on the lower leaves matters less than disease that reaches the upper leaves.",
      },
      {
        title: "Plan rotation and residue management",
        detail:
          "Rotate away from maize next season where you can, and manage residue that carries the fungus over.",
      },
      {
        title: "Ask about resistant hybrids first",
        detail:
          "Ask your extension officer which hybrids have resistance, and whether a fungicide is justified at this growth stage.",
      },
    ],
  },
  {
    name: "Downy mildew (cucurbits)",
    aliases: [
      "downy mildew",
      "pseudoperonospora cubensis",
      "cucurbit downy mildew",
      "cucumber downy mildew",
    ],
    pathogen: "Pseudoperonospora cubensis (water mould)",
    hosts: ["cucumber", "melon", "squash", "pumpkin"],
    spreadRisk: "high",
    spreadNote:
      "Spores are carried on the wind and can move across regions quickly in cool, humid weather, so cucurbit crops nearby can be hit within days.",
    source:
      "Penn State Extension, Cucurbit Downy Mildew updates — extension.psu.edu/cucurbit-downy-mildew-update-june-18-2025",
    actions: [
      {
        title: "Check the whole planting today",
        detail:
          "Look at the underside of leaves across the field. Downy mildew moves fast, so finding it early is what gives you options.",
      },
      {
        title: "Reduce leaf wetness",
        detail:
          "Water at the base in the morning, improve airflow, and avoid overhead irrigation in the evening.",
      },
      {
        title: "Ask about protectant sprays right away",
        detail:
          "Ask your extension officer about registered protectant products for cucurbits in your area, because timing matters more than dose with this disease.",
      },
    ],
  },
];

const GENERAL_ACTIONS = [
  {
    title: "Take a closer photo in daylight",
    detail:
      "Fill the frame with one affected leaf, in daylight, and keep the phone steady. A clear photo gives a much safer answer.",
  },
  {
    title: "Ask your local extension officer",
    detail:
      "Take the leaf or the photo to your nearest agricultural extension office before spending money on any product.",
  },
  {
    title: "Keep the plant separate",
    detail:
      "If you are worried it is spreading, remove the affected leaves and wash your hands and tools before working on healthy plants.",
  },
];

const NOT_SURE_ACTIONS = [
  {
    title: "Retake the photo",
    detail:
      "Fill the frame with one leaf, in daylight, without shadow, and include the edge of the leaf. Avoid whole-field shots.",
  },
  {
    title: "Check with an extension officer",
    detail:
      "If the leaf is clearly damaged and you need an answer, take it to your local extension officer. They can look at the plant itself.",
  },
  {
    title: "Do not spray yet",
    detail:
      "Without a named problem, a spray is money spent blind. Keep the plant separate and watch it for a day or two.",
  },
];

const RESPONSE_SCHEMA = {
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

const PROMPT = [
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

/* ------------------------------ helpers ------------------------------ */

function corsHeaders(env, request) {
  const allowed = (env.ALLOWED_ORIGINS || "*").split(",").map((s) => s.trim()).filter(Boolean);
  const origin = request.headers.get("Origin") || "";
  let allowOrigin = "";
  if (allowed.includes("*")) {
    allowOrigin = "*";
  } else if (origin && allowed.includes(origin)) {
    allowOrigin = origin;
  }
  const headers = {
    "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
  if (allowOrigin) headers["Access-Control-Allow-Origin"] = allowOrigin;
  return headers;
}

function jsonResponse(data, status, extraHeaders) {
  return new Response(JSON.stringify(data, null, 2), {
    status: status || 200,
    headers: Object.assign(
      { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
      extraHeaders || {}
    ),
  });
}

function base64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function bytesToBase64(bytes) {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

/**
 * Drop JPEG APP1..APP15 (EXIF, XMP, IPTC, ICC) and COM segments.
 * Everything the decoder needs (DQT, DHT, SOF, DRI, SOS) is kept as is.
 */
function stripJpeg(bytes) {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return bytes;
  const out = [0xff, 0xd8];
  let i = 2;
  while (i < bytes.length - 1) {
    if (bytes[i] !== 0xff) return bytes; // unexpected structure: send the original untouched
    const marker = bytes[i + 1];
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      out.push(0xff, marker);
      i += 2;
      continue;
    }
    if (marker === 0xda) {
      // start of scan: copy the compressed image data verbatim
      for (let j = i; j < bytes.length; j++) out.push(bytes[j]);
      break;
    }
    if (i + 3 >= bytes.length) return bytes;
    const len = (bytes[i + 2] << 8) | bytes[i + 3];
    if (len < 2 || i + 2 + len > bytes.length) return bytes;
    const isMetadata = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
    if (!isMetadata) {
      for (let j = i; j < i + 2 + len; j++) out.push(bytes[j]);
    }
    i += 2 + len;
  }
  return new Uint8Array(out);
}

/** Drop PNG text, EXIF and time chunks. Image data chunks are kept. */
function stripPng(bytes) {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (let i = 0; i < 8; i++) if (bytes[i] !== sig[i]) return bytes;
  const drop = new Set(["eXIf", "tEXt", "iTXt", "zTXt", "tIME", "iCCP", "pCAL", "sPLT"]);
  const out = Array.from(bytes.subarray(0, 8));
  let i = 8;
  while (i + 8 <= bytes.length) {
    const len = ((bytes[i] << 24) | (bytes[i + 1] << 16) | (bytes[i + 2] << 8) | bytes[i + 3]) >>> 0;
    const type = String.fromCharCode(bytes[i + 4], bytes[i + 5], bytes[i + 6], bytes[i + 7]);
    const end = i + 12 + len;
    if (end > bytes.length) return bytes;
    if (!drop.has(type)) {
      for (let j = i; j < end; j++) out.push(bytes[j]);
    }
    i = end;
    if (type === "IEND") break;
  }
  return new Uint8Array(out);
}

function stripMetadata(bytes, mime) {
  if (mime === "image/jpeg") return stripJpeg(bytes);
  if (mime === "image/png") return stripPng(bytes);
  return bytes;
}

function normalizeName(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function findDisease(name) {
  const n = normalizeName(name);
  if (!n) return null;
  let best = null;
  for (const d of DISEASES) {
    const candidates = [d.name, ...d.aliases].map(normalizeName);
    for (const c of candidates) {
      if (!c) continue;
      if (n === c) return d;
      if (n.includes(c) || c.includes(n)) {
        if (!best || c.length > normalizeName(best.name).length) best = d;
      }
    }
  }
  return best;
}

function referenceEntry(d) {
  return {
    name: d.name,
    pathogen: d.pathogen,
    host_crops: d.hosts,
    spread_risk: d.spreadRisk,
    spread_note: d.spreadNote,
    source: d.source,
    actions: d.actions,
  };
}

/** Per-isolate, best-effort hourly limit. Not a global quota. */
const hits = new Map();
function rateLimited(ip) {
  const now = Date.now();
  const entry = hits.get(ip);
  if (!entry || now - entry.start > 3600 * 1000) {
    hits.set(ip, { start: now, count: 1 });
    if (hits.size > 5000) hits.clear();
    return false;
  }
  entry.count += 1;
  return entry.count > MAX_REQUESTS_PER_HOUR;
}

async function callModel(env, model, imageB64, mime) {
  const body = {
    contents: [
      {
        role: "user",
        parts: [{ text: PROMPT }, { inline_data: { mime_type: mime, data: imageB64 } }],
      },
    ],
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema: RESPONSE_SCHEMA,
      temperature: 0.1,
    },
  };
  const res = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/" +
      model +
      ":generateContent?key=" +
      env.GEMINI_API_KEY,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
  const text = await res.text();
  return { ok: res.ok, status: res.status, text };
}

async function diagnose(env, imageB64, mime) {
  const models = [env.MODEL || PRIMARY_MODEL, FALLBACK_MODEL];
  let last = { status: 0, text: "" };
  for (const model of models) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await callModel(env, model, imageB64, mime);
        if (res.ok) {
          const parsed = JSON.parse(res.text);
          const raw = parsed?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (!raw) {
            last = { status: 502, text: "empty model response" };
            continue;
          }
          return { model, result: JSON.parse(raw) };
        }
        last = res;
        // busy or rate-limited: retry, otherwise stop trying this model
        if (res.status === 429 || res.status === 503) {
          await new Promise((r) => setTimeout(r, 1200));
          continue;
        }
        break;
      } catch (err) {
        last = { status: 502, text: String(err && err.message ? err.message : err) };
      }
    }
  }
  return { model: null, error: last };
}

/* ------------------------------ routes ------------------------------ */

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const cors = corsHeaders(env, request);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }

    if (url.pathname === "/api/health") {
      return jsonResponse(
        {
          ok: true,
          service: "fieldline-ai",
          model: env.MODEL || PRIMARY_MODEL,
          fallback_model: FALLBACK_MODEL,
          reference_diseases: DISEASES.length,
          stores_images: false,
          demo: true,
        },
        200,
        cors
      );
    }

    if (url.pathname === "/api/reference") {
      return jsonResponse(
        {
          ok: true,
          note: "General information about each disease, from the named public source. Not read from the photo.",
          diseases: DISEASES.map(referenceEntry),
        },
        200,
        cors
      );
    }

    if (url.pathname === "/api/diagnose" && request.method === "POST") {
      const ip = request.headers.get("CF-Connecting-IP") || "unknown";
      if (rateLimited(ip)) {
        return jsonResponse(
          { ok: false, error: "rate_limited", message: "Too many photos from this connection. Try again later." },
          429,
          cors
        );
      }

      let payload;
      try {
        payload = await request.json();
      } catch (err) {
        return jsonResponse({ ok: false, error: "bad_json", message: "Send JSON: { image, mimeType }." }, 400, cors);
      }

      let image = typeof payload.image === "string" ? payload.image : "";
      let mime = payload.mimeType || "";
      const dataUrl = /^data:([^;]+);base64,(.*)$/i.exec(image);
      if (dataUrl) {
        mime = mime || dataUrl[1];
        image = dataUrl[2];
      }
      mime = String(mime || "image/jpeg").toLowerCase();
      if (mime === "image/jpg") mime = "image/jpeg";
      if (mime !== "image/jpeg" && mime !== "image/png") {
        return jsonResponse(
          {
            ok: false,
            error: "unsupported_type",
            message: "Send a JPEG or PNG photo. Convert HEIC to JPEG on the phone before uploading.",
          },
          415,
          cors
        );
      }
      if (!image) {
        return jsonResponse({ ok: false, error: "no_image", message: "No image in the request." }, 400, cors);
      }

      let bytes;
      try {
        bytes = base64ToBytes(image);
      } catch (err) {
        return jsonResponse({ ok: false, error: "bad_base64", message: "Image is not valid base64." }, 400, cors);
      }
      if (bytes.length < 1024) {
        return jsonResponse({ ok: false, error: "image_too_small", message: "That file is too small to be a leaf photo." }, 400, cors);
      }
      if (bytes.length > MAX_IMAGE_BYTES) {
        return jsonResponse(
          { ok: false, error: "image_too_large", message: "Photos must be under 4 MB. Most phones can shrink the photo before sending." },
          413,
          cors
        );
      }

      const started = Date.now();
      const cleaned = stripMetadata(bytes, mime);
      const out = await diagnose(env, bytesToBase64(cleaned), mime);

      if (!out.result) {
        const status = out.error && out.error.status === 429 ? 429 : 503;
        return jsonResponse(
          {
            ok: false,
            error: status === 429 ? "model_busy" : "model_unavailable",
            message:
              "The free vision model is busy right now. Try again in a minute; the photo was not stored.",
            upstream_status: out.error ? out.error.status : 0,
          },
          status,
          cors
        );
      }

      const result = out.result;
      const status =
        result.status === "diagnosis" ? "diagnosis" : result.status === "outside_list" ? "outside_list" : "not_sure";
      const match = status === "diagnosis" ? findDisease(result.disease) : null;
      const reference = match ? referenceEntry(match) : null;
      const actions = reference ? reference.actions : status === "diagnosis" ? GENERAL_ACTIONS : NOT_SURE_ACTIONS;

      const notices = [
        "Host crops, spread risk and the three actions are general information from the named source, not read from the photo.",
        "The photo was stripped of its metadata before analysis and is not stored.",
      ];
      if (status === "not_sure") {
        notices.unshift(
          "No clear disease pattern was found in this photo. Retake the photo, or ask an extension officer if the plant is clearly damaged."
        );
      }
      if (status === "outside_list") {
        notices.unshift(
          "This looks like a disease outside the nine the product has sourced facts for, so no treatment detail is given here. Ask an extension officer before spending on any product."
        );
      }
      if (status === "diagnosis" && !reference) {
        notices.push(
          "This disease is not in our reference table yet, so the actions are general. Ask your local extension officer before spending on any product."
        );
      }
      notices.push("Any chemical treatment must be confirmed with your local extension officer.");

      return jsonResponse(
        {
          ok: true,
          demo: true,
          status,
          crop: result.crop || "uncertain",
          disease: status === "diagnosis" || status === "outside_list" ? result.disease || "" : "",
          runner_up: status === "diagnosis" ? result.runner_up || "" : "",
          confidence_band: result.confidence_band || "low",
          confidence_reason: result.confidence_reason || "",
          visual_evidence: Array.isArray(result.visual_evidence) ? result.visual_evidence : [],
          in_reference_table: Boolean(reference),
          reference,
          actions,
          notices,
          model: out.model,
          elapsed_ms: Date.now() - started,
          stored: false,
        },
        200,
        cors
      );
    }

    return jsonResponse(
      {
        ok: false,
        error: "not_found",
        message: "Use GET /api/health, GET /api/reference, or POST /api/diagnose.",
      },
      404,
      cors
    );
  },
};
