-- Library model (roadmap Phase 2).
--
-- Replaces VideoProject + Highlight with Video, Moment, Collection,
-- CollectionItem, Tag and MomentTag, and moves the existing data across:
--   * one Video per distinct YouTube video (projects on the same video share it),
--     using the metadata of the most recently updated project;
--   * every Highlight becomes a Moment with the same id, times as REAL seconds;
--   * every project becomes a Collection with the SAME id and shareId, so editor
--     URLs and share links keep working, holding its moments in the same order;
--   * JSON tag lists become shared Tags (matched case-insensitively, first
--     spelling wins).
-- The desktop app backs up the database before running this (premigration).
-- No PRAGMA statements: the desktop runner applies this in one transaction.

-- CreateTable
CREATE TABLE "Video" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "youtubeId" TEXT NOT NULL,
    "title" TEXT,
    "channelName" TEXT,
    "thumbnailUrl" TEXT,
    "durationSeconds" INTEGER,
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Moment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "videoId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "startTime" REAL NOT NULL,
    "endTime" REAL,
    "notes" TEXT NOT NULL DEFAULT '',
    "source" TEXT NOT NULL DEFAULT 'manual',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Moment_videoId_fkey" FOREIGN KEY ("videoId") REFERENCES "Video" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Tag" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "key" TEXT NOT NULL
);

-- CreateTable
CREATE TABLE "MomentTag" (
    "momentId" TEXT NOT NULL,
    "tagId" TEXT NOT NULL,

    PRIMARY KEY ("momentId", "tagId"),
    CONSTRAINT "MomentTag_momentId_fkey" FOREIGN KEY ("momentId") REFERENCES "Moment" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "MomentTag_tagId_fkey" FOREIGN KEY ("tagId") REFERENCES "Tag" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Collection" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "shareId" TEXT NOT NULL,
    "ownerId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "videoId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Collection_videoId_fkey" FOREIGN KEY ("videoId") REFERENCES "Video" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "CollectionItem" (
    "collectionId" TEXT NOT NULL,
    "momentId" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL,

    PRIMARY KEY ("collectionId", "momentId"),
    CONSTRAINT "CollectionItem_collectionId_fkey" FOREIGN KEY ("collectionId") REFERENCES "Collection" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "CollectionItem_momentId_fkey" FOREIGN KEY ("momentId") REFERENCES "Moment" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "Video_youtubeId_key" ON "Video"("youtubeId");

-- CreateIndex
CREATE INDEX "Moment_videoId_startTime_idx" ON "Moment"("videoId", "startTime");

-- CreateIndex
CREATE UNIQUE INDEX "Tag_key_key" ON "Tag"("key");

-- CreateIndex
CREATE INDEX "MomentTag_tagId_idx" ON "MomentTag"("tagId");

-- CreateIndex
CREATE UNIQUE INDEX "Collection_shareId_key" ON "Collection"("shareId");

-- CreateIndex
CREATE INDEX "Collection_ownerId_idx" ON "Collection"("ownerId");

-- CreateIndex
CREATE INDEX "Collection_videoId_idx" ON "Collection"("videoId");

-- CreateIndex
CREATE INDEX "CollectionItem_collectionId_sortOrder_idx" ON "CollectionItem"("collectionId", "sortOrder");

-- CreateIndex
CREATE INDEX "CollectionItem_momentId_idx" ON "CollectionItem"("momentId");

-- MoveData: one Video per YouTube video, metadata from its latest project
INSERT INTO "Video" ("id", "youtubeId", "title", "channelName", "thumbnailUrl", "durationSeconds", "notes", "createdAt", "updatedAt")
SELECT
    'v' || lower(hex(randomblob(12))),
    p."youtubeId",
    p."videoTitle",
    p."channelName",
    p."thumbnailUrl",
    (SELECT max(d."durationSeconds") FROM "VideoProject" d WHERE d."youtubeId" = p."youtubeId"),
    '',
    (SELECT min(c."createdAt") FROM "VideoProject" c WHERE c."youtubeId" = p."youtubeId"),
    p."updatedAt"
FROM "VideoProject" p
WHERE p."rowid" = (
    SELECT l."rowid" FROM "VideoProject" l
    WHERE l."youtubeId" = p."youtubeId"
    ORDER BY l."updatedAt" DESC, l."rowid" DESC
    LIMIT 1
);

-- MoveData: projects become collections (same id and shareId)
INSERT INTO "Collection" ("id", "shareId", "ownerId", "title", "description", "videoId", "createdAt", "updatedAt")
SELECT
    p."id",
    p."shareId",
    p."ownerId",
    coalesce(nullif(trim(p."title"), ''), nullif(trim(p."videoTitle"), ''), 'Untitled video'),
    '',
    v."id",
    p."createdAt",
    p."updatedAt"
FROM "VideoProject" p
JOIN "Video" v ON v."youtubeId" = p."youtubeId";

-- MoveData: highlights become moments (same id)
INSERT INTO "Moment" ("id", "videoId", "title", "startTime", "endTime", "notes", "source", "createdAt", "updatedAt")
SELECT
    h."id",
    v."id",
    h."title",
    CAST(h."startTime" AS REAL),
    CAST(h."endTime" AS REAL),
    h."notes",
    h."source",
    h."createdAt",
    h."updatedAt"
FROM "Highlight" h
JOIN "VideoProject" p ON p."id" = h."projectId"
JOIN "Video" v ON v."youtubeId" = p."youtubeId";

-- MoveData: each project's highlights, in order
INSERT INTO "CollectionItem" ("collectionId", "momentId", "sortOrder")
SELECT h."projectId", h."id", h."sortOrder"
FROM "Highlight" h;

-- MoveData: JSON tag lists become shared tags. The key lower-cases ASCII only,
-- exactly like tagKey() in src/server/tags.ts.
INSERT OR IGNORE INTO "Tag" ("id", "name", "key")
SELECT
    't' || lower(hex(randomblob(12))),
    trim(j."value"),
    lower(trim(j."value"))
FROM "Highlight" h, json_each(CASE WHEN json_valid(h."tags") AND json_type(h."tags") = 'array' THEN h."tags" ELSE '[]' END) j
WHERE j."type" = 'text' AND trim(j."value") <> ''
ORDER BY h."createdAt", j."key";

-- MoveData: link moments to their tags
INSERT OR IGNORE INTO "MomentTag" ("momentId", "tagId")
SELECT h."id", t."id"
FROM "Highlight" h, json_each(CASE WHEN json_valid(h."tags") AND json_type(h."tags") = 'array' THEN h."tags" ELSE '[]' END) j
JOIN "Tag" t ON t."key" = lower(trim(j."value"))
WHERE j."type" = 'text' AND trim(j."value") <> '';

-- DropTable (Highlight first: it references VideoProject)
DROP TABLE "Highlight";

-- DropTable
DROP TABLE "VideoProject";
