"use client";
import { use, useEffect, useRef, useState } from "react";
import Link from "next/link";

type Segment = { kind: "narration" | "quote"; speaker?: string; text: string };

export default function TeleprompterPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [segments, setSegments] = useState<Segment[]>([]);
  const [title, setTitle] = useState("");
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(40); // px per second
  const [mirror, setMirror] = useState(false);
  const [fontSize, setFontSize] = useState(44);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch(`/api/shorts/${id}`)
      .then((r) => r.json())
      .then((s) => {
        const v = s.versions?.find((x: { id: string }) => x.id === s.currentVersionId) ?? s.versions?.[0];
        if (v) {
          const content = JSON.parse(v.contentJson);
          setSegments(content.segments);
          setTitle(content.title);
        }
      });
  }, [id]);

  useEffect(() => {
    if (!playing) return;
    let raf: number;
    let last = performance.now();
    const step = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      scrollRef.current?.scrollBy(0, speed * dt);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        e.preventDefault();
        setPlaying((p) => !p);
      }
      if (e.code === "ArrowUp") setSpeed((s) => Math.min(200, s + 10));
      if (e.code === "ArrowDown") setSpeed((s) => Math.max(10, s - 10));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black text-white">
      <div className="flex items-center justify-between gap-4 border-b border-white/15 px-6 py-3 text-sm">
        <Link href={`/scripts/${id}`} className="font-bold text-white/70 hover:text-white">
          ← Back
        </Link>
        <div className="truncate font-black">{title}</div>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-1 text-xs text-white/70">
            Speed
            <input type="range" min={10} max={200} value={speed} onChange={(e) => setSpeed(+e.target.value)} />
          </label>
          <label className="flex items-center gap-1 text-xs text-white/70">
            Size
            <input type="range" min={24} max={80} value={fontSize} onChange={(e) => setFontSize(+e.target.value)} />
          </label>
          <button className="rounded-lg border border-white/30 px-3 py-1 text-xs font-bold" onClick={() => setMirror(!mirror)}>
            {mirror ? "Unmirror" : "Mirror"}
          </button>
          <button
            className="rounded-lg bg-white px-4 py-1 text-xs font-black text-black"
            onClick={() => setPlaying(!playing)}
          >
            {playing ? "⏸ Pause" : "▶ Play"} (space)
          </button>
        </div>
      </div>
      <div className="pointer-events-none absolute top-1/2 z-10 h-px w-full bg-red-500/60" />
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-8 py-[45vh]"
        style={{ transform: mirror ? "scaleX(-1)" : undefined }}
      >
        <div className="mx-auto max-w-3xl space-y-10" style={{ fontSize, lineHeight: 1.5 }}>
          {segments.map((seg, i) =>
            seg.kind === "quote" ? (
              <div key={i} className="text-white/45">
                <div className="mb-1 text-[0.4em] font-black uppercase tracking-widest text-indigo-300">
                  {seg.speaker ?? "Quote"} (clip plays — don&apos;t read)
                </div>
                <p className="italic">“{seg.text}”</p>
              </div>
            ) : (
              <p key={i} className="font-bold">
                {seg.text}
              </p>
            )
          )}
          <div className="py-[30vh] text-center text-white/30">— end —</div>
        </div>
      </div>
    </div>
  );
}
