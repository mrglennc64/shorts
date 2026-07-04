import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const short = await db.short.findUniqueOrThrow({ where: { id } });
  if (!short.currentVersionId) {
    return NextResponse.json({ error: "No script version to approve" }, { status: 400 });
  }
  await db.short.update({ where: { id }, data: { status: "approved" } });
  await db.job.create({ data: { type: "plan_broll", shortId: id } });
  return NextResponse.json({ ok: true });
}
