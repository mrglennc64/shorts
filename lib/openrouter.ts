// Minimal fetch-based OpenRouter client with usage/cost accounting and a
// MOCK_LLM mode so the whole pipeline can run without an API key.

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export type ChatResult = {
  text: string;
  tokensIn: number;
  tokensOut: number;
  costUsd: number;
  model: string;
};

const OPENROUTER_URL = "https://openrouter.ai/api/v1";

export function isMock() {
  return process.env.MOCK_LLM === "1" || !process.env.OPENROUTER_API_KEY;
}

export async function chat(
  model: string,
  messages: ChatMessage[],
  opts: { maxTokens?: number; temperature?: number; mockKind?: string } = {}
): Promise<ChatResult> {
  if (isMock()) {
    return mockChat(model, messages, opts.mockKind);
  }
  const res = await fetch(`${OPENROUTER_URL}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "http://localhost:3000",
      "X-Title": "Shorts Maker",
    },
    body: JSON.stringify({
      model,
      messages,
      max_tokens: opts.maxTokens ?? 8000,
      temperature: opts.temperature ?? 0.7,
      usage: { include: true },
    }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`OpenRouter ${res.status}: ${body.slice(0, 500)}`);
  }
  const data = await res.json();
  const text: string = data.choices?.[0]?.message?.content ?? "";
  if (!text) throw new Error("OpenRouter returned an empty completion");
  return {
    text,
    tokensIn: data.usage?.prompt_tokens ?? 0,
    tokensOut: data.usage?.completion_tokens ?? 0,
    costUsd: data.usage?.cost ?? 0,
    model: data.model ?? model,
  };
}

/** Extract the first JSON object/array from an LLM reply (handles ``` fences). */
export function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fenced ? fenced[1] : text;
  const start = candidate.search(/[[{]/);
  if (start === -1) throw new Error("No JSON found in model reply");
  // Walk to the matching close bracket.
  const open = candidate[start];
  const close = open === "{" ? "}" : "]";
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < candidate.length; i++) {
    const ch = candidate[i];
    if (esc) { esc = false; continue; }
    if (ch === "\\") { esc = true; continue; }
    if (ch === '"') inStr = !inStr;
    if (inStr) continue;
    if (ch === open) depth++;
    if (ch === close) depth--;
    if (depth === 0) {
      return JSON.parse(candidate.slice(start, i + 1));
    }
  }
  throw new Error("Unbalanced JSON in model reply");
}

export type ModelInfo = { id: string; name: string; promptPrice: number; completionPrice: number };

let modelCache: { at: number; models: ModelInfo[] } | null = null;

export const CURATED_MODELS: ModelInfo[] = [
  { id: "anthropic/claude-sonnet-4.5", name: "Anthropic: Claude Sonnet 4.5", promptPrice: 3, completionPrice: 15 },
  { id: "anthropic/claude-opus-4.1", name: "Anthropic: Claude Opus 4.1", promptPrice: 15, completionPrice: 75 },
  { id: "openai/gpt-4o", name: "OpenAI: GPT-4o", promptPrice: 2.5, completionPrice: 10 },
  { id: "openai/gpt-4o-mini", name: "OpenAI: GPT-4o mini", promptPrice: 0.15, completionPrice: 0.6 },
  { id: "google/gemini-2.5-pro", name: "Google: Gemini 2.5 Pro", promptPrice: 1.25, completionPrice: 10 },
  { id: "mistralai/mistral-large", name: "Mistral Large", promptPrice: 2, completionPrice: 6 },
];

export async function listModels(): Promise<ModelInfo[]> {
  if (isMock()) return CURATED_MODELS;
  if (modelCache && Date.now() - modelCache.at < 10 * 60 * 1000) return modelCache.models;
  try {
    const res = await fetch(`${OPENROUTER_URL}/models`);
    const data = await res.json();
    const models: ModelInfo[] = (data.data ?? [])
      .map((m: { id: string; name?: string; pricing?: { prompt?: string; completion?: string } }) => ({
        id: m.id,
        name: m.name ?? m.id,
        promptPrice: parseFloat(m.pricing?.prompt ?? "0") * 1_000_000,
        completionPrice: parseFloat(m.pricing?.completion ?? "0") * 1_000_000,
      }))
      .sort((a: ModelInfo, b: ModelInfo) => a.name.localeCompare(b.name));
    modelCache = { at: Date.now(), models };
    return models;
  } catch {
    return CURATED_MODELS;
  }
}

// ---------- mock fixtures ----------

function mockChat(model: string, _messages: ChatMessage[], kind?: string): ChatResult {
  const base = { tokensIn: 1200, tokensOut: 800, costUsd: 0.012, model: `mock:${model}` };
  if (kind === "script") {
    return {
      ...base,
      text: JSON.stringify({
        title: "Qualcomm CEO: Agents Are the New Apps",
        segments: [
          { kind: "narration", text: "The CEO of Qualcomm — the chip company behind basically every phone — says apps are about to be replaced. By agents." },
          { kind: "quote", speaker: "Cristiano Amon", text: "the agent will understand your intentions and the agent now will basically go do things for you on your behalf" },
          { kind: "narration", text: "Okay, but what does that actually look like? Here's his example." },
          { kind: "quote", speaker: "Cristiano Amon", text: "Can I reschedule your spa appointment for you? yes. and we'll actually call right and negotiate a new time" },
          { kind: "narration", text: "Why is that such a big shift? Because a chatbot answers you. An agent works for you." },
          { kind: "narration", text: "And this is why the chip company cares. Follow for more AI news that actually matters." },
        ],
        factCheck: [
          { claim: "Every phone uses Qualcomm technology", note: "Sweeping single-source claim from the company's own CEO; soften or verify." },
          { claim: "The spa-rescheduling agent example", note: "A hypothetical scenario, not a demo of an existing product — frame as a prediction." },
        ],
      }),
    };
  }
  if (kind === "broll_plan") {
    return {
      ...base,
      text: JSON.stringify({
        items: [
          {
            segIndex: 0,
            timeRange: "0:00-0:06",
            kind: "motion-graphic",
            title: "Apps are about to be replaced. By agents.",
            rationale: "The hook needs a bold visual thesis: the familiar app-grid world literally being replaced by a single agent.",
            prompt: "Vertical 9:16, dark near-black background with a subtle radial vignette. A 4x6 grid of 24 anonymous rounded-square app icons assembles with a fast staggered pop-in, then tiles desaturate and stream as particles toward center forming a single glowing orb with a soft breathing pulse. The phrase 'apps are about to be replaced' fades in below in a bold condensed sans. No logos, no labels.",
            footagePrompts: ["Slow push-in on a hand holding a phone, home screen glowing in a dark room, shallow depth of field, cinematic"],
            durationSec: 6,
          },
          {
            segIndex: 4,
            timeRange: "0:24-0:32",
            kind: "text-highlight",
            title: "A chatbot answers you. An agent works for you.",
            rationale: "The core contrast of the script deserves a typographic beat.",
            prompt: "Vertical 9:16, cream background. Two lines of bold editorial type animate in sequence: 'A chatbot answers you.' slides up and settles, then 'An agent works for you.' stamps in larger with a subtle shake and an accent underline drawing left to right. Restrained motion, precise typography.",
            footagePrompts: [],
            durationSec: 5,
          },
        ],
      }),
    };
  }
  if (kind === "codegen") {
    return {
      ...base,
      text:
        "```tsx\n" +
        `import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";

export const durationSec = 6;

const GRID = 24;

export default function Clip() {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const t = frame / fps;
  const fadeOut = interpolate(frame, [durationInFrames - 12, durationInFrames], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ backgroundColor: "#080D12", justifyContent: "center", alignItems: "center", opacity: fadeOut }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 90px)", gap: 24 }}>
        {Array.from({ length: GRID }).map((_, i) => {
          const appear = interpolate(t, [i * 0.05, i * 0.05 + 0.3], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
          const dissolve = interpolate(t, [2.2 + i * 0.03, 2.8 + i * 0.03], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
          return (
            <div key={i} style={{
              width: 90, height: 90, borderRadius: 22,
              background: \`hsl(\${(i * 47) % 360} 60% \${55 * dissolve + 20}%)\`,
              opacity: appear * Math.max(dissolve, 0.08),
              transform: \`scale(\${0.6 + 0.4 * appear})\`,
            }} />
          );
        })}
      </div>
      <div style={{
        position: "absolute", width: 260, height: 260, borderRadius: "50%",
        background: "radial-gradient(circle, #7FD4FF 0%, #1B6EA8 55%, transparent 72%)",
        opacity: interpolate(t, [2.6, 3.4], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
        transform: \`scale(\${1 + 0.06 * Math.sin(t * 4)})\`,
        filter: "blur(2px)",
      }} />
      <div style={{
        position: "absolute", bottom: 380, fontFamily: "Arial, sans-serif", fontWeight: 800,
        fontSize: 56, color: "#F5F1E8", letterSpacing: -1, textAlign: "center", width: "80%",
        opacity: interpolate(t, [3.2, 3.8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
      }}>
        apps are about to be replaced
      </div>
    </AbsoluteFill>
  );
}
` +
        "\n```",
    };
  }
  return { ...base, text: "Mock reply" };
}
