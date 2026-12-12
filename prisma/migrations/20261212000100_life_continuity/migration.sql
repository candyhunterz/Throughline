-- Life continuity: domains, threads, goals, outcomes, evidence, activities, events,
-- reflections, reviews, change proposals and audit trail.
-- Non-destructive: only adds tables, nullable/defaulted columns and indexes.

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "timeZone" TEXT NOT NULL DEFAULT 'UTC';

-- AlterTable
ALTER TABLE "AgentRequest" ADD COLUMN     "resourceKey" TEXT;

-- CreateTable
CREATE TABLE "LifeSettings" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "aiUsageEnabled" BOOLEAN NOT NULL DEFAULT false,
    "allocationEnabled" BOOLEAN NOT NULL DEFAULT false,
    "allocationProduction" INTEGER,
    "allocationOptimization" INTEGER,
    "allocationExploration" INTEGER,
    "reviewsEnabled" BOOLEAN NOT NULL DEFAULT true,
    "inactiveThreadDays" INTEGER NOT NULL DEFAULT 45,
    "agentsMayDirectlyUpdate" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LifeSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LifeDomain" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "color" TEXT NOT NULL DEFAULT '#14b8a6',
    "icon" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "archivedAt" TIMESTAMP(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "confirmation" TEXT NOT NULL DEFAULT 'confirmed',
    "sourceType" TEXT NOT NULL DEFAULT 'user',
    "sourceLabel" TEXT,
    "sourceTokenId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LifeDomain_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LifeThread" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "type" TEXT NOT NULL DEFAULT 'open_ended',
    "status" TEXT NOT NULL DEFAULT 'active',
    "motivation" TEXT,
    "significance" TEXT,
    "desiredOutcomes" TEXT,
    "currentFocus" TEXT,
    "targetDate" TIMESTAMP(3),
    "notes" TEXT,
    "links" JSONB NOT NULL DEFAULT '[]',
    "visibility" TEXT NOT NULL DEFAULT 'standard',
    "priority" BOOLEAN NOT NULL DEFAULT false,
    "confirmation" TEXT NOT NULL DEFAULT 'confirmed',
    "curriculumId" INTEGER,
    "version" INTEGER NOT NULL DEFAULT 1,
    "sourceType" TEXT NOT NULL DEFAULT 'user',
    "sourceLabel" TEXT,
    "sourceTokenId" TEXT,
    "externalId" TEXT,
    "statusChangedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastMeaningfulAt" TIMESTAMP(3),
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LifeThread_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LifeThreadDomain" (
    "threadId" TEXT NOT NULL,
    "domainId" TEXT NOT NULL,

    CONSTRAINT "LifeThreadDomain_pkey" PRIMARY KEY ("threadId","domainId")
);

-- CreateTable
CREATE TABLE "LifeGoal" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "threadId" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'goal',
    "title" TEXT NOT NULL,
    "successDescription" TEXT,
    "targetValue" DOUBLE PRECISION,
    "currentValue" DOUBLE PRECISION,
    "unit" TEXT,
    "baselineValue" DOUBLE PRECISION,
    "targetDate" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'open',
    "statusNote" TEXT,
    "achievedAt" TIMESTAMP(3),
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 1,
    "confirmation" TEXT NOT NULL DEFAULT 'confirmed',
    "sourceType" TEXT NOT NULL DEFAULT 'user',
    "sourceLabel" TEXT,
    "sourceTokenId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LifeGoal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LifeGoalObservation" (
    "id" TEXT NOT NULL,
    "goalId" TEXT NOT NULL,
    "value" DOUBLE PRECISION,
    "note" TEXT,
    "isEstimate" BOOLEAN NOT NULL DEFAULT false,
    "observedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sourceType" TEXT NOT NULL DEFAULT 'user',
    "sourceLabel" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LifeGoalObservation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LifeOutcome" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "category" TEXT NOT NULL DEFAULT 'personal_milestone',
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "occurredEndAt" TIMESTAMP(3),
    "datePrecision" TEXT NOT NULL DEFAULT 'day',
    "significance" TEXT,
    "reflection" TEXT,
    "status" TEXT NOT NULL DEFAULT 'confirmed',
    "contribution" TEXT NOT NULL DEFAULT 'human',
    "impactValue" DOUBLE PRECISION,
    "impactUnit" TEXT,
    "impactKind" TEXT,
    "impactIsEstimate" BOOLEAN NOT NULL DEFAULT false,
    "impactIsProjected" BOOLEAN NOT NULL DEFAULT false,
    "visibility" TEXT NOT NULL DEFAULT 'standard',
    "version" INTEGER NOT NULL DEFAULT 1,
    "sourceType" TEXT NOT NULL DEFAULT 'user',
    "sourceLabel" TEXT,
    "sourceTokenId" TEXT,
    "externalId" TEXT,
    "dedupeKey" TEXT,
    "corroborations" INTEGER NOT NULL DEFAULT 0,
    "confirmedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LifeOutcome_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LifeOutcomeThread" (
    "outcomeId" TEXT NOT NULL,
    "threadId" TEXT NOT NULL,

    CONSTRAINT "LifeOutcomeThread_pkey" PRIMARY KEY ("outcomeId","threadId")
);

-- CreateTable
CREATE TABLE "LifeOutcomeDomain" (
    "outcomeId" TEXT NOT NULL,
    "domainId" TEXT NOT NULL,

    CONSTRAINT "LifeOutcomeDomain_pkey" PRIMARY KEY ("outcomeId","domainId")
);

-- CreateTable
CREATE TABLE "LifeEvidence" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "outcomeId" TEXT,
    "goalId" TEXT,
    "kind" TEXT NOT NULL DEFAULT 'url',
    "title" TEXT,
    "url" TEXT,
    "description" TEXT,
    "capturedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sourceType" TEXT NOT NULL DEFAULT 'user',
    "sourceLabel" TEXT,
    "sourceTokenId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LifeEvidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LifeActivity" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "details" TEXT,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "humanMinutes" INTEGER,
    "humanMinutesEstimate" BOOLEAN NOT NULL DEFAULT false,
    "aiRuntimeMinutes" INTEGER,
    "agentCount" INTEGER,
    "tokenCount" INTEGER,
    "humanInvolvement" TEXT NOT NULL DEFAULT 'unknown',
    "aiInvolvement" TEXT NOT NULL DEFAULT 'none',
    "classification" TEXT NOT NULL DEFAULT 'unclassified',
    "reflection" TEXT,
    "evidenceUrl" TEXT,
    "visibility" TEXT NOT NULL DEFAULT 'standard',
    "version" INTEGER NOT NULL DEFAULT 1,
    "sourceType" TEXT NOT NULL DEFAULT 'user',
    "sourceLabel" TEXT,
    "sourceTokenId" TEXT,
    "externalId" TEXT,
    "dedupeKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LifeActivity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LifeActivityThread" (
    "activityId" TEXT NOT NULL,
    "threadId" TEXT NOT NULL,

    CONSTRAINT "LifeActivityThread_pkey" PRIMARY KEY ("activityId","threadId")
);

-- CreateTable
CREATE TABLE "LifeActivityOutcome" (
    "activityId" TEXT NOT NULL,
    "outcomeId" TEXT NOT NULL,

    CONSTRAINT "LifeActivityOutcome_pkey" PRIMARY KEY ("activityId","outcomeId")
);

-- CreateTable
CREATE TABLE "LifeEvent" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "eventType" TEXT NOT NULL DEFAULT 'memory',
    "timeframe" TEXT NOT NULL DEFAULT 'historical',
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3),
    "datePrecision" TEXT NOT NULL DEFAULT 'day',
    "location" TEXT,
    "people" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "mediaLinks" JSONB NOT NULL DEFAULT '[]',
    "reflection" TEXT,
    "visibility" TEXT NOT NULL DEFAULT 'standard',
    "confirmation" TEXT NOT NULL DEFAULT 'confirmed',
    "version" INTEGER NOT NULL DEFAULT 1,
    "sourceType" TEXT NOT NULL DEFAULT 'user',
    "sourceLabel" TEXT,
    "sourceTokenId" TEXT,
    "externalId" TEXT,
    "dedupeKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LifeEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LifeEventThread" (
    "eventId" TEXT NOT NULL,
    "threadId" TEXT NOT NULL,

    CONSTRAINT "LifeEventThread_pkey" PRIMARY KEY ("eventId","threadId")
);

-- CreateTable
CREATE TABLE "LifeEventDomain" (
    "eventId" TEXT NOT NULL,
    "domainId" TEXT NOT NULL,

    CONSTRAINT "LifeEventDomain_pkey" PRIMARY KEY ("eventId","domainId")
);

-- CreateTable
CREATE TABLE "LifeReflection" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'observation',
    "authorType" TEXT NOT NULL DEFAULT 'user',
    "status" TEXT NOT NULL DEFAULT 'active',
    "threadId" TEXT,
    "domainId" TEXT,
    "periodStart" TIMESTAMP(3),
    "periodEnd" TIMESTAMP(3),
    "important" BOOLEAN NOT NULL DEFAULT false,
    "visibility" TEXT NOT NULL DEFAULT 'standard',
    "supersedesId" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "sourceType" TEXT NOT NULL DEFAULT 'user',
    "sourceLabel" TEXT,
    "sourceTokenId" TEXT,
    "externalId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LifeReflection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LifeReview" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "title" TEXT,
    "body" TEXT NOT NULL,
    "answers" JSONB NOT NULL DEFAULT '{}',
    "authorType" TEXT NOT NULL DEFAULT 'user',
    "visibility" TEXT NOT NULL DEFAULT 'standard',
    "version" INTEGER NOT NULL DEFAULT 1,
    "sourceType" TEXT NOT NULL DEFAULT 'user',
    "sourceLabel" TEXT,
    "sourceTokenId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LifeReview_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LifeChangeProposal" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "patch" JSONB NOT NULL,
    "reason" TEXT,
    "baseVersion" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "sourceLabel" TEXT,
    "sourceTokenId" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LifeChangeProposal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LifeChange" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "fields" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "summary" TEXT,
    "actorType" TEXT NOT NULL,
    "actorLabel" TEXT,
    "tokenId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LifeChange_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LifeSettings_userId_key" ON "LifeSettings"("userId");

-- CreateIndex
CREATE INDEX "LifeDomain_userId_sortOrder_idx" ON "LifeDomain"("userId", "sortOrder");

-- CreateIndex
CREATE INDEX "LifeThread_userId_status_idx" ON "LifeThread"("userId", "status");

-- CreateIndex
CREATE INDEX "LifeThread_userId_lastMeaningfulAt_idx" ON "LifeThread"("userId", "lastMeaningfulAt");

-- CreateIndex
CREATE INDEX "LifeThread_curriculumId_idx" ON "LifeThread"("curriculumId");

-- CreateIndex
CREATE UNIQUE INDEX "LifeThread_userId_externalId_key" ON "LifeThread"("userId", "externalId");

-- CreateIndex
CREATE INDEX "LifeThreadDomain_domainId_idx" ON "LifeThreadDomain"("domainId");

-- CreateIndex
CREATE INDEX "LifeGoal_userId_status_idx" ON "LifeGoal"("userId", "status");

-- CreateIndex
CREATE INDEX "LifeGoal_threadId_idx" ON "LifeGoal"("threadId");

-- CreateIndex
CREATE INDEX "LifeGoalObservation_goalId_observedAt_idx" ON "LifeGoalObservation"("goalId", "observedAt");

-- CreateIndex
CREATE INDEX "LifeOutcome_userId_occurredAt_idx" ON "LifeOutcome"("userId", "occurredAt");

-- CreateIndex
CREATE INDEX "LifeOutcome_userId_status_idx" ON "LifeOutcome"("userId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "LifeOutcome_userId_dedupeKey_key" ON "LifeOutcome"("userId", "dedupeKey");

-- CreateIndex
CREATE INDEX "LifeOutcomeThread_threadId_idx" ON "LifeOutcomeThread"("threadId");

-- CreateIndex
CREATE INDEX "LifeOutcomeDomain_domainId_idx" ON "LifeOutcomeDomain"("domainId");

-- CreateIndex
CREATE INDEX "LifeEvidence_userId_idx" ON "LifeEvidence"("userId");

-- CreateIndex
CREATE INDEX "LifeEvidence_outcomeId_idx" ON "LifeEvidence"("outcomeId");

-- CreateIndex
CREATE INDEX "LifeEvidence_goalId_idx" ON "LifeEvidence"("goalId");

-- CreateIndex
CREATE INDEX "LifeActivity_userId_occurredAt_idx" ON "LifeActivity"("userId", "occurredAt");

-- CreateIndex
CREATE UNIQUE INDEX "LifeActivity_userId_dedupeKey_key" ON "LifeActivity"("userId", "dedupeKey");

-- CreateIndex
CREATE INDEX "LifeActivityThread_threadId_idx" ON "LifeActivityThread"("threadId");

-- CreateIndex
CREATE INDEX "LifeActivityOutcome_outcomeId_idx" ON "LifeActivityOutcome"("outcomeId");

-- CreateIndex
CREATE INDEX "LifeEvent_userId_startDate_idx" ON "LifeEvent"("userId", "startDate");

-- CreateIndex
CREATE UNIQUE INDEX "LifeEvent_userId_dedupeKey_key" ON "LifeEvent"("userId", "dedupeKey");

-- CreateIndex
CREATE INDEX "LifeEventThread_threadId_idx" ON "LifeEventThread"("threadId");

-- CreateIndex
CREATE INDEX "LifeEventDomain_domainId_idx" ON "LifeEventDomain"("domainId");

-- CreateIndex
CREATE INDEX "LifeReflection_userId_createdAt_idx" ON "LifeReflection"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "LifeReflection_threadId_idx" ON "LifeReflection"("threadId");

-- CreateIndex
CREATE UNIQUE INDEX "LifeReflection_userId_externalId_key" ON "LifeReflection"("userId", "externalId");

-- CreateIndex
CREATE INDEX "LifeReview_userId_period_periodStart_idx" ON "LifeReview"("userId", "period", "periodStart");

-- CreateIndex
CREATE INDEX "LifeChangeProposal_userId_status_idx" ON "LifeChangeProposal"("userId", "status");

-- CreateIndex
CREATE INDEX "LifeChangeProposal_entityType_entityId_idx" ON "LifeChangeProposal"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "LifeChange_userId_createdAt_idx" ON "LifeChange"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "LifeChange_entityType_entityId_idx" ON "LifeChange"("entityType", "entityId");

-- AddForeignKey
ALTER TABLE "LifeSettings" ADD CONSTRAINT "LifeSettings_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LifeDomain" ADD CONSTRAINT "LifeDomain_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LifeThread" ADD CONSTRAINT "LifeThread_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LifeThread" ADD CONSTRAINT "LifeThread_curriculumId_fkey" FOREIGN KEY ("curriculumId") REFERENCES "Curriculum"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LifeThreadDomain" ADD CONSTRAINT "LifeThreadDomain_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "LifeThread"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LifeThreadDomain" ADD CONSTRAINT "LifeThreadDomain_domainId_fkey" FOREIGN KEY ("domainId") REFERENCES "LifeDomain"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LifeGoal" ADD CONSTRAINT "LifeGoal_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LifeGoal" ADD CONSTRAINT "LifeGoal_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "LifeThread"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LifeGoalObservation" ADD CONSTRAINT "LifeGoalObservation_goalId_fkey" FOREIGN KEY ("goalId") REFERENCES "LifeGoal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LifeOutcome" ADD CONSTRAINT "LifeOutcome_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LifeOutcomeThread" ADD CONSTRAINT "LifeOutcomeThread_outcomeId_fkey" FOREIGN KEY ("outcomeId") REFERENCES "LifeOutcome"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LifeOutcomeThread" ADD CONSTRAINT "LifeOutcomeThread_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "LifeThread"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LifeOutcomeDomain" ADD CONSTRAINT "LifeOutcomeDomain_outcomeId_fkey" FOREIGN KEY ("outcomeId") REFERENCES "LifeOutcome"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LifeOutcomeDomain" ADD CONSTRAINT "LifeOutcomeDomain_domainId_fkey" FOREIGN KEY ("domainId") REFERENCES "LifeDomain"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LifeEvidence" ADD CONSTRAINT "LifeEvidence_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LifeEvidence" ADD CONSTRAINT "LifeEvidence_outcomeId_fkey" FOREIGN KEY ("outcomeId") REFERENCES "LifeOutcome"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LifeEvidence" ADD CONSTRAINT "LifeEvidence_goalId_fkey" FOREIGN KEY ("goalId") REFERENCES "LifeGoal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LifeActivity" ADD CONSTRAINT "LifeActivity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LifeActivityThread" ADD CONSTRAINT "LifeActivityThread_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "LifeActivity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LifeActivityThread" ADD CONSTRAINT "LifeActivityThread_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "LifeThread"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LifeActivityOutcome" ADD CONSTRAINT "LifeActivityOutcome_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "LifeActivity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LifeActivityOutcome" ADD CONSTRAINT "LifeActivityOutcome_outcomeId_fkey" FOREIGN KEY ("outcomeId") REFERENCES "LifeOutcome"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LifeEvent" ADD CONSTRAINT "LifeEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LifeEventThread" ADD CONSTRAINT "LifeEventThread_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "LifeEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LifeEventThread" ADD CONSTRAINT "LifeEventThread_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "LifeThread"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LifeEventDomain" ADD CONSTRAINT "LifeEventDomain_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "LifeEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LifeEventDomain" ADD CONSTRAINT "LifeEventDomain_domainId_fkey" FOREIGN KEY ("domainId") REFERENCES "LifeDomain"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LifeReflection" ADD CONSTRAINT "LifeReflection_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LifeReflection" ADD CONSTRAINT "LifeReflection_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "LifeThread"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LifeReflection" ADD CONSTRAINT "LifeReflection_domainId_fkey" FOREIGN KEY ("domainId") REFERENCES "LifeDomain"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LifeReview" ADD CONSTRAINT "LifeReview_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LifeChangeProposal" ADD CONSTRAINT "LifeChangeProposal_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LifeChange" ADD CONSTRAINT "LifeChange_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
