"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const router = useRouter();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    if (res.ok) router.push("/");
    else setError("Wrong password");
  }

  return (
    <div className="mx-auto mt-24 max-w-sm">
      <div className="card p-8">
        <h1 className="mb-1 text-2xl font-black uppercase tracking-tight">Shorts Maker</h1>
        <p className="mb-6 text-sm text-[var(--muted)]">Enter the team password.</p>
        <form onSubmit={submit} className="space-y-4">
          <input
            type="password"
            className="field"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoFocus
          />
          {error && <p className="text-sm font-semibold text-red-700">{error}</p>}
          <button className="btn btn-primary w-full justify-center" type="submit">
            Log in
          </button>
        </form>
      </div>
    </div>
  );
}
