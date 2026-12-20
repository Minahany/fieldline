# Deploying the Fieldline route into the existing Baraka Worker

The Fieldline analysis needs one thing the site cannot hold: a Gemini key. The key already exists
as a secret on the `baraka-ai` Worker, in the Cloudflare account registered to
minahanyhilmy12@gmail.com. So instead of a second Worker with a second copy of the key, the
existing Worker gets one more route.

Nothing in Baraka's own code changes. `patch-worker.mjs` does exactly two things to the live file:

1. inserts one dispatch line as the first statement inside the existing `async fetch(request, env)`
   handler, so a request to `/fieldline/...` is answered by the new handler and everything else
   falls through to Baraka exactly as before;
2. appends `route.js` at the end of the file.

It refuses to run twice on the same file, and it stops with an error if it cannot find the fetch
handler, rather than guessing.

## What the route does

- `GET  /fieldline/api/health` — a plain health answer, no model call.
- `POST /fieldline/api/diagnose` — `{ image: base64 or data URL, mimeType }`. The image goes to the
  same Gemini models, with Fieldline's own prompt and JSON schema, and comes back as structured
  JSON: status, crop, disease, runner-up, confidence band, reason, evidence.
- CORS: only `https://minahany.github.io` is allowed. `OPTIONS` is answered for that origin.
- Nothing is stored. The response says `stored: false`.

The handler carries no disease table: the site attaches host crops, spread risk and the three
actions from `reference.js`, so the model still cannot write a fact or a treatment.

## The commands

Run from the repository root, with `CLOUDFLARE_API_TOKEN` set in the environment and
`ACCOUNT_ID` set to the account that holds `baraka-ai`.

```bash
# 1. read the live Worker exactly as it is now
curl -sS -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
  "https://api.cloudflare.com/client/v4/accounts/$ACCOUNT_ID/workers/scripts/baraka-ai/content" \
  -o /tmp/baraka-live.js

# 2. keep an untouched copy, then patch a second copy
cp /tmp/baraka-live.js /tmp/baraka-live-backup.js
node deploy/patch-worker.mjs /tmp/baraka-live.js /tmp/baraka-live-patched.js
node --check /tmp/baraka-live-patched.js

# 3. deploy the patched file to the same Worker, same name, same compatibility date
npx wrangler deploy /tmp/baraka-live-patched.js \
  --name baraka-ai \
  --compatibility-date "$(curl -sS -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
    "https://api.cloudflare.com/client/v4/accounts/$ACCOUNT_ID/workers/scripts/baraka-ai/settings" \
    | python3 -c 'import json,sys; print(json.load(sys.stdin)["result"]["compatibility_date"])')"

# 4. Baraka first: it must answer exactly as before
curl -sS -X POST https://baraka-ai.minahany.workers.dev/ \
  -H "Content-Type: application/json" \
  -d '{"prompt":"test","lang":"en"}' | head -c 400

# 5. then Fieldline's route
curl -sS https://baraka-ai.minahany.workers.dev/fieldline/api/health
```

The Worker's secrets are not touched by a script deploy: `GEMINI_API_KEY` stays where it is, and
nobody has to read it, print it or copy it.

## If anything looks wrong

`/tmp/baraka-live-backup.js` is the untouched file. Deploying it again with the same wrangler
command puts Baraka back exactly as it was.
