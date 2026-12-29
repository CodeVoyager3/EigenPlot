-- Creates EigenPlot's tables in a NEW Supabase project.
-- Paste into the Supabase SQL Editor and run once. Matches prisma/schema.prisma.
-- It never drops anything: if a table already exists it stops with an error.

BEGIN;

-- CreateTable
CREATE TABLE "Project" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "data" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Project_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Equation" (
    "id" TEXT NOT NULL,
    "expression" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "visible" BOOLEAN NOT NULL DEFAULT true,
    "projectId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Equation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Project_userId_updatedAt_idx" ON "Project"("userId", "updatedAt");

-- CreateIndex
CREATE INDEX "Equation_projectId_createdAt_idx" ON "Equation"("projectId", "createdAt");

-- AddForeignKey
ALTER TABLE "Equation" ADD CONSTRAINT "Equation_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Supabase serves every table in "public" through a web API that anyone holding the
-- project's public key can call. EigenPlot does not use that API: the server connects
-- directly and checks ownership itself. Row level security with no policies closes it.
ALTER TABLE "Project" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Equation" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "Project", "Equation" FROM anon, authenticated;

COMMIT;
