import { db } from "@/lib/db";
import { ScriptContentSchema } from "@/lib/types";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const short = await db.short.findUniqueOrThrow({ where: { id } });
  if (!short.currentVersionId) return new Response("No script yet", { status: 400 });
  const version = await db.scriptVersion.findUniqueOrThrow({
    where: { id: short.currentVersionId },
  });
  const content = ScriptContentSchema.parse(JSON.parse(version.contentJson));
  const lines: string[] = [`# ${content.title}`, ""];
  for (const seg of content.segments) {
    if (seg.kind === "quote") {
      lines.push(`**${(seg.speaker ?? "QUOTE").toUpperCase()}**`, "", `> "${seg.text}"`, "");
    } else {
      lines.push(`**YOU (RECORD THIS)**`, "", seg.text, "");
    }
  }
  if (content.factCheck.length) {
    lines.push("---", "", "## Fact check — verify before recording", "");
    for (const f of content.factCheck) lines.push(`- **${f.claim}** — ${f.note}`);
  }
  return new Response(lines.join("\n"), {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="${short.title.replace(/[^a-z0-9 -]/gi, "")}.md"`,
    },
  });
}
