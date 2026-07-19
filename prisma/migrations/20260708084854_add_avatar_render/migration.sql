-- CreateTable
CREATE TABLE "AvatarRender" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shortId" TEXT NOT NULL,
    "versionId" TEXT NOT NULL,
    "avatarId" TEXT NOT NULL,
    "voiceId" TEXT NOT NULL,
    "sceneGraphJson" TEXT NOT NULL DEFAULT '{}',
    "externalJobId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "progress" REAL NOT NULL DEFAULT 0,
    "durationSec" REAL,
    "outputPath" TEXT,
    "error" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "AvatarRender_shortId_fkey" FOREIGN KEY ("shortId") REFERENCES "Short" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "AvatarRender_shortId_idx" ON "AvatarRender"("shortId");

-- CreateIndex
CREATE INDEX "AvatarRender_externalJobId_idx" ON "AvatarRender"("externalJobId");
