import { z } from "zod";

export const SegmentSchema = z.object({
  kind: z.enum(["narration", "quote"]),
  speaker: z.string().optional(),
  text: z.string(),
});

export const FactCheckItemSchema = z.object({
  claim: z.string(),
  note: z.string(),
});

export const ScriptContentSchema = z.object({
  title: z.string(),
  segments: z.array(SegmentSchema).min(1),
  factCheck: z.array(FactCheckItemSchema).default([]),
});
export type ScriptContent = z.infer<typeof ScriptContentSchema>;

export const BrollPlanItemSchema = z.object({
  segIndex: z.number().int().min(0),
  timeRange: z.string().default(""),
  kind: z.enum([
    "motion-graphic",
    "animation",
    "source-receipt",
    "text-highlight",
    "ui-callout",
  ]),
  title: z.string(),
  rationale: z.string().default(""),
  prompt: z.string(),
  footagePrompts: z.array(z.string()).default([]),
  durationSec: z.number().int().min(2).max(15).default(6),
});

export const BrollPlanSchema = z.object({
  items: z.array(BrollPlanItemSchema).min(1),
});
export type BrollPlan = z.infer<typeof BrollPlanSchema>;

export type QaResult = {
  compilePassed?: boolean;
  renderPassed?: boolean;
  fileVerified?: boolean;
  width?: number;
  height?: number;
  renderMs?: number;
  error?: string;
};

// Words-per-second for read-time estimation (conversational pace).
export const WORDS_PER_SEC = 2.5;

export function countWords(content: ScriptContent): number {
  return content.segments
    .map((s) => s.text.split(/\s+/).filter(Boolean).length)
    .reduce((a, b) => a + b, 0);
}
