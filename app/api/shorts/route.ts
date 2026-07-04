import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { extractFile } from "@/lib/ingest";

export async function GET() {
  const shorts = await db.short.findMany({
    orderBy: { updatedAt: "desc" },
    include: {
      _count: { select: { sources: true, versions: true } },
      brollItems: { select: { status: true } },
    },
  });
  return NextResponse.json(
    shorts.map((s) => ({
      ...s,
      brollRendered: s.brollItems.filter((b) => b.status === "rendered").length,
      brollTotal: s.brollItems.length,
      brollItems: undefined,
    }))
  );
}

export async function POST(req: Request) {
  const form = await req.formData();
  const urls = String(form.get("urls") ?? "")
    .split(/[\n,]+/)
    .map((u) => u.trim())
    .filter((u) => /^https?:\/\//.test(u));
  const text = String(form.get("text") ?? "").trim();
  const direction = String(form.get("direction") ?? "").trim() || null;
  const targetLengthSec = parseInt(String(form.get("targetLengthSec") ?? "60"), 10);
  const format = String(form.get("format") ?? "standard");
  const model = String(form.get("model") ?? "anthropic/claude-sonnet-4.5");
  const files = form.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);

  if (urls.length === 0 && !text && files.length === 0) {
    return NextResponse.json({ error: "Add at least one source" }, { status: 400 });
  }

  const short = await db.short.create({
    data: { direction, targetLengthSec, format, model, status: "draft" },
  });

  for (const url of urls) {
    await db.source.create({ data: { shortId: short.id, kind: "url", url } });
  }
  if (text) {
    await db.source.create({ data: { shortId: short.id, kind: "text", content: text } });
  }
  for (const file of files) {
    const buf = Buffer.from(await file.arrayBuffer());
    let content = "";
    try {
      content = await extractFile(file.name, buf);
    } catch (err) {
      content = "";
      console.error("File extraction failed:", file.name, err);
    }
    await db.source.create({
      data: { shortId: short.id, kind: "file", filename: file.name, content },
    });
  }

  await db.job.create({ data: { type: "ingest_and_script", shortId: short.id } });
  return NextResponse.json({ id: short.id });
}
