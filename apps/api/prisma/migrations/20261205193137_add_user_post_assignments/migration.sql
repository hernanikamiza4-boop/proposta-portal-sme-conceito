-- CreateTable
CREATE TABLE "user_post_assignments" (
    "userId" UUID NOT NULL,
    "postId" UUID NOT NULL,
    "assignedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_post_assignments_pkey" PRIMARY KEY ("userId","postId")
);

-- CreateIndex
CREATE INDEX "user_post_assignments_postId_userId_idx" ON "user_post_assignments"("postId", "userId");

-- AddForeignKey
ALTER TABLE "user_post_assignments" ADD CONSTRAINT "user_post_assignments_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_post_assignments" ADD CONSTRAINT "user_post_assignments_postId_fkey" FOREIGN KEY ("postId") REFERENCES "posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
