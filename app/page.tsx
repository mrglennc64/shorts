"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { usePolling, StatusChip, FormatChip, Stars, money, timeAgo } from "./components/ui";

type ShortRow = {
  id: string;
  title: string;
  status: string;
  format: string;
  model: string;
  rating: number;
  inProduction: boolean;
  archived: boolean;
  costUsd: number;
  tokensUsed: number;
  updatedAt: string;
  brollRendered: number;
  brollTotal: number;
  _count: { sources: number; versions: number };
};

export default function LibraryPage() {
  const { data: shorts, refresh } = usePolling<ShortRow[]>("/api/shorts");
  const [query, setQuery] = useState("");
  const [view, setView] = useState<"active" | "archive" | "production">("active");
  const [sort, setSort] = useState<"updated" | "cost" | "rating">("updated");

  const filtered = useMemo(() => {
    if (!shorts) return [];
    let rows = shorts.filter((s) =>
      view === "archive" ? s.archived : view === "production" ? s.inProduction && !s.archived : !s.archived
    );
    if (query.trim()) {
      const q = query.toLowerCase();
      rows = rows.filter(
        (s) =>
          s.title.toLowerCase().includes(q) ||
          s.model.toLowerCase().includes(q) ||
          s.status.toLowerCase().includes(q)
      );
    }
    rows = [...rows].sort((a, b) =>
      sort === "cost" ? b.costUsd - a.costUsd : sort === "rating" ? b.rating - a.rating : +new Date(b.updatedAt) - +new Date(a.updatedAt)
    );
    return rows;
  }, [shorts, query, view, sort]);

  async function patch(id: string, body: Record<string, unknown>) {
    await fetch(`/api/shorts/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    refresh();
  }

  const active = shorts?.filter((s) => !s.archived) ?? [];
  const stats = {
    active: active.length,
    production: active.filter((s) => s.inProduction).length,
    archived: (shorts ?? []).filter((s) => s.archived).length,
    cost: (shorts ?? []).reduce((a, s) => a + s.costUsd, 0),
  };

  return (
    <div>
      <div className="mb-2 text-[11px] font-black uppercase tracking-widest text-[var(--accent)]">
        Library
      </div>
      <div className="mb-6 flex items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl font-black tracking-tight">Script Library</h1>
          <p className="mt-2 max-w-2xl text-sm text-[var(--muted)]">
            Previous generations, versions, costs, ratings, production picks, and archived ideas
            live here.
          </p>
        </div>
        <div className="flex rounded-xl border border-[var(--line)] bg-[var(--card)] p-1 text-sm font-bold">
          {(["active", "archive"] as const).map((v) => (
            <button
              key={v}
              onClick={() => setView(v)}
              className={`rounded-lg px-4 py-1.5 capitalize ${view === v ? "bg-[var(--ink)] text-white" : ""}`}
            >
              {v} {v === "active" ? stats.active : stats.archived}
            </button>
          ))}
        </div>
      </div>

      <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">
        {[
          ["Active scripts", String(stats.active)],
          ["In production", String(stats.production)],
          ["Archived", String(stats.archived)],
          ["Known cost", money(stats.cost)],
        ].map(([label, value]) => (
          <div key={label} className="stat-tile">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted)]">
              {label}
            </div>
            <div className="mt-1 text-3xl font-black">{value}</div>
          </div>
        ))}
      </div>

      <div className="mb-4 flex flex-wrap items-end gap-4">
        <div className="min-w-64 flex-1">
          <label className="label">Search scripts</label>
          <input
            className="field"
            placeholder="Title, model, or status"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div>
          <label className="label">View</label>
          <div className="flex rounded-xl border border-[var(--line)] bg-[var(--card)] p-1 text-sm font-bold">
            <button
              onClick={() => setView("active")}
              className={`rounded-lg px-3 py-1.5 ${view === "active" ? "bg-[var(--ink)] text-white" : ""}`}
            >
              All active
            </button>
            <button
              onClick={() => setView("production")}
              className={`rounded-lg px-3 py-1.5 ${view === "production" ? "bg-[var(--ink)] text-white" : ""}`}
            >
              In production
            </button>
          </div>
        </div>
        <div>
          <label className="label">Sort by</label>
          <select
            className="field"
            value={sort}
            onChange={(e) => setSort(e.target.value as typeof sort)}
          >
            <option value="updated">Last updated</option>
            <option value="cost">Cost</option>
            <option value="rating">Rating</option>
          </select>
        </div>
      </div>

      <p className="mb-3 text-xs text-[var(--muted)]">
        Showing {filtered.length} of {shorts?.length ?? 0}
      </p>

      <div className="space-y-4">
        {filtered.map((s) => (
          <div key={s.id} className="card flex flex-wrap items-center gap-6 p-5">
            <div className="min-w-64 flex-1">
              <div className="mb-1 flex items-center gap-2">
                <StatusChip status={s.status} />
                <FormatChip format={s.format} />
                {s.inProduction && (
                  <span className="chip bg-purple-100 text-purple-800">in production</span>
                )}
              </div>
              <Link
                href={`/scripts/${s.id}`}
                className="text-xl font-black tracking-tight hover:underline"
              >
                {s.title}
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-x-8 gap-y-2 text-xs sm:grid-cols-3 lg:grid-cols-5">
              <Meta label="Model" value={s.model.split("/").pop() ?? s.model} />
              <Meta label="Versions" value={String(s._count.versions)} />
              <Meta label="Sources" value={`${s._count.sources} source${s._count.sources === 1 ? "" : "s"}`} />
              <Meta label="B-roll" value={`${s.brollRendered}/${s.brollTotal} rendered`} />
              <Meta label="Cost" value={money(s.costUsd)} />
            </div>
            <div className="flex flex-col items-end gap-2">
              <Stars value={s.rating} onChange={(v) => patch(s.id, { rating: v })} />
              <div className="text-[11px] text-[var(--muted)]">Updated {timeAgo(s.updatedAt)}</div>
              <div className="flex gap-2">
                <Link href={`/scripts/${s.id}`} className="btn">
                  Open
                </Link>
                <button
                  className="btn"
                  onClick={() => patch(s.id, { inProduction: !s.inProduction })}
                >
                  {s.inProduction ? "✓ In Production" : "Set Production"}
                </button>
                <button
                  className="btn"
                  onClick={() => patch(s.id, { archived: !s.archived })}
                >
                  {s.archived ? "Unarchive" : "Archive"}
                </button>
              </div>
            </div>
          </div>
        ))}
        {filtered.length === 0 && (
          <div className="card p-12 text-center text-sm text-[var(--muted)]">
            Nothing here yet.{" "}
            <Link href="/new" className="font-bold text-[var(--accent)] underline">
              Create your first short
            </Link>
            .
          </div>
        )}
      </div>
    </div>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">
        {label}
      </div>
      <div className="mt-0.5 font-semibold">{value}</div>
    </div>
  );
}
