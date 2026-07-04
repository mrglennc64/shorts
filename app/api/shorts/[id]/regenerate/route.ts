import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { model } = await req.json().catch(() => ({}));
  await db.short.findUniqueOrThrow({ where: { id } });
  await db.job.create({
    data: {
      type: "regenerate_script",
      shortId: id,
      payload: JSON.stringify({ model }),
    },
  });
  return NextResponse.json({ ok: true });
}
