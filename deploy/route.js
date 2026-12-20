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

const FIELDLINE_MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];
const FIELDLINE_ORIGINS = ["https://minahany.github.io"];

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

async function fieldlineCall(env, model, imageB64, mime) {
  const body = {
    contents: [{ parts: [{ text: FIELDLINE_PROMPT }, { inline_data: { mime_type: mime, data: imageB64 } }] }],
    generationConfig: { responseMimeType: "application/json", responseSchema: FIELDLINE_SCHEMA, temperature: 0.1 },
  };
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent?key=" + env.GEMINI_API_KEY,
      { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
    );
    const text = await res.text();
    if (res.ok) {
      const parsed = JSON.parse(text);
      const raw = parsed && parsed.candidates && parsed.candidates[0] && parsed.candidates[0].content && parsed.candidates[0].content.parts && parsed.candidates[0].content.parts[0] && parsed.candidates[0].content.parts[0].text;
      if (raw) return { model: model, result: JSON.parse(raw) };
    }
    if (res.status === 429 || res.status === 503) {
      await new Promise(function (r) { setTimeout(r, 1200); });
      continue;
    }
    return { model: null, status: res.status, text: text.slice(0, 200) };
  }
  return { model: null, status: 0, text: "busy" };
}

async function handleFieldline(request, env) {
  const cors = fieldlineCors(request);
  const url = new URL(request.url);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

  if (url.pathname === "/fieldline/api/health") {
    return new Response(JSON.stringify({ ok: true, service: "fieldline-route", models: FIELDLINE_MODELS, stores_images: false }), {
      status: 200,
      headers: Object.assign({ "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }, cors),
    });
  }

  if (url.pathname !== "/fieldline/api/diagnose" || request.method !== "POST") {
    return new Response(JSON.stringify({ ok: false, error: "not_found" }), {
      status: 404,
      headers: Object.assign({ "Content-Type": "application/json; charset=utf-8" }, cors),
    });
  }

  let payload;
  try { payload = await request.json(); } catch (e) { payload = null; }
  let image = payload && typeof payload.image === "string" ? payload.image : "";
  let mime = String((payload && payload.mimeType) || "image/jpeg").toLowerCase();
  const dataUrl = /^data:([^;]+);base64,(.*)$/i.exec(image);
  if (dataUrl) { mime = mime || dataUrl[1]; image = dataUrl[2]; }
  if (mime === "image/jpg") mime = "image/jpeg";
  if (mime !== "image/jpeg" && mime !== "image/png") {
    return new Response(JSON.stringify({ ok: false, error: "unsupported_type" }), { status: 415, headers: Object.assign({ "Content-Type": "application/json" }, cors) });
  }
  if (!image || image.length < 1024) {
    return new Response(JSON.stringify({ ok: false, error: "no_image" }), { status: 400, headers: Object.assign({ "Content-Type": "application/json" }, cors) });
  }

  let out = null;
  for (const model of FIELDLINE_MODELS) {
    out = await fieldlineCall(env, model, image, mime);
    if (out.result) break;
  }
  if (!out || !out.result) {
    return new Response(JSON.stringify({ ok: false, error: "model_unavailable", upstream_status: out ? out.status : 0 }), {
      status: 503,
      headers: Object.assign({ "Content-Type": "application/json" }, cors),
    });
  }

  const r = out.result;
  return new Response(JSON.stringify({
    ok: true,
    status: r.status === "diagnosis" ? "diagnosis" : r.status === "outside_list" ? "outside_list" : "not_sure",
    crop: r.crop || "uncertain",
    disease: r.disease || "",
    runner_up: r.runner_up || "",
    confidence_band: r.confidence_band || "low",
    confidence_reason: r.confidence_reason || "",
    visual_evidence: Array.isArray(r.visual_evidence) ? r.visual_evidence : [],
    model: out.model,
    stored: false,
  }), { status: 200, headers: Object.assign({ "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }, cors) });
}
