// Minimal fetch-based AvatarForge client (avatar-narrated whole-video render)
// with a MOCK_AVATARFORGE mode so the pipeline can run without a live deployment.
//
// AvatarForge is async: submit a scene graph, get a job id back immediately,
// then poll GET /api/v1/jobs/{id} until it reaches a terminal status.

import fs from "fs";
import path from "path";
import { randomUUID } from "crypto";
import { Readable } from "stream";
import { ensureDir } from "./storage";
import type { ScriptContent } from "./types";

const BASE_URL = process.env.AVATARFORGE_BASE_URL ?? "";
const API_KEY = process.env.AVATARFORGE_API_KEY ?? "";

export function isMock() {
  return process.env.MOCK_AVATARFORGE === "1" || !API_KEY;
}

export type SubmitAvatarVideoParams = {
  title: string;
  segments: ScriptContent["segments"];
  avatarId: string;
  voiceId: string;
};

export type SubmitResult = { jobId: string; statusUrl: string; sceneGraph: unknown };

export type AvatarJobStatus = {
  status: "queued" | "submitted" | "synthesizing" | "rendering" | "compositing" | "completed" | "failed";
  progress: number;
  videoUrl?: string;
  durationSec?: number;
  error?: string;
};

/** Build the AvatarForge scene-graph request body: one Scene per script segment. */
export function buildSceneGraph(params: SubmitAvatarVideoParams) {
  return {
    title: params.title,
    dimension: { width: 1080, height: 1920 },
    fps: 30,
    test_mode: false,
    scenes: params.segments.map((seg) => ({
      avatar_layer: {
        avatar_id: params.avatarId,
        mode: "base_video",
        scale: 1,
        position: "center",
      },
      voice_track: {
        voice_id: params.voiceId,
        input_text: seg.text,
        language: "en",
        speed: 1,
        pitch: 0,
      },
      background: { color: "#000000" },
      overlays: [],
      captions: false,
    })),
  };
}

export async function submitAvatarVideo(params: SubmitAvatarVideoParams): Promise<SubmitResult> {
  const sceneGraph = buildSceneGraph(params);
  if (isMock()) {
    const jobId = `mock-job-${randomUUID()}`;
    mockJobStartTimes.set(jobId, Date.now());
    return { jobId, statusUrl: `mock://jobs/${jobId}`, sceneGraph };
  }
  const res = await fetch(`${BASE_URL}/api/v1/generate-avatar-video`, {
    method: "POST",
    headers: {
      "X-Api-Key": API_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(sceneGraph),
  });
  if (res.status !== 202) {
    const body = await res.text();
    throw new Error(`AvatarForge submit ${res.status}: ${body.slice(0, 500)}`);
  }
  const data = await res.json();
  return { jobId: data.job_id, statusUrl: data.status_url, sceneGraph };
}

export async function getAvatarJobStatus(jobId: string): Promise<AvatarJobStatus> {
  if (isMock() && jobId.startsWith("mock-job-")) {
    return mockJobStatus(jobId);
  }
  const res = await fetch(`${BASE_URL}/api/v1/jobs/${jobId}`, {
    headers: { "X-Api-Key": API_KEY },
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`AvatarForge status ${res.status}: ${body.slice(0, 500)}`);
  }
  const data = await res.json();
  const progressByStatus: Record<string, number> = {
    queued: 0,
    submitted: 0,
    synthesizing: 0.2,
    rendering: 0.5,
    compositing: 0.85,
    completed: 1,
    failed: 0,
  };
  return {
    status: data.status,
    progress: progressByStatus[data.status] ?? 0,
    videoUrl: data.video_url,
    durationSec: data.duration_sec,
    error: data.error,
  };
}

export async function downloadAvatarVideo(url: string, destPath: string): Promise<void> {
  ensureDir(path.dirname(destPath));
  if (isMock() || url.startsWith("mock://")) {
    fs.writeFileSync(destPath, Buffer.from("mock avatar render placeholder"));
    return;
  }
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`AvatarForge download failed: ${res.status}`);
  await new Promise<void>((resolve, reject) => {
    const out = fs.createWriteStream(destPath);
    Readable.fromWeb(res.body as any)
      .pipe(out)
      .on("finish", resolve)
      .on("error", reject);
  });
}

// ---------- mock fixtures ----------
// Time-based status progression so the check_avatar_status poll/re-queue loop
// is actually exercised end-to-end (~15s of wall time) instead of completing instantly.

const mockJobStartTimes = new Map<string, number>();

function mockJobStatus(jobId: string): AvatarJobStatus {
  const startedAt = mockJobStartTimes.get(jobId) ?? Date.now();
  const elapsedSec = (Date.now() - startedAt) / 1000;
  if (elapsedSec < 2) return { status: "queued", progress: 0 };
  if (elapsedSec < 5) return { status: "synthesizing", progress: 0.2 };
  if (elapsedSec < 9) return { status: "rendering", progress: 0.5 };
  if (elapsedSec < 12) return { status: "compositing", progress: 0.85 };
  return {
    status: "completed",
    progress: 1,
    videoUrl: `mock://jobs/${jobId}/video.mp4`,
    durationSec: 12,
  };
}
