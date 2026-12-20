import { findDisease, GENERAL_ACTIONS, NOT_SURE_ACTIONS } from "./reference.js";

/**
 * The single switch for the analysis path.
 *
 * endpoint: ""  -> the page never calls the network; every result is sample output and is
 *                  labelled as demo output in the UI.
 * endpoint: "https://baraka-ai.minahany.workers.dev/fieldline"
 *               -> the page posts the photo to the Fieldline route on the existing Worker and shows
 *                  the live result. That route uses the same Gemini secret Baraka already holds; it
 *                  has its own path, its own origin allowlist and its own prompt.
 *
 * Nothing else in the site should branch on demo vs live. Read DEMO_MODE from here.
 */
export const ANALYSIS = {
  endpoint: "https://baraka-ai.minahany.workers.dev/fieldline",
  demo: false
};

/** The live route. It is switched on in `ANALYSIS.endpoint` above; set that back to "" for demo. */
export const LIVE_ENDPOINT = "https://baraka-ai.minahany.workers.dev/fieldline";

export const DEMO_LABEL =
  "Demo output: a stored sample result, not a live analysis of your photo.";

/** A stored sample result, used only while ANALYSIS.endpoint is empty. */
export const SAMPLE_RESULT = {
  ok: true,
  demo: true,
  status: "diagnosis",
  crop: "tomato",
  disease: "Late blight",
  confidence_band: "medium",
  confidence_reason:
    "A water-soaked lesion with a dark centre on a tomato leaf looks most like late blight, but early blight can look similar.",
  visual_evidence: ["water-soaked lesion", "dark necrotic centre"],
  in_reference_table: true,
  reference: {
    name: "Late blight",
    pathogen: "Phytophthora infestans (water mould)",
    host_crops: ["tomato", "potato"],
    spread_risk: "high",
    spread_note:
      "Spores move on the wind and can travel between neighbouring fields in cool, wet weather.",
    source: "Penn State Extension, Tomato/Potato Late Blight in the Home Garden"
  },
  actions: [
    {
      title: "Remove and destroy infected plants",
      detail: "Pull out badly infected leaves or whole plants, bag them, and burn or bury them far from the field. Do not compost them."
    },
    {
      title: "Keep the canopy dry",
      detail: "Water at the base in the morning instead of overhead, and give plants more space so leaves dry quickly."
    },
    {
      title: "Ask about a protectant spray early",
      detail: "If the weather stays cool and wet, ask your extension officer whether a protectant fungicide is justified before symptoms spread."
    }
  ],
  notices: [],
  stored: false,
  /** The same sample in Arabic, so the demo reads like the page it is on. */
  ar: {
    confidence_reason:
      "بقعة مشبعة بالمياه ومركزها غامق على ورقة طماطم، شكلها أقرب للفحة المتأخرة، لكن الفحة المبكرة ممكن تبان شبهها.",
    visual_evidence: ["بقعة مشبعة بالمياه", "مركز ميت غامق"],
    reference: {
      spread_note:
        "الأبواغ بتنتقل مع الريح وتقدر تعدي بين الحقول المجاورة في الجو البارد الرطب."
    },
    actions: [
      {
        title: "شيل النباتات المصابة ودمّرها",
        detail: "اقلع الأوراق أو النباتات المصابة بشدة، وحطها في كيس، وحرّقها أو ادفنها بعيد عن الحقل. متحطهاش في الكومبوست."
      },
      {
        title: "خلّي الأوراق ناشفة",
        detail: "اسقي عند الأرضية الصبح بدل الرش من فوق، ووسّع المسافة بين النباتات عشان الأوراق تنشف بسرعة."
      },
      {
        title: "اسأل عن رشة وقائية بدري",
        detail: "لو الجو فضل بارد ورطب، اسأل المرشد الزراعي إذا كان فيه مبرر لرشة فطرية وقائية قبل ما الأعراض تنتشر."
      }
    ]
  }
};

/**
 * Analyse one leaf photo.
 * @param {File|Blob} photo JPEG or PNG, already converted in the browser.
 * @returns {Promise<object>} the report; `demo` is true whenever the result was not live.
 */
export async function analyseLeaf(photo) {
  if (!ANALYSIS.endpoint) {
    return { ...SAMPLE_RESULT, demo: true };
  }
  const buffer = await photo.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  const res = await fetch(ANALYSIS.endpoint.replace(/\/$/, "") + "/api/diagnose", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      image: btoa(binary),
      mimeType: photo.type === "image/png" ? "image/png" : "image/jpeg"
    })
  });
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || "analysis_failed");

  // The facts are attached here, in the browser, from the site's own table. The model never
  // returns a host crop, a spread speed or an action, so it cannot invent one.
  const row = data.status === "diagnosis" || data.status === "outside_list" ? findDisease(data.disease) : null;
  // Same shape the report already renders, so a live result and the demo sample look alike.
  const reference = row
    ? {
        name: row.name,
        pathogen: row.pathogen,
        host_crops: row.hosts,
        spread_risk: row.spreadRisk,
        spread_note: row.spreadNote,
        source: row.source,
        ar: row.ar || null,
      }
    : null;
  const actions = row
    ? row.actions
    : data.status === "not_sure"
      ? NOT_SURE_ACTIONS
      : GENERAL_ACTIONS;

  return { ...data, reference, actions, demo: false };
}
