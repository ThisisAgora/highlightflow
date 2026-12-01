-- CreateTable
CREATE TABLE "VideoProject" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shareId" TEXT NOT NULL,
    "ownerId" TEXT,
    "youtubeId" TEXT NOT NULL,
    "title" TEXT,
    "videoTitle" TEXT,
    "channelName" TEXT,
    "thumbnailUrl" TEXT,
    "durationSeconds" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Highlight" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "startTime" INTEGER NOT NULL,
    "endTime" INTEGER NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "notes" TEXT NOT NULL DEFAULT '',
    "tags" TEXT NOT NULL DEFAULT '[]',
    "source" TEXT NOT NULL DEFAULT 'manual',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Highlight_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "VideoProject" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "VideoProject_shareId_key" ON "VideoProject"("shareId");

-- CreateIndex
CREATE INDEX "VideoProject_ownerId_idx" ON "VideoProject"("ownerId");

-- CreateIndex
CREATE INDEX "VideoProject_youtubeId_idx" ON "VideoProject"("youtubeId");

-- CreateIndex
CREATE INDEX "Highlight_projectId_sortOrder_idx" ON "Highlight"("projectId", "sortOrder");
