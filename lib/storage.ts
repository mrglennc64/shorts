import path from "path";
import fs from "fs";

export const STORAGE_DIR = path.resolve(
  process.env.STORAGE_DIR ?? path.join(process.cwd(), "storage")
);

export function storagePath(...parts: string[]): string {
  const p = path.join(STORAGE_DIR, ...parts);
  const resolved = path.resolve(p);
  if (!resolved.startsWith(STORAGE_DIR)) throw new Error("Path escapes storage dir");
  return resolved;
}

export function ensureDir(dir: string) {
  fs.mkdirSync(dir, { recursive: true });
}

/** Relative-to-storage path -> URL served by /api/media */
export function mediaUrl(relPath: string): string {
  return `/api/media/${relPath.split(path.sep).join("/")}`;
}

export function relToStorage(absPath: string): string {
  return path.relative(STORAGE_DIR, absPath).split(path.sep).join("/");
}
