import path from "path";
import { db } from "../lib/db";
import { chat, extractJson } from "../lib/openrouter";
import { extractUrl } from "../lib/ingest";
import {
  scriptSystemPrompt,
  scriptUserPrompt,
  brollPlanSystemPrompt,
  brollPlanUserPrompt,
  codegenSystemPrompt,
  codegenUserPrompt,
} from "../lib/prompts";
import {
  ScriptContentSchema,
  BrollPlanSchema,
  countWords,
  WORDS_PER_SEC,
  type QaResult,
} from "../lib/types";
import { storagePath, relToStorage } from "../lib/storage";
import {
  validateGeneratedCode,
  writeGeneratedComponent,
  renderBrollClip,
} from "./render";
import {
  submitAvatarVideo,
  getAvatarJobStatus,
  downloadAvatarVideo,
} from "../lib/avatarforge";

const MAX_AVATAR_POLL_ATTEMPTS = 60; // ~15 min at an 8s poll interval

type JobCtx = {
  jobId: string;
  shortId: string;
  payload: Record<string, unknown>;
  setProgress: (p: number) => Promise<void>;
};

async function generateVersion(shortId: string, model: string, setProgress: JobCtx["setProgress"]) {
  const short = await db.short.findUniqueOrThrow({
    where: { id: shortId },
    include: { sources: true, versions: true },
  });
  const sources = short.sources.map((s) => ({
    label: s.kind === "url" ? s.url ?? "url" : s.filename ?? "pasted text",
    content: s.content,
  }));
  await setProgress(0.4);
  const result = await chat(
    model,
    [
      {
        role: "system",
        content: scriptSystemPrompt({
          targetLengthSec: short.targetLengthSec,
          format: short.format,
          direction: short.direction,
        }),
      },
      { role: "user", content: scriptUserPrompt(sources) },
    ],
    { mockKind: "script" }
  );
  const content = ScriptContentSchema.parse(extractJson(result.text));
  const wordCount = countWords(content);
  await setProgress(0.85);
  const version = await db.scriptVersion.create({
    data: {
      shortId,
      index: short.versions.length + 1,
      model,
      contentJson: JSON.stringify(content),
      wordCount,
      estReadSec: Math.round(wordCount / WORDS_PER_SEC),
      tokensIn: result.tokensIn,
      tokensOut: result.tokensOut,
      costUsd: result.costUsd,
    },
  });
  await db.short.update({
    where: { id: shortId },
    data: {
      title: content.title,
      model,
      status: "script_ready",
      currentVersionId: version.id,
      costUsd: { increment: result.costUsd },
      tokensUsed: { increment: result.tokensIn + result.tokensOut },
      error: null,
    },
  });
}

export async function ingestAndScript(ctx: JobCtx) {
  const short = await db.short.findUniqueOrThrow({
    where: { id: ctx.shortId },
    include: { sources: true },
  });
  await db.short.update({ where: { id: short.id }, data: { status: "scripting" } });

  // Fetch URL sources that haven't been extracted yet.
  const urlSources = short.sources.filter((s) => s.kind === "url" && !s.content);
  for (let i = 0; i < urlSources.length; i++) {
    const s = urlSources[i];
    const content = await extractUrl(s.url!);
    await db.source.update({ where: { id: s.id }, data: { content } });
    await ctx.setProgress(0.3 * ((i + 1) / urlSources.length));
  }
  await generateVersion(short.id, short.model, ctx.setProgress);
}

export async function regenerateScript(ctx: JobCtx) {
  const model = (ctx.payload.model as string) ?? undefined;
  const short = await db.short.findUniqueOrThrow({ where: { id: ctx.shortId } });
  await db.short.update({ where: { id: short.id }, data: { status: "scripting" } });
  await generateVersion(short.id, model ?? short.model, ctx.setProgress);
}

export async function planBroll(ctx: JobCtx) {
  const short = await db.short.findUniqueOrThrow({ where: { id: ctx.shortId } });
  if (!short.currentVersionId) throw new Error("No approved script version");
  const version = await db.scriptVersion.findUniqueOrThrow({
    where: { id: short.currentVersionId },
  });
  await db.short.update({ where: { id: short.id }, data: { status: "planning_broll" } });
  const content = ScriptContentSchema.parse(JSON.parse(version.contentJson));
  await ctx.setProgress(0.3);
  const result = await chat(
    short.model,
    [
      { role: "system", content: brollPlanSystemPrompt() },
      { role: "user", content: brollPlanUserPrompt(content) },
    ],
    { mockKind: "broll_plan" }
  );
  const plan = BrollPlanSchema.parse(extractJson(result.text));
  await ctx.setProgress(0.8);
  await db.brollItem.deleteMany({ where: { shortId: short.id, versionId: version.id } });
  for (const item of plan.items) {
    await db.brollItem.create({
      data: {
        shortId: short.id,
        versionId: version.id,
        segIndex: item.segIndex,
        timeRange: item.timeRange,
        kind: item.kind,
        title: item.title,
        rationale: item.rationale,
        prompt: item.prompt,
        footagePrompts: JSON.stringify(item.footagePrompts),
        durationSec: item.durationSec,
      },
    });
  }
  await db.short.update({
    where: { id: short.id },
    data: {
      status: "broll_planned",
      costUsd: { increment: result.costUsd },
      tokensUsed: { increment: result.tokensIn + result.tokensOut },
    },
  });
}

function extractCodeBlock(text: string): string {
  const fenced = text.match(/```(?:tsx|typescript|ts|jsx)?\s*([\s\S]*?)```/);
  return (fenced ? fenced[1] : text).trim();
}

export async function generateBroll(ctx: JobCtx) {
  const itemId = ctx.payload.brollItemId as string;
  const item = await db.brollItem.findUniqueOrThrow({ where: { id: itemId } });
  const short = await db.short.findUniqueOrThrow({ where: { id: item.shortId } });
  await db.brollItem.update({
    where: { id: itemId },
    data: { status: "generating", error: null },
  });

  const qa: QaResult = {};
  try {
    const result = await chat(
      short.model,
      [
        { role: "system", content: codegenSystemPrompt() },
        {
          role: "user",
          content: codegenUserPrompt({
            kind: item.kind,
            prompt: item.prompt,
            durationSec: item.durationSec,
          }),
        },
      ],
      { mockKind: "codegen", temperature: 0.4 }
    );
    await ctx.setProgress(0.25);
    const code = extractCodeBlock(result.text);
    validateGeneratedCode(code);
    const componentId = `broll_${itemId}`;
    const componentPath = writeGeneratedComponent(componentId, code);
    qa.compilePassed = true; // confirmed for real by bundle() below

    const outputLocation = storagePath("renders", short.id, `${itemId}.mp4`);
    const { renderMs } = await renderBrollClip({
      componentId,
      outputLocation,
      onProgress: (p) => void ctx.setProgress(0.3 + p * 0.65).catch(() => {}),
    });
    qa.renderPassed = true;
    qa.renderMs = renderMs;
    qa.width = 1080;
    qa.height = 1920;
    const fs = await import("fs");
    qa.fileVerified = fs.existsSync(outputLocation) && fs.statSync(outputLocation).size > 10_000;

    await db.brollItem.update({
      where: { id: itemId },
      data: {
        status: "rendered",
        componentPath: path.relative(process.cwd(), componentPath),
        outputPath: relToStorage(outputLocation),
        qaJson: JSON.stringify(qa),
      },
    });
    await db.short.update({
      where: { id: short.id },
      data: {
        costUsd: { increment: result.costUsd },
        tokensUsed: { increment: result.tokensIn + result.tokensOut },
      },
    });
    const remaining = await db.brollItem.count({
      where: { shortId: short.id, versionId: item.versionId, status: { not: "rendered" } },
    });
    if (remaining === 0) {
      await db.short.update({ where: { id: short.id }, data: { status: "rendered" } });
    }
  } catch (err) {
    qa.error = err instanceof Error ? err.message : String(err);
    if (qa.compilePassed === undefined) qa.compilePassed = false;
    else qa.renderPassed = false;
    await db.brollItem.update({
      where: { id: itemId },
      data: { status: "failed", error: qa.error, qaJson: JSON.stringify(qa) },
    });
    throw err;
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Submits the whole script to AvatarForge as one scene graph, then hands off
 * to check_avatar_status for polling — this handler must return quickly so it
 * doesn't occupy the worker's only slot for the render's full duration. */
export async function generateAvatar(ctx: JobCtx) {
  const renderId = ctx.payload.avatarRenderId as string;
  const render = await db.avatarRender.findUniqueOrThrow({ where: { id: renderId } });
  const version = await db.scriptVersion.findUniqueOrThrow({ where: { id: render.versionId } });
  const content = ScriptContentSchema.parse(JSON.parse(version.contentJson));

  const { jobId, sceneGraph } = await submitAvatarVideo({
    title: content.title,
    segments: content.segments,
    avatarId: render.avatarId,
    voiceId: render.voiceId,
  });

  await db.avatarRender.update({
    where: { id: renderId },
    data: {
      externalJobId: jobId,
      status: "submitted",
      sceneGraphJson: JSON.stringify(sceneGraph),
    },
  });
  await db.job.create({
    data: {
      type: "check_avatar_status",
      shortId: ctx.shortId,
      payload: JSON.stringify({ avatarRenderId: renderId, pollCount: 0 }),
    },
  });
}

/** Polls AvatarForge once, then either finalizes the render or re-enqueues
 * itself — this is what avoids blocking the worker for the whole render duration. */
export async function checkAvatarStatus(ctx: JobCtx) {
  const renderId = ctx.payload.avatarRenderId as string;
  const pollCount = (ctx.payload.pollCount as number) ?? 0;
  await sleep(8000);

  const render = await db.avatarRender.findUniqueOrThrow({ where: { id: renderId } });
  if (render.status === "completed" || render.status === "failed") return; // already finalized

  // A transient error here (e.g. network blip) is treated the same as a non-terminal
  // status below — re-enqueue and try again — rather than throwing, which would leave
  // the render stuck forever since check_avatar_status is excluded from the generic
  // Job-failure -> Short-failure propagation in runJob.
  let jobStatus: Awaited<ReturnType<typeof getAvatarJobStatus>> | null = null;
  try {
    jobStatus = await getAvatarJobStatus(render.externalJobId!);
  } catch (err) {
    console.error(`[worker] check_avatar_status poll failed for ${renderId}:`, err);
  }
  if (jobStatus) {
    await db.avatarRender.update({
      where: { id: renderId },
      data: { status: jobStatus.status, progress: jobStatus.progress },
    });
  }

  if (jobStatus?.status === "completed") {
    const outputLocation = storagePath("renders", render.shortId, `${renderId}.mp4`);
    await downloadAvatarVideo(jobStatus.videoUrl!, outputLocation);
    await db.avatarRender.update({
      where: { id: renderId },
      data: {
        status: "completed",
        outputPath: relToStorage(outputLocation),
        durationSec: jobStatus.durationSec,
      },
    });
    await db.short.update({ where: { id: render.shortId }, data: { status: "avatar_ready" } });
    return;
  }

  if (jobStatus?.status === "failed") {
    const error = jobStatus.error ?? "AvatarForge render failed";
    await db.avatarRender.update({ where: { id: renderId }, data: { status: "failed", error } });
    await db.short.update({ where: { id: render.shortId }, data: { status: "approved", error } });
    return;
  }

  if (pollCount + 1 >= MAX_AVATAR_POLL_ATTEMPTS) {
    const error = "Timed out waiting for AvatarForge";
    await db.avatarRender.update({ where: { id: renderId }, data: { status: "failed", error } });
    await db.short.update({ where: { id: render.shortId }, data: { status: "approved", error } });
    return;
  }

  await db.job.create({
    data: {
      type: "check_avatar_status",
      shortId: ctx.shortId,
      payload: JSON.stringify({ avatarRenderId: renderId, pollCount: pollCount + 1 }),
    },
  });
}
