import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const short = await db.short.findUniqueOrThrow({ where: { id } });
  if (!short.currentVersionId) {
    return NextResponse.json({ error: "No script version to render" }, { status: 400 });
  }
  const body = await req.json().catch(() => ({}));
  const avatarId = body.avatarId || process.env.AVATARFORGE_DEFAULT_AVATAR_ID;
  const voiceId = body.voiceId || process.env.AVATARFORGE_DEFAULT_VOICE_ID;
  if (!avatarId || !voiceId) {
    return NextResponse.json({ error: "No avatarId/voiceId configured" }, { status: 400 });
  }

  const render = await db.avatarRender.create({
    data: {
      shortId: id,
      versionId: short.currentVersionId,
      avatarId,
      voiceId,
      status: "queued",
    },
  });
  await db.short.update({ where: { id }, data: { status: "generating_avatar", error: null } });
  await db.job.create({
    data: {
      type: "generate_avatar",
      shortId: id,
      payload: JSON.stringify({ avatarRenderId: render.id }),
    },
  });
  return NextResponse.json({ ok: true, avatarRenderId: render.id });
}
