# Accuracy test: written before the run

Written 20 December 2026, 16:20 Cairo, before the measurement script was run on the photo set.

## The claim under test

"The vision model names the correct disease on a leaf photo often enough to be useful, and it
refuses to name a disease when the leaf is healthy."

## The bars, fixed in advance

The claim stays on the site only if both of these hold:

1. **Diseased leaves: at least 70% named correctly.** Top-1: the disease the model names must be
   the disease the photo is labelled with. A refusal on a diseased leaf counts as a miss.
2. **Healthy leaves: at least 70% answered "not_sure".** A healthy leaf that gets a disease name
   counts as a miss, because that is the failure that would make a farmer spray for nothing.

If either bar is missed, the site publishes the measured numbers, drops the accuracy claim, and
says which part failed. No rounding up, no "approximately", no figure taken from another project.

## The test set

- 48 public photos from the PlantVillage dataset (github.com/spMohanty/PlantVillage-Dataset,
  `raw/color`), six per class. They are pinned by file name in `evidence/fetch-photos.mjs`, which
  downloads them into `evidence/photos-heldout/`; they are not stored in this repository.
- Six diseased classes: tomato late blight, tomato early blight, tomato Septoria leaf spot,
  potato late blight, potato early blight, grape black rot.
- Two healthy classes: tomato healthy, potato healthy. These are scored as correct only when the
  model answers `not_sure`.
- These photos were not used while the prompt was written. The prompt was tuned on five different
  public photos (Wikimedia Commons) earlier the same day; those are recorded in
  `test-results-2026-12-20.md` and are not part of this set.

## How it is run

`node evidence/accuracy.mjs evidence/photos` with `GEMINI_API_KEY` set in the environment. The
script uses the exact prompt and the exact JSON schema from `worker.js`, temperature 0.1, one call
per photo, and the same primary and fallback models the Worker uses. A photo that returns a valid
answer is never re-rolled. Results are written to `evidence/accuracy-results.json`.

## What this test cannot show

- It is not field accuracy. These are curated close-ups from one dataset, mostly one country, and
  the model has seen the internet; some of these images may be familiar to it.
- It covers six diseases. The reference table has nine; wheat rust, rice bacterial blight and
  cucurbit downy mildew are not measured here because this dataset has no wheat or rice leaves.
- It says nothing about a phone photo taken in poor light. That is what the photo-quality gate is
  for, and the gate is not part of this test.
