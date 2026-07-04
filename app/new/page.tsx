"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type ModelInfo = { id: string; name: string; promptPrice: number; completionPrice: number };

const LENGTHS = [30, 60, 90, 120, 150];

export default function NewShortPage() {
  const router = useRouter();
  const [urls, setUrls] = useState("");
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [direction, setDirection] = useState("");
  const [length, setLength] = useState(60);
  const [promotion, setPromotion] = useState(false);
  const [interview, setInterview] = useState(false);
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [model, setModel] = useState("anthropic/claude-sonnet-4.5");
  const [modelQuery, setModelQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch("/api/models")
      .then((r) => r.json())
      .then(setModels)
      .catch(() => {});
  }, []);

  const hasSource = urls.trim() !== "" || text.trim() !== "" || files.length > 0;
  const shownModels = modelQuery
    ? models.filter((m) => m.name.toLowerCase().includes(modelQuery.toLowerCase()) || m.id.includes(modelQuery.toLowerCase()))
    : models;

  async function submit() {
    setBusy(true);
    setError("");
    const form = new FormData();
    form.set("urls", urls);
    form.set("text", text);
    form.set("direction", direction);
    form.set("targetLengthSec", String(length));
    form.set("format", interview ? "interview" : promotion ? "promotion" : "standard");
    form.set("model", model);
    for (const f of files) form.append("files", f);
    const res = await fetch("/api/shorts", { method: "POST", body: form });
    if (res.ok) {
      const { id } = await res.json();
      router.push(`/scripts/${id}`);
    } else {
      const body = await res.json().catch(() => ({ error: "Failed" }));
      setError(body.error ?? "Failed to create");
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-2 flex items-center gap-2 text-[11px] font-black uppercase tracking-widest text-[var(--accent)]">
        <span className="inline-block h-px w-8 bg-[var(--accent)]" /> New Production
      </div>
      <h1 className="text-5xl font-black uppercase tracking-tight">Create a Short</h1>
      <p className="mt-3 mb-8 max-w-xl text-sm text-[var(--muted)]">
        Feed it sources, steer the angle if you want, and it writes a script in your voice —
        receipts attached. B-roll after approval.
      </p>

      <div className="card space-y-10 p-8">
        <Section num="01" title="Sources">
          <label className="label">URL or URLs</label>
          <textarea
            className="field h-20 resize-y"
            placeholder="https://…  (one per line, or comma-separated)"
            value={urls}
            onChange={(e) => setUrls(e.target.value)}
          />
          <label className="label mt-4">Copied text</label>
          <textarea
            className="field h-36 resize-y"
            placeholder="Paste article text, notes, transcript, or source excerpts"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <label className="label mt-4">Source files</label>
          <div
            className="cursor-pointer rounded-xl border-2 border-dashed border-[var(--line)] bg-white/50 p-8 text-center text-sm text-[var(--muted)] hover:border-[var(--accent)]"
            onClick={() => fileInput.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              setFiles((f) => [...f, ...Array.from(e.dataTransfer.files)]);
            }}
          >
            <div className="font-semibold">Drop files anywhere on this sheet, or click to browse</div>
            <div className="mt-1 text-xs">PDF, TXT, MD, CSV, SRT, VTT, JSON…</div>
            {files.length > 0 && (
              <ul className="mt-3 space-y-1 text-left text-xs font-semibold text-[var(--ink)]">
                {files.map((f, i) => (
                  <li key={i} className="flex items-center justify-between rounded bg-[var(--bg)] px-3 py-1.5">
                    {f.name}
                    <button
                      className="text-red-700"
                      onClick={(e) => {
                        e.stopPropagation();
                        setFiles(files.filter((_, j) => j !== i));
                      }}
                    >
                      remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <input
            ref={fileInput}
            type="file"
            multiple
            hidden
            accept=".pdf,.txt,.md,.csv,.srt,.vtt,.json"
            onChange={(e) => setFiles((f) => [...f, ...Array.from(e.target.files ?? [])])}
          />
        </Section>

        <Section num="02" title="Steering">
          <label className="label">Direction (optional)</label>
          <textarea
            className="field h-20 resize-y"
            placeholder="Steer the angle — e.g. 'Focus on the privacy implications, skip the pricing details'"
            value={direction}
            onChange={(e) => setDirection(e.target.value)}
          />
          <label className="label mt-4">Target length</label>
          <div className="flex gap-2">
            {LENGTHS.map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setLength(l)}
                className={`rounded-lg px-4 py-2 text-sm font-bold ${length === l ? "bg-[var(--ink)] text-white" : "border border-[var(--line)] bg-white"}`}
              >
                {l}s
              </button>
            ))}
          </div>
        </Section>

        <Section num="03" title="Format">
          <div className="flex gap-6 text-sm font-semibold">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={promotion} onChange={(e) => setPromotion(e.target.checked)} />
              Promotion
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={interview} onChange={(e) => setInterview(e.target.checked)} />
              Interview
            </label>
          </div>
        </Section>

        <Section num="04" title="Engine">
          <label className="label">Model</label>
          <input
            className="field mb-2"
            placeholder="Search models…"
            value={modelQuery}
            onChange={(e) => setModelQuery(e.target.value)}
          />
          <select className="field" value={model} onChange={(e) => setModel(e.target.value)} size={modelQuery ? 6 : 1}>
            {shownModels.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </Section>

        {error && <p className="text-sm font-bold text-red-700">{error}</p>}
        <div className="flex items-center justify-between border-t border-[var(--line)] pt-6">
          <span className="text-xs text-[var(--muted)]">
            {hasSource ? "Ready when you are." : "Add at least one source to generate."}
          </span>
          <button className="btn btn-primary px-8 py-3 text-base" disabled={!hasSource || busy} onClick={submit}>
            {busy ? "Creating…" : "✦ Write the script"}
          </button>
        </div>
      </div>
    </div>
  );
}

function Section({ num, title, children }: { num: string; title: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[80px_1fr] gap-6">
      <div>
        <div className="text-3xl font-black text-[var(--accent)]">{num}</div>
        <div className="mt-1 text-[10px] font-black uppercase tracking-widest text-[var(--muted)]">
          {title}
        </div>
      </div>
      <div>{children}</div>
    </div>
  );
}
