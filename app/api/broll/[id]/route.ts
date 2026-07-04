import { NextResponse } from "next/server";
import { db } from "@/lib/db";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Params) {
  const { id } = await params;
  const body = await req.json();
  const data: Record<string, unknown> = {};
  if (body.decision !== undefined) data.decision = body.decision; // keep | reject | winner | null
  if (body.prompt !== undefined) data.prompt = body.prompt;
  const item = await db.brollItem.update({ where: { id }, data });
  return NextResponse.json(item);
}
