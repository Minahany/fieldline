# Real model results, 20 Dec 2026 (recorded before the deployment hold)

Model: `gemini-3.5-flash-lite`, free tier, called directly from the sandbox with the existing
Gemini key, before the instruction to stop live calls. No account was changed. The Worker was
not deployed for these tests; the prompt and the response schema are the ones now in
`worker.js`.

| # | Photo (public source) | What came back | Verdict |
| --- | --- | --- | --- |
| 1 | Tomato late blight, Wikimedia Commons `Late blight on tomato leaf (7871756748).jpg` | `diagnosis`, crop tomato, disease "late blight", confidence medium, evidence "water-soaked lesion / dark necrotic centre / irregular lesion shape" | Correct |
| 2 | Wheat brown rust, Wikimedia Commons `Bruine roest op tarwe (Puccinia recondita f.sp. tritici on Triticum aestivum).jpg` | `diagnosis`, crop wheat, disease "leaf rust", confidence high, evidence "orange pustules / rusty brown spots" | Correct |
| 3 | Grape black rot, Wikimedia Commons `Guignardia bidwellii (black rot) on grape 1.jpg` | `diagnosis`, crop uncertain, disease "Cercospora leaf spot", confidence medium | Wrong (missed black rot) |
| 4 | `Alternaria solani 1.jpg` (turned out to be a fruit with lesions, not a leaf) | `not_sure`, confidence low, "the photo does not show a leaf at all, but rather a fruit with dark lesions" | Correct refusal, but not a leaf test |
| 5 | Maize southern leaf blight `Bipolaris maydis ... 50952.jpg` (a whole-field shot) | `not_sure`, confidence low, "wide-angle view of a field rather than a single leaf close-up" | Correct refusal, but not a leaf test |

What this shows, honestly:

- Two clear leaf close-ups out of three were named correctly; one was wrong.
- The model refuses unsuitable photos instead of inventing a diagnosis, which is the behaviour
  the "not sure" state depends on.
- The test set is too small and two of five photos were the wrong kind of photo. A real
  accuracy test needs 5-6 leaf close-ups per crop, run against the deployed Worker.
- Free-tier availability was uneven: the model returned HTTP 503 "experiencing high demand"
  several times and needed a retry or the fallback model (`gemini-3.1-flash-lite`). The Worker
  retries once per model and then falls back, and returns a plain "model busy, try again"
  message rather than a wrong answer.
