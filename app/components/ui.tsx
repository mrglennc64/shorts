"use client";
import { useEffect, useState } from "react";

export function usePolling<T>(url: string, intervalMs = 2500): { data: T | null; refresh: () => void } {
  const [data, setData] = useState<T | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch(url)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => alive && d && setData(d))
        .catch(() => {});
    load();
    const t = setInterval(load, intervalMs);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [url, intervalMs, tick]);
  return { data, refresh: () => setTick((x) => x + 1) };
}

const STATUS_STYLES: Record<string, string> = {
  draft: "bg-stone-200 text-stone-700",
  scripting: "bg-amber-100 text-amber-800 pulse",
  script_ready: "bg-sky-100 text-sky-800",
  approved: "bg-emerald-100 text-emerald-800",
  planning_broll: "bg-amber-100 text-amber-800 pulse",
  broll_planned: "bg-teal-100 text-teal-800",
  rendered: "bg-emerald-100 text-emerald-800",
  failed: "bg-red-100 text-red-800",
};

const STATUS_LABELS: Record<string, string> = {
  draft: "draft",
  scripting: "writing…",
  script_ready: "script ready",
  approved: "approved",
  planning_broll: "planning b-roll…",
  broll_planned: "b-roll planned",
  rendered: "rendered",
  failed: "failed",
};

export function StatusChip({ status }: { status: string }) {
  return (
    <span className={`chip ${STATUS_STYLES[status] ?? "bg-stone-200 text-stone-700"}`}>
      {STATUS_LABELS[status] ?? status}
    </span>
  );
}

export function FormatChip({ format }: { format: string }) {
  if (format === "standard") return null;
  return (
    <span className="chip bg-indigo-100 text-indigo-800">{format}</span>
  );
}

export function Stars({
  value,
  onChange,
}: {
  value: number;
  onChange?: (v: number) => void;
}) {
  return (
    <div className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => onChange?.(n === value ? 0 : n)}
          className={`text-lg leading-none ${n <= value ? "text-amber-500" : "text-stone-300"} ${onChange ? "cursor-pointer hover:scale-110" : "cursor-default"}`}
          aria-label={`${n} stars`}
        >
          ★
        </button>
      ))}
    </div>
  );
}

export function money(v: number): string {
  return `$${v.toFixed(2)}`;
}

export function timeAgo(dateStr: string): string {
  const d = new Date(dateStr);
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
