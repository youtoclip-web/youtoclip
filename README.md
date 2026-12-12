# YouToClip (ClipGenius AI)

YouToClip turns uploaded long-form videos into short, vertical clips. The application is built in this workspace and uses a Next.js web/API service, Supabase for auth and application data, a private Cloudflare R2 bucket for media, and a separately running Node worker for transcription and FFmpeg rendering.

## Local setup

1. Install Node.js 22 or newer.
2. Run `npm install`.
3. Copy `.env.example` to `.env.local` and fill in the required values. Keep secret keys server-side and out of Git.
4. Start the web app with `npm run dev`.
5. Start the background worker in a second terminal with `npm run worker:dev`.

The app deliberately reports missing integrations instead of simulating successful authentication, payments, uploads, or generated clips. The ₹49 pass stays disabled until `PASS_24H_MAX_VIDEO_SECONDS` is confirmed. The ₹199 package stays disabled until its expiry and final commercial rules are confirmed.

## Services and safety gates

- Supabase configuration fails closed unless the URL and `SUPABASE_PROJECT_REF` both match `gyztghqkcrakjogptgpp`. The connected Supabase MCP did not expose an independently verifiable reference, so migrations are local only and must not be applied until the target is independently verified.
- The app is pinned to the supplied private R2 account and `youtoclip-media` bucket. Direct browser multipart uploads require CORS. The attempted local-only CORS update was rejected by Cloudflare with HTTP 403, error code 10000 (`Authentication error`); the connected Cloudflare identity lacks permission to write bucket CORS. No CORS change was made. Grant the required R2 bucket CORS write permission, then configure only approved origins.
- OpenAI, Razorpay test credentials, R2 S3 access keys, Supabase publishable/secret keys, Supabase SMS delivery, and an always-on worker host must be configured before their corresponding flows can run end-to-end. No secret values are included in this repository.
- The ₹49 plan requires a confirmed maximum duration and an explicit database catalog update before sale. The ₹199 plan remains disabled until its expiry and commercial rules are confirmed. GST and payment-fee rules are not assumed.
- GitHub metadata confirms `youtoclip-web/youtoclip` is empty with default branch `main`. The local worktree started without a remote or commits; the initial commit and push are pending final local checks.
- No hosting target was present or independently verified, so there is no deployment configuration. Do not deploy until the worker, secrets, database migrations, CORS origin, legal business details, and hosting target are configured.

## Architecture

- `app/`: public pages, signed-in dashboard, admin views, and server route handlers.
- `lib/`: Supabase clients, environment validation, entitlements, R2 signing, payments, and API guards.
- `worker/`: leased background jobs, speech transcription, sampled-frame visual analysis, AI moment selection, FFmpeg rendering, retry/refund behavior, and object cleanup.
- `supabase/migrations/`: user-owned schema, RLS policies, atomic usage reservations/refunds, payment activation, rate limiting, and cleanup leases. These files have not been applied remotely.

The admin area is protected by a server-side user allowlist/database grant and TOTP AAL2 by default. It grants no administrator by default. Configure a verified user through a trusted operator path before use.

## Verification

`npm run lint`, `npm run typecheck`, `npm test`, and `npm run build` are the local checks. Database writes and deployment are intentionally gated on service identity/configuration checks.

