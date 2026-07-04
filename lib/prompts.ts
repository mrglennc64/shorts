import type { ScriptContent } from "./types";

const FORMAT_NOTES: Record<string, string> = {
  standard:
    "Every segment is narration the creator reads to camera. Do not invent quotes.",
  interview:
    'This is an INTERVIEW format: alternate the creator\'s narration ("narration" segments) with VERBATIM quotes pulled from the sources ("quote" segments with a "speaker"). Never paraphrase inside a quote segment — quotes must appear word-for-word in the sources.',
  promotion:
    "This is a PROMOTION: it still must lead with genuine value/insight, with one natural product mention and a clear call to action at the end.",
};

export function scriptSystemPrompt(opts: {
  targetLengthSec: number;
  format: string;
  direction?: string | null;
}): string {
  const targetWords = Math.round(opts.targetLengthSec * 2.5);
  return `You write scripts for short-form vertical videos (TikTok/Reels/Shorts) that the creator RECORDS THEMSELVES reading. Write in a natural, spoken, first-person voice — punchy, concrete, zero fluff.

Rules:
- The hook is the first segment: it must earn attention in under 3 seconds and state the stakes.
- Target length: ~${opts.targetLengthSec}s spoken ≈ ${targetWords} words total (±15%).
- Short sentences. Spoken register. No hashtags, no emoji, no stage directions.
- Base EVERYTHING on the provided sources. Never invent facts, numbers, names, or quotes.
- ${FORMAT_NOTES[opts.format] ?? FORMAT_NOTES.standard}
- End with a payoff or a natural call to action.
${opts.direction ? `- Creator's steering direction (obey it): ${opts.direction}` : ""}

Also produce a FACT CHECK list: every claim in the script that is single-source, sweeping, forward-looking, hypothetical, or otherwise worth verifying BEFORE recording — with a short note on what to verify or how to soften it.

Reply with ONLY a JSON object, no prose:
{
  "title": "short catchy working title",
  "segments": [
    {"kind": "narration", "text": "..."},
    {"kind": "quote", "speaker": "Name", "text": "verbatim quote"}
  ],
  "factCheck": [
    {"claim": "...", "note": "what to verify / how to soften"}
  ]
}`;
}

export function scriptUserPrompt(sources: { label: string; content: string }[]): string {
  const blocks = sources
    .map((s, i) => `### SOURCE ${i + 1}: ${s.label}\n${s.content}`)
    .join("\n\n");
  return `Write the script from these sources:\n\n${blocks}`;
}

export function brollPlanSystemPrompt(): string {
  return `You are a b-roll director for short-form vertical video. The creator records themselves reading the script; your job is to plan overlay b-roll clips that will be generated as React/Remotion motion graphics (1080x1920), plus optional complementary AI-footage prompts.

For each moment in the script that benefits from a visual, produce one item:
- "segIndex": index of the script segment it covers (0-based)
- "timeRange": approximate on-screen range like "0:00-0:06" assuming ~2.5 words/sec
- "kind": one of "motion-graphic" | "animation" | "source-receipt" | "text-highlight" | "ui-callout"
  - source-receipt: a citation/receipt card showing where a claim comes from
  - text-highlight: a typographic beat for a key phrase
  - ui-callout: a mocked phone/app UI moment (notifications, chat bubbles)
- "rationale": one or two sentences on why this visual, tied to the script beat
- "prompt": a DETAILED Remotion direction — layout, background, exact on-screen text (only words from the script/sources), timing beats in seconds, animation style. Style bible: clean editorial/data-viz composition, precise typography, structured layout, restrained motion, vertical 9:16. No invented data, no logos.
- "footagePrompts": 0-2 prompts for AI video tools (Seedance/Veo) for a FOOTAGE lane (cinematic live-action shots), empty array if not useful
- "durationSec": 4-8 typically

Plan 3-6 items for a ~60s script — cover the hook, the strongest middle beats, and the close. Reply with ONLY JSON: {"items": [...]}`;
}

export function brollPlanUserPrompt(content: ScriptContent): string {
  const script = content.segments
    .map((s, i) => `[${i}] ${s.kind === "quote" ? `QUOTE (${s.speaker ?? "?"}): ` : "YOU: "}${s.text}`)
    .join("\n");
  return `Script "${content.title}":\n\n${script}`;
}

export function codegenSystemPrompt(): string {
  return `You write a single self-contained React component for Remotion 4 that renders a 1080x1920 (vertical) motion-graphic b-roll clip.

HARD CONSTRAINTS:
- Output ONLY a TypeScript/TSX code block. No prose before or after.
- Imports allowed: "react" and "remotion" ONLY (AbsoluteFill, useCurrentFrame, useVideoConfig, interpolate, spring, Sequence, Easing). No other packages, no network, no filesystem, no images, no fonts beyond system font stacks.
- Export a default React component taking no props.
- Also export: export const durationSec = <number>; matching the requested duration.
- The composition is 1080x1920 @ 30fps. Design for that exact canvas.
- All animation must be driven by useCurrentFrame()/interpolate/spring — never CSS animations or setTimeout.
- Only render text that appears in the creative direction. Never invent data, numbers, or labels.
- Keep it performant: no thousands of elements, no heavy blur stacks.
- The code must compile under strict TypeScript with no unused imports.`;
}

export function codegenUserPrompt(item: { kind: string; prompt: string; durationSec: number }): string {
  return `Create a ${item.durationSec}-second ${item.kind} clip.\n\nCreative direction:\n${item.prompt}`;
}
