import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const item = await db.brollItem.findUniqueOrThrow({ where: { id } });
  if (body.prompt) {
    await db.brollItem.update({ where: { id }, data: { prompt: body.prompt } });
  }
  await db.brollItem.update({ where: { id }, data: { status: "planned", error: null } });
  await db.job.create({
    data: {
      type: "generate_broll",
      shortId: item.shortId,
      payload: JSON.stringify({ brollItemId: id }),
    },
  });
  return NextResponse.json({ ok: true });
}
