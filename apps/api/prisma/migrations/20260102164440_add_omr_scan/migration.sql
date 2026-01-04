-- CreateEnum
CREATE TYPE "OMRStatus" AS ENUM ('PENDING', 'PROCESSING', 'PROCESSED', 'FAILED');

-- CreateTable
CREATE TABLE "omr_scans" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "quiz_id" TEXT,
    "template_id" TEXT NOT NULL,
    "scan_data" JSONB NOT NULL,
    "image_uri" TEXT,
    "image_base64" TEXT,
    "status" "OMRStatus" NOT NULL DEFAULT 'PENDING',
    "processed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "omr_scans_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "omr_scans_user_id_idx" ON "omr_scans"("user_id");

-- CreateIndex
CREATE INDEX "omr_scans_quiz_id_idx" ON "omr_scans"("quiz_id");

-- AddForeignKey
ALTER TABLE "omr_scans" ADD CONSTRAINT "omr_scans_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "omr_scans" ADD CONSTRAINT "omr_scans_quiz_id_fkey" FOREIGN KEY ("quiz_id") REFERENCES "quizzes"("id") ON DELETE SET NULL ON UPDATE CASCADE;
