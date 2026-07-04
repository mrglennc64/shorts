-- CreateTable
CREATE TABLE "Short" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL DEFAULT 'Untitled short',
    "status" TEXT NOT NULL DEFAULT 'draft',
    "format" TEXT NOT NULL DEFAULT 'standard',
    "targetLengthSec" INTEGER NOT NULL DEFAULT 60,
    "direction" TEXT,
    "model" TEXT NOT NULL DEFAULT 'anthropic/claude-sonnet-4.5',
    "rating" INTEGER NOT NULL DEFAULT 0,
    "inProduction" BOOLEAN NOT NULL DEFAULT false,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "costUsd" REAL NOT NULL DEFAULT 0,
    "tokensUsed" INTEGER NOT NULL DEFAULT 0,
    "currentVersionId" TEXT,
    "error" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Source" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shortId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "url" TEXT,
    "filename" TEXT,
    "content" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Source_shortId_fkey" FOREIGN KEY ("shortId") REFERENCES "Short" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ScriptVersion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shortId" TEXT NOT NULL,
    "index" INTEGER NOT NULL,
    "model" TEXT NOT NULL,
    "contentJson" TEXT NOT NULL,
    "wordCount" INTEGER NOT NULL DEFAULT 0,
    "estReadSec" INTEGER NOT NULL DEFAULT 0,
    "tokensIn" INTEGER NOT NULL DEFAULT 0,
    "tokensOut" INTEGER NOT NULL DEFAULT 0,
    "costUsd" REAL NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ScriptVersion_shortId_fkey" FOREIGN KEY ("shortId") REFERENCES "Short" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "BrollItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shortId" TEXT NOT NULL,
    "versionId" TEXT NOT NULL,
    "segIndex" INTEGER NOT NULL,
    "timeRange" TEXT NOT NULL DEFAULT '',
    "kind" TEXT NOT NULL DEFAULT 'motion-graphic',
    "title" TEXT NOT NULL DEFAULT '',
    "rationale" TEXT NOT NULL DEFAULT '',
    "prompt" TEXT NOT NULL DEFAULT '',
    "footagePrompts" TEXT NOT NULL DEFAULT '[]',
    "durationSec" INTEGER NOT NULL DEFAULT 6,
    "status" TEXT NOT NULL DEFAULT 'planned',
    "componentPath" TEXT,
    "outputPath" TEXT,
    "qaJson" TEXT NOT NULL DEFAULT '{}',
    "decision" TEXT,
    "error" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "BrollItem_shortId_fkey" FOREIGN KEY ("shortId") REFERENCES "Short" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Job" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "type" TEXT NOT NULL,
    "shortId" TEXT,
    "payload" TEXT NOT NULL DEFAULT '{}',
    "status" TEXT NOT NULL DEFAULT 'queued',
    "progress" REAL NOT NULL DEFAULT 0,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedAt" DATETIME,
    "finishedAt" DATETIME,
    CONSTRAINT "Job_shortId_fkey" FOREIGN KEY ("shortId") REFERENCES "Short" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
