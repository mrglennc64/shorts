// Job worker: polls the Job table and executes pipeline stages.
// Run with: npm run worker
try {
  process.loadEnvFile();
} catch {
  // no .env file — rely on ambient environment
}

import { db, ensureWal } from "../lib/db";
import {
  ingestAndScript,
  regenerateScript,
  planBroll,
  generateBroll,
  generateAvatar,
  checkAvatarStatus,
} from "./handlers";

const POLL_MS = 2000;
const MAX_ATTEMPTS = 2;

const handlers: Record<
  string,
  (ctx: {
    jobId: string;
    shortId: string;
    payload: Record<string, unknown>;
    setProgress: (p: number) => Promise<void>;
  }) => Promise<void>
> = {
  ingest_and_script: ingestAndScript,
  regenerate_script: regenerateScript,
  plan_broll: planBroll,
  generate_broll: generateBroll,
  generate_avatar: generateAvatar,
  check_avatar_status: checkAvatarStatus,
  ping: async ({ setProgress }) => {
    await setProgress(0.5);
    await new Promise((r) => setTimeout(r, 500));
  },
};

async function claimNextJob() {
  const job = await db.job.findFirst({
    where: { status: "queued" },
    orderBy: { createdAt: "asc" },
  });
  if (!job) return null;
  const { count } = await db.job.updateMany({
    where: { id: job.id, status: "queued" },
    data: { status: "running", startedAt: new Date(), attempts: { increment: 1 } },
  });
  return count === 1 ? job : null;
}

async function runJob(job: { id: string; type: string; shortId: string | null; payload: string; attempts: number }) {
  const handler = handlers[job.type];
  const setProgress = async (p: number) => {
    await db.job.update({ where: { id: job.id }, data: { progress: Math.min(1, p) } });
  };
  try {
    if (!handler) throw new Error(`Unknown job type: ${job.type}`);
    console.log(`[worker] ${job.type} ${job.id} started`);
    await handler({
      jobId: job.id,
      shortId: job.shortId ?? "",
      payload: JSON.parse(job.payload || "{}"),
      setProgress,
    });
    await db.job.update({
      where: { id: job.id },
      data: { status: "done", progress: 1, finishedAt: new Date(), error: null },
    });
    console.log(`[worker] ${job.type} ${job.id} done`);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[worker] ${job.type} ${job.id} FAILED: ${message}`);
    const retry = job.attempts + 1 < MAX_ATTEMPTS;
    await db.job.update({
      where: { id: job.id },
      data: retry
        ? { status: "queued", error: message }
        : { status: "failed", error: message, finishedAt: new Date() },
    });
    if (
      !retry &&
      job.shortId &&
      job.type !== "generate_broll" &&
      job.type !== "generate_avatar" &&
      job.type !== "check_avatar_status"
    ) {
      await db.short
        .update({ where: { id: job.shortId }, data: { status: "failed", error: message } })
        .catch(() => {});
    }
  }
}

async function main() {
  await ensureWal();
  console.log("[worker] started, polling every", POLL_MS, "ms");
  // Reset jobs orphaned by a previous crash.
  await db.job.updateMany({ where: { status: "running" }, data: { status: "queued" } });
  for (;;) {
    try {
      const job = await claimNextJob();
      if (job) {
        await runJob(job as Parameters<typeof runJob>[0]);
        continue; // check immediately for the next one
      }
    } catch (err) {
      console.error("[worker] loop error:", err);
    }
    await new Promise((r) => setTimeout(r, POLL_MS));
  }
}

main();
