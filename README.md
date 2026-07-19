# Shorts Maker

Scripts first — b-roll after approval. An internal dashboard that turns sources (URLs, pasted text, PDFs/transcripts) into a short-form video script written in your voice, with a fact-check panel, script versions, and per-script cost tracking. You record the script yourself via the built-in teleprompter. After approval it plans b-roll and generates each clip as an LLM-written Remotion motion graphic (1080×1920 MP4) plus complementary AI-footage prompts (Seedance/Veo) to copy into external tools.

## Run

```bash
npm install
npx prisma migrate dev   # first time only
npm run all              # web (next dev) + job worker together
```

Open the printed localhost URL (port 3000, or the next free port). Log in with `AUTH_PASSWORD` from `.env` (default `shortform`).

## Configuration (.env)

| Key | Meaning |
|---|---|
| `OPENROUTER_API_KEY` | OpenRouter key — enables real script/b-roll generation with any model |
| `MOCK_LLM` | `1` = run the whole pipeline with canned fixtures, no key or spend needed |
| `AUTH_PASSWORD` | shared team password |
| `SESSION_SECRET` | 32+ char random string for session cookies |
| `STORAGE_DIR` | where rendered clips are written (keep the path short) |
| `AVATARFORGE_BASE_URL` | Base URL of an AvatarForge deployment, e.g. `https://heyg.usesmpt.com` |
| `AVATARFORGE_API_KEY` | Shared `X-Api-Key` value AvatarForge's gateway expects |
| `AVATARFORGE_DEFAULT_AVATAR_ID` | Pre-registered avatar to use for avatar-video renders |
| `AVATARFORGE_DEFAULT_VOICE_ID` | Pre-registered cloned voice to use for avatar-video renders |
| `MOCK_AVATARFORGE` | `1` = run the avatar-video pipeline with canned fixtures/timers, no key or network needed |

Set `MOCK_LLM=""` once you add a real key. Same for `MOCK_AVATARFORGE` once AvatarForge is deployed and an avatar+voice are registered.

## How it works

1. **/new** — sources + steering direction + target length + format (promotion/interview) + model (OpenRouter dropdown).
2. Worker job `ingest_and_script` fetches URLs, parses files, and writes the script as segments — `YOU (RECORD THIS)` narration and verbatim `QUOTE` segments — plus a fact-check list. Each generation is a stored version; regenerate with any model.
3. **Approve** → worker plans b-roll per segment (kind, rationale, detailed Remotion prompt, footage prompts).
4. **Generate** per item → LLM writes a Remotion TSX component (imports restricted to `react` + `remotion`), the worker registers it, bundles, renders an MP4, and records QA (compile/render/file checks).
5. **Library** (`/`) — stats, search, ratings, Set Production, Archive.

Two processes in dev: the Next app and `worker/index.ts` (job poller). Renders happen in the worker; Remotion downloads its own headless Chrome on first render.

## Notes

- Remotion bundles its own ffmpeg — do not install ffmpeg manually.
- Remotion's static server is pinned to port 4599 during renders (avoids clashing with other local dev servers).
- Generated components land in `remotion/generated/` (gitignored); inspect them there when a render fails QA.
- Open `npm run studio` to iterate on compositions in Remotion Studio.
