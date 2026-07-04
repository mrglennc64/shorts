import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: ["warn", "error"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;

// SQLite WAL so the Next server and the worker don't hit SQLITE_BUSY.
let walReady: Promise<unknown> | null = null;
export function ensureWal() {
  if (!walReady) {
    walReady = db.$queryRawUnsafe("PRAGMA journal_mode=WAL;").catch(() => {});
  }
  return walReady;
}
ensureWal();
