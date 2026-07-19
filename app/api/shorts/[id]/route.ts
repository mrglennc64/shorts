import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ScriptContentSchema, countWords, WORDS_PER_SEC } from "@/lib/types";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  const { id } = await params;
  const short = await db.short.findUnique({
    where: { id },
    include: {
      sources: true,
      versions: { orderBy: { index: "desc" } },
      brollItems: { orderBy: { segIndex: "asc" } },
      avatarRenders: { orderBy: { createdAt: "desc" } },
      jobs: { orderBy: { createdAt: "desc" }, take: 30 },
    },
  });
  if (!short) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(short);
}

export async function PATCH(req: Request, { params }: Params) {
  const { id } = await params;
  const body = await req.json();
  const data: Record<string, unknown> = {};
  for (const key of ["rating", "inProduction", "archived", "title", "currentVersionId", "model"]) {
    if (body[key] !== undefined) data[key] = body[key];
  }
  if (body.content !== undefined) {
    // Edit of the current script version's content.
    const short = await db.short.findUniqueOrThrow({ where: { id } });
    if (!short.currentVersionId) {
      return NextResponse.json({ error: "No version to edit" }, { status: 400 });
    }
    const content = ScriptContentSchema.parse(body.content);
    const wordCount = countWords(content);
    await db.scriptVersion.update({
      where: { id: short.currentVersionId },
      data: {
        contentJson: JSON.stringify(content),
        wordCount,
        estReadSec: Math.round(wordCount / WORDS_PER_SEC),
      },
    });
    data.title = content.title;
  }
  const updated = await db.short.update({ where: { id }, data });
  return NextResponse.json(updated);
}

export async function DELETE(_req: Request, { params }: Params) {
  const { id } = await params;
  await db.short.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
