-- AlterTable
ALTER TABLE "Note" ADD COLUMN     "pinned" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Phase" ADD COLUMN     "dependencies" INTEGER[] DEFAULT ARRAY[]::INTEGER[];

-- AlterTable
ALTER TABLE "Topic" ADD COLUMN     "tags" TEXT[] DEFAULT ARRAY[]::TEXT[];
