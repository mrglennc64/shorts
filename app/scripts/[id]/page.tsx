"use client";
import { use, useEffect, useState } from "react";
import Link from "next/link";
import { usePolling, StatusChip, FormatChip, Stars, money, timeAgo } from "../../components/ui";

type Segment = { kind: "narration" | "quote"; speaker?: string; text: string };
type FactItem = { claim: string; note: string };
type Version = {
  id: string;
  index: number;
  model: string;
  contentJson: string;
  wordCount: number;
  estReadSec: number;
  costUsd: number;
  createdAt: string;
};
type Broll = {
  id: string;
  segIndex: number;
  timeRange: string;
  kind: string;
  title: string;
  rationale: string;
  prompt: string;
  footagePrompts: string;
  durationSec: number;
  status: string;
  outputPath: string | null;
  qaJson: string;
  decision: string | null;
  error: string | null;
};
type JobRow = {
  id: string;
  type: string;
  status: string;
  progress: number;
  error: string | null;
  createdAt: string;
};
type AvatarRender = {
  id: string;
  status: string;
  progress: number;
  durationSec: number | null;
  outputPath: string | null;
  error: string | null;
  createdAt: string;
};
type ShortDetail = {
  id: string;
  title: string;
  status: string;
  format: string;
  model: string;
  rating: number;
  targetLengthSec: number;
  costUsd: number;
  tokensUsed: number;
  currentVersionId: string | null;
  error: string | null;
  sources: { id: string; kind: string; url: string | null; filename: string | null }[];
  versions: Version[];
  brollItems: Broll[];
  avatarRenders: AvatarRender[];
  jobs: JobRow[];
};
type ModelInfo = { id: string; name: string };

export default function ScriptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data: short, refresh } = usePolling<ShortDetail>(`/api/shorts/${id}`, 2000);
  const [tab, setTab] = useState<"script" | "broll" | "avatar" | "runs">("script");
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [regenModel, setRegenModel] = useState("");

  useEffect(() => {
    fetch("/api/models").then((r) => r.json()).then(setModels).catch(() => {});
  }, []);

  if (!short) return <div className="p-12 text-center text-[var(--muted)]">Loading…</div>;

  const current = short.versions.find((v) => v.id === short.currentVersionId) ?? short.versions[0];
  const content = current ? (JSON.parse(current.contentJson) as { title: string; segments: Segment[]; factCheck: FactItem[] }) : null;
  const busy = ["scripting", "planning_broll"].includes(short.status);

  async function patch(body: Record<string, unknown>) {
    await fetch(`/api/shorts/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    refresh();
  }
  async function post(path: string, body?: unknown) {
    await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : "{}",
    });
    refresh();
  }

  return (
    <div>
      <Link href="/" className="text-sm font-semibold text-[var(--muted)] hover:underline">
        ← Library
      </Link>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="mb-1 flex items-center gap-2">
            <StatusChip status={short.status} />
            <FormatChip format={short.format} />
          </div>
          <h1 className="max-w-3xl text-4xl font-black tracking-tight">{short.title}</h1>
          <p className="mt-2 text-xs text-[var(--muted)]">
            {current ? `${current.wordCount} words · ~${current.estReadSec}s` : "no script yet"} ·{" "}
            {short.model} · {short.tokensUsed.toLocaleString()} tokens · {money(short.costUsd)}
          </p>
        </div>
        <Stars value={short.rating} onChange={(v) => patch({ rating: v })} />
      </div>

      {short.error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-800">
          {short.error}
        </div>
      )}

      <div className="mt-6 flex gap-2">
        {(["script", "broll", "avatar", "runs"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`btn ${tab === t ? "btn-dark" : ""}`}
          >
            {t === "script" ? "▤ Script" : t === "broll" ? "🎞 B-roll" : t === "avatar" ? "🧑‍💼 Avatar" : "☰ Runs"}
          </button>
        ))}
      </div>

      {tab === "script" && (
        <ScriptTab
          short={short}
          current={current}
          content={content}
          models={models}
          regenModel={regenModel || short.model}
          setRegenModel={setRegenModel}
          busy={busy}
          onPatch={patch}
          onPost={post}
        />
      )}
      {tab === "broll" && <BrollTab short={short} busy={busy} onPost={post} refresh={refresh} />}
      {tab === "avatar" && <AvatarTab short={short} busy={busy} onPost={post} />}
      {tab === "runs" && <RunsTab jobs={short.jobs} />}
    </div>
  );
}

function ScriptTab({
  short,
  current,
  content,
  models,
  regenModel,
  setRegenModel,
  busy,
  onPatch,
  onPost,
}: {
  short: ShortDetail;
  current: Version | undefined;
  content: { title: string; segments: Segment[]; factCheck: FactItem[] } | null;
  models: ModelInfo[];
  regenModel: string;
  setRegenModel: (m: string) => void;
  busy: boolean;
  onPatch: (b: Record<string, unknown>) => Promise<void>;
  onPost: (p: string, b?: unknown) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Segment[]>([]);

  function startEdit() {
    if (!content) return;
    setDraft(content.segments.map((s) => ({ ...s })));
    setEditing(true);
  }
  async function saveEdit() {
    if (!content) return;
    await onPatch({
      content: { ...content, segments: draft.filter((s) => s.text.trim()) },
    });
    setEditing(false);
  }

  if (busy && !content) {
    return (
      <div className="card mt-6 p-16 text-center">
        <div className="pulse text-lg font-black">Writing the script…</div>
        <p className="mt-2 text-sm text-[var(--muted)]">Reading sources and drafting in your voice.</p>
      </div>
    );
  }
  if (!content) {
    return <div className="card mt-6 p-16 text-center text-[var(--muted)]">No script yet.</div>;
  }

  const canApprove = short.status === "script_ready";

  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
      <div>
        <div className="card mb-4 flex flex-wrap items-center gap-3 p-4">
          <div className="min-w-48 flex-1">
            <div className="label mb-1">Regenerate with</div>
            <select className="field" value={regenModel} onChange={(e) => setRegenModel(e.target.value)}>
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
          <button className="btn" disabled={busy} onClick={() => onPost(`/api/shorts/${short.id}/regenerate`, { model: regenModel })}>
            ✦ Regenerate Script
          </button>
          <button className="btn btn-primary" disabled={!canApprove} onClick={() => onPost(`/api/shorts/${short.id}/approve`)}>
            ✓ Approve
          </button>
        </div>

        <div className="card p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] pb-4">
            <div>
              <span className="text-lg font-black">Generation {current?.index}</span>{" "}
              <span className="chip ml-2 bg-stone-200 text-stone-700">{current?.model}</span>
              <div className="mt-1 text-xs text-[var(--muted)]">
                {current?.wordCount} words · ~{current?.estReadSec}s read · target {short.targetLengthSec}s
              </div>
            </div>
            <div className="flex gap-2">
              <a className="btn" href={`/api/shorts/${short.id}/export`}>
                ⭳ Export Doc
              </a>
              <Link className="btn" href={`/scripts/${short.id}/teleprompter`}>
                ▤ Teleprompter
              </Link>
              {!editing ? (
                <button className="btn" onClick={startEdit}>
                  ✎ Edit
                </button>
              ) : (
                <>
                  <button className="btn btn-primary" onClick={saveEdit}>
                    Save
                  </button>
                  <button className="btn" onClick={() => setEditing(false)}>
                    Cancel
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="space-y-5">
            {(editing ? draft : content.segments).map((seg, i) => (
              <div key={i}>
                <div className={`mb-1 text-[10px] font-black uppercase tracking-widest ${seg.kind === "quote" ? "text-indigo-700" : "text-[var(--accent)]"}`}>
                  {seg.kind === "quote" ? (seg.speaker ?? "Quote") : "You (record this)"}
                </div>
                {editing ? (
                  <textarea
                    className="field resize-y"
                    rows={2}
                    value={seg.text}
                    onChange={(e) =>
                      setDraft(draft.map((s, j) => (j === i ? { ...s, text: e.target.value } : s)))
                    }
                  />
                ) : seg.kind === "quote" ? (
                  <p className="italic text-[15px] leading-relaxed">“{seg.text}”</p>
                ) : (
                  <p className="text-[15px] font-medium leading-relaxed">{seg.text}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <div className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-black">Script Versions</h3>
            <span className="text-xs text-[var(--muted)]">{short.versions.length}</span>
          </div>
          <div className="space-y-2">
            {short.versions.map((v) => (
              <button
                key={v.id}
                onClick={() => onPatch({ currentVersionId: v.id })}
                className={`w-full rounded-xl border p-3 text-left text-sm ${v.id === short.currentVersionId ? "border-[var(--accent)] bg-[#14614a0d]" : "border-[var(--line)]"}`}
              >
                <div className="font-bold">
                  v{v.index} · {(JSON.parse(v.contentJson) as { title: string }).title}
                </div>
                <div className="mt-0.5 text-[11px] text-[var(--muted)]">
                  {v.model} · {timeAgo(v.createdAt)} · ~{v.estReadSec}s · {money(v.costUsd)}
                </div>
                {v.id === short.currentVersionId && (
                  <span className="chip mt-1 bg-emerald-100 text-emerald-800">current</span>
                )}
              </button>
            ))}
          </div>
        </div>

        <div className="card p-5">
          <h3 className="font-black">Fact Check</h3>
          <span className="chip mt-2 bg-amber-100 text-amber-800">verify before recording</span>
          <ul className="mt-3 space-y-3 text-[13px] leading-snug">
            {content.factCheck.length === 0 && (
              <li className="text-[var(--muted)]">No flagged claims.</li>
            )}
            {content.factCheck.map((f, i) => (
              <li key={i}>
                <span className="font-bold">‘{f.claim}’</span>{" "}
                <span className="text-[var(--muted)]">— {f.note}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

function BrollTab({
  short,
  busy,
  onPost,
  refresh,
}: {
  short: ShortDetail;
  busy: boolean;
  onPost: (p: string, b?: unknown) => Promise<void>;
  refresh: () => void;
}) {
  const [prompts, setPrompts] = useState<Record<string, string>>({});

  if (!short.currentVersionId || ["draft", "scripting", "script_ready"].includes(short.status)) {
    return (
      <div className="card mt-6 p-16 text-center text-sm text-[var(--muted)]">
        B-roll is planned after you <b>approve</b> the script.
      </div>
    );
  }
  if (short.status === "planning_broll") {
    return (
      <div className="card mt-6 p-16 text-center">
        <div className="pulse text-lg font-black">Planning b-roll…</div>
      </div>
    );
  }
  const items = short.brollItems;

  async function decide(item: Broll, decision: string) {
    await fetch(`/api/broll/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision: item.decision === decision ? null : decision }),
    });
    refresh();
  }

  const KIND_STYLES: Record<string, string> = {
    "motion-graphic": "bg-teal-100 text-teal-800",
    animation: "bg-sky-100 text-sky-800",
    "source-receipt": "bg-amber-100 text-amber-800",
    "text-highlight": "bg-indigo-100 text-indigo-800",
    "ui-callout": "bg-purple-100 text-purple-800",
  };

  return (
    <div className="mt-6 space-y-6">
      <div className="card flex items-center justify-between p-4 text-sm">
        <div className="font-bold">
          {items.filter((i) => i.status === "rendered").length}/{items.length} rendered
        </div>
        <button
          className="btn btn-primary"
          disabled={busy}
          onClick={async () => {
            for (const item of items.filter((i) => i.status === "planned" || i.status === "failed")) {
              await onPost(`/api/broll/${item.id}/generate`);
            }
          }}
        >
          ✦ Generate all pending
        </button>
      </div>

      {items.map((item) => {
        const qa = JSON.parse(item.qaJson || "{}") as {
          compilePassed?: boolean;
          renderPassed?: boolean;
          fileVerified?: boolean;
          renderMs?: number;
        };
        const footage = JSON.parse(item.footagePrompts || "[]") as string[];
        const prompt = prompts[item.id] ?? item.prompt;
        return (
          <div key={item.id} className="card p-6">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className="chip bg-stone-200 text-stone-700">{item.timeRange || `seg ${item.segIndex}`}</span>
              <span className={`chip ${KIND_STYLES[item.kind] ?? "bg-stone-200"}`}>{item.kind}</span>
              <span className="chip bg-stone-100 text-stone-600">{item.durationSec}s</span>
              {item.status === "generating" && <span className="chip pulse bg-amber-100 text-amber-800">generating…</span>}
              {item.status === "rendered" && <span className="chip bg-emerald-100 text-emerald-800">rendered</span>}
              {item.status === "failed" && <span className="chip bg-red-100 text-red-800">failed</span>}
            </div>
            <h3 className="text-xl font-black leading-tight">{item.title}</h3>
            <p className="mt-1 text-sm text-[var(--muted)]">{item.rationale}</p>

            <div className="mt-4 grid gap-6 lg:grid-cols-[280px_1fr]">
              <div className="w-full max-w-[280px]">
                {item.outputPath ? (
                  <video
                    src={`/api/media/${item.outputPath}`}
                    controls
                    loop
                    muted
                    className="aspect-[9/16] w-full rounded-xl border border-[var(--line)] bg-black object-contain"
                  />
                ) : (
                  <div className="flex aspect-[9/16] w-full items-center justify-center rounded-xl border-2 border-dashed border-[var(--line)] text-xs text-[var(--muted)]">
                    {item.status === "generating" ? "rendering…" : "not rendered yet"}
                  </div>
                )}
                {item.status === "rendered" && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {qa.compilePassed && <span className="chip bg-emerald-50 text-emerald-700">compile passed</span>}
                    {qa.renderPassed && <span className="chip bg-emerald-50 text-emerald-700">render passed</span>}
                    {qa.fileVerified && <span className="chip bg-emerald-50 text-emerald-700">file verified</span>}
                    {qa.renderMs && <span className="chip bg-stone-100 text-stone-600">{Math.round(qa.renderMs / 1000)}s render</span>}
                  </div>
                )}
                <div className="mt-3 flex gap-2">
                  {[
                    ["keep", "👍 Keep"],
                    ["reject", "👎 Reject"],
                    ["winner", "🏆 Winner"],
                  ].map(([d, label]) => (
                    <button
                      key={d}
                      className={`btn text-xs ${item.decision === d ? "btn-dark" : ""}`}
                      onClick={() => decide(item, d)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="label">Prompt</div>
                <textarea
                  className="field h-40 resize-y text-[13px]"
                  value={prompt}
                  onChange={(e) => setPrompts({ ...prompts, [item.id]: e.target.value })}
                />
                <div className="mt-3 flex gap-2">
                  <button
                    className="btn btn-primary"
                    disabled={item.status === "generating"}
                    onClick={() => onPost(`/api/broll/${item.id}/generate`, { prompt })}
                  >
                    {item.status === "rendered" ? "⟳ Reprompt + Generate" : "✦ Generate"}
                  </button>
                </div>
                {item.error && (
                  <p className="mt-2 rounded-lg bg-red-50 p-2 text-xs font-semibold text-red-800">
                    {item.error}
                  </p>
                )}
                {footage.length > 0 && (
                  <div className="mt-4">
                    <div className="label">Complementary footage prompts <span className="font-normal text-[var(--muted)]">(Seedance / Veo — footage lane, not motion graphics)</span></div>
                    <ul className="space-y-2">
                      {footage.map((f, i) => (
                        <li key={i} className="flex items-start justify-between gap-2 rounded-lg bg-[var(--bg)] p-2 text-xs">
                          <span>{f}</span>
                          <button className="btn px-2 py-1 text-[10px]" onClick={() => navigator.clipboard.writeText(f)}>
                            copy
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function AvatarTab({
  short,
  busy,
  onPost,
}: {
  short: ShortDetail;
  busy: boolean;
  onPost: (p: string, b?: unknown) => Promise<void>;
}) {
  if (!short.currentVersionId) {
    return (
      <div className="card mt-6 p-16 text-center text-sm text-[var(--muted)]">
        Write and approve a script before generating an avatar video.
      </div>
    );
  }

  const render = short.avatarRenders[0];
  const inFlight = render && !["completed", "failed"].includes(render.status);

  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-[280px_1fr]">
      <div className="w-full">
        {render?.outputPath ? (
          <video
            src={`/api/media/${render.outputPath}`}
            controls
            loop
            className="aspect-[9/16] w-full rounded-xl border border-[var(--line)] bg-black object-contain"
          />
        ) : (
          <div className="flex aspect-[9/16] w-full items-center justify-center rounded-xl border-2 border-dashed border-[var(--line)] text-xs text-[var(--muted)]">
            {inFlight ? `${render.status}…` : "not rendered yet"}
          </div>
        )}
      </div>

      <div className="card p-6">
        <h3 className="text-xl font-black leading-tight">AI Avatar Video</h3>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Sends the whole approved script to AvatarForge as one scene per segment and renders a single
          avatar-narrated MP4 — an alternative to recording it yourself.
        </p>

        {render && (
          <div className="mt-4 flex items-center gap-3">
            <span className={`chip ${render.status === "completed" ? "bg-emerald-100 text-emerald-800" : render.status === "failed" ? "bg-red-100 text-red-800" : "pulse bg-amber-100 text-amber-800"}`}>
              {render.status}
            </span>
            <div className="h-2 w-32 overflow-hidden rounded bg-stone-200">
              <div className="h-full bg-[var(--accent)]" style={{ width: `${Math.round(render.progress * 100)}%` }} />
            </div>
          </div>
        )}
        {render?.error && (
          <p className="mt-2 rounded-lg bg-red-50 p-2 text-xs font-semibold text-red-800">{render.error}</p>
        )}

        <button
          className="btn btn-primary mt-4"
          disabled={busy || inFlight}
          onClick={() => onPost(`/api/shorts/${short.id}/avatar/generate`)}
        >
          {render ? "⟳ Regenerate avatar video" : "✦ Generate avatar video"}
        </button>
      </div>
    </div>
  );
}

function RunsTab({ jobs }: { jobs: JobRow[] }) {
  return (
    <div className="card mt-6 overflow-x-auto p-2">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-[10px] font-black uppercase tracking-widest text-[var(--muted)]">
            <th className="p-3">Type</th>
            <th className="p-3">Status</th>
            <th className="p-3">Progress</th>
            <th className="p-3">Created</th>
            <th className="p-3">Error</th>
          </tr>
        </thead>
        <tbody>
          {jobs.map((j) => (
            <tr key={j.id} className="border-t border-[var(--line)]">
              <td className="p-3 font-bold">{j.type}</td>
              <td className="p-3">
                <StatusChip status={j.status === "done" ? "rendered" : j.status === "running" ? "scripting" : j.status === "failed" ? "failed" : "draft"} />
              </td>
              <td className="p-3">
                <div className="h-2 w-32 overflow-hidden rounded bg-stone-200">
                  <div className="h-full bg-[var(--accent)]" style={{ width: `${Math.round(j.progress * 100)}%` }} />
                </div>
              </td>
              <td className="p-3 text-xs text-[var(--muted)]">{timeAgo(j.createdAt)}</td>
              <td className="p-3 text-xs text-red-700">{j.error ?? ""}</td>
            </tr>
          ))}
          {jobs.length === 0 && (
            <tr>
              <td className="p-6 text-center text-[var(--muted)]" colSpan={5}>
                No runs yet.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
