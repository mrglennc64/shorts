import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";

export async function POST(req: Request) {
  const { password } = await req.json();
  if (password !== (process.env.AUTH_PASSWORD ?? "shortform")) {
    return NextResponse.json({ error: "Wrong password" }, { status: 401 });
  }
  const session = await getSession();
  session.loggedIn = true;
  await session.save();
  return NextResponse.json({ ok: true });
}
