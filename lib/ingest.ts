// Source ingestion: URLs are fetched and stripped to text, files are parsed
// by extension (PDF via pdf-parse, everything else treated as text).

export async function extractUrl(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (ShortsMaker internal tool)" },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`Fetch failed ${res.status} for ${url}`);
  const contentType = res.headers.get("content-type") ?? "";
  if (contentType.includes("pdf")) {
    const buf = Buffer.from(await res.arrayBuffer());
    return extractPdf(buf);
  }
  const html = await res.text();
  return stripHtml(html);
}

export function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<nav[\s\S]*?<\/nav>/gi, " ")
    .replace(/<footer[\s\S]*?<\/footer>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#\d+;/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60_000);
}

export async function extractPdf(buf: Buffer): Promise<string> {
  const { PDFParse } = await import("pdf-parse");
  const parser = new PDFParse({ data: new Uint8Array(buf) });
  try {
    const result = await parser.getText();
    return result.text.replace(/\s+/g, " ").trim().slice(0, 60_000);
  } finally {
    await parser.destroy();
  }
}

export async function extractFile(filename: string, buf: Buffer): Promise<string> {
  if (filename.toLowerCase().endsWith(".pdf")) return extractPdf(buf);
  // TXT, MD, CSV, SRT, VTT, JSON — treat as text.
  return buf.toString("utf-8").slice(0, 60_000);
}
