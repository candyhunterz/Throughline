/**
 * Full-page screenshots of the life pages, in light and dark, for design review.
 *
 * Seeds one realistic fictional life (Ada Example, in America/Los_Angeles): domains, threads
 * in every state, outcomes in every status, events across many years, reflections, saved
 * reviews and agent reports waiting for a decision. Everyone and everything in it is made up.
 *
 * Run with `npm run test:e2e:screenshots`. Pictures land in e2e/screenshots/.
 */
import crypto from "node:crypto";
import path from "node:path";
import type { Page, TestInfo } from "@playwright/test";
import { periodBounds } from "@/lib/life/time";
import { test, expect, type E2EUser } from "./fixtures";
import type { TestDb } from "./db";
import {
  daysAgo,
  on,
  seedActivity,
  seedChange,
  seedCurriculum,
  seedDomain,
  seedEvent,
  seedGoal,
  seedOutcome,
  seedPhase,
  seedProposal,
  seedReflection,
  seedReview,
  seedSettings,
  seedThread,
  seedTimeLog,
} from "./seed";

const THEMES = ["light", "dark"] as const;
type Theme = (typeof THEMES)[number];

const DESKTOP = { width: 1440, height: 900 };
const MOBILE = { width: 412, height: 915 };

const DAY = 86_400_000;
const daysAhead = (days: number) => new Date(Date.now() + days * DAY);

async function seedLife(db: TestDb, user: E2EUser) {
  const uid = user.id;
  await seedSettings(db, uid, { aiUsageEnabled: true });

  const health = await seedDomain(db, uid, { name: "Health", icon: "🏃", color: "#22c55e", sortOrder: 0 });
  const creative = await seedDomain(db, uid, { name: "Creative life", icon: "🎨", color: "#a855f7", sortOrder: 1 });
  const work = await seedDomain(db, uid, { name: "Career", icon: "💼", color: "#0ea5e9", sortOrder: 2 });
  const home = await seedDomain(db, uid, { name: "Home & garden", icon: "🌱", color: "#84cc16", sortOrder: 3 });
  const people = await seedDomain(db, uid, { name: "Friends & family", icon: "💛", color: "#f59e0b", sortOrder: 4 });
  const learning = await seedDomain(db, uid, { name: "Learning", icon: "📚", color: "#14b8a6", sortOrder: 5 });

  const portuguese = await seedCurriculum(db, uid, { name: "Conversational Portuguese", icon: "🇵🇹", description: "From café orders to real conversations." });
  const phrases = await seedPhase(db, portuguese.id, { name: "Everyday phrases" });
  await seedTimeLog(db, { curriculumId: portuguese.id, phaseId: phrases.id, minutes: 45, date: daysAgo(1), description: "Flashcards on the tram" });
  await seedTimeLog(db, { curriculumId: portuguese.id, phaseId: phrases.id, minutes: 30, date: daysAgo(3), description: "Podcast episode 12" });

  const book = await seedThread(db, uid, {
    title: "Write a children's book",
    type: "project",
    status: "active",
    priority: true,
    description: "A picture book about a dog who is afraid of the sea, for my niece.",
    motivation: "I want to make something she can hold, and that I can read to her.",
    currentFocus: "Chapter three, and finding an illustrator.",
    targetDate: daysAhead(120),
    createdAt: daysAgo(160),
    lastMeaningfulAt: daysAgo(1),
    links: [{ label: "Draft folder", url: "https://example.com/drafts/biscuit-and-the-sea" }],
    domainIds: [creative.id, people.id],
  });
  const swim = await seedThread(db, uid, {
    title: "Swim in the sea all year",
    type: "practice",
    status: "ongoing",
    description: "One cold-water swim a week, every week, with the Tuesday group.",
    createdAt: daysAgo(400),
    lastMeaningfulAt: daysAgo(4),
    domainIds: [health.id],
  });
  const lang = await seedThread(db, uid, {
    title: "Learn Portuguese",
    type: "learning",
    status: "active",
    currentFocus: "Holding a ten-minute conversation without English.",
    curriculumId: portuguese.id,
    createdAt: daysAgo(240),
    lastMeaningfulAt: daysAgo(1),
    domainIds: [learning.id],
  });
  const pottery = await seedThread(db, uid, {
    title: "Try wheel pottery",
    type: "interest",
    status: "exploring",
    description: "Two taster sessions booked at the community studio.",
    createdAt: daysAgo(12),
    domainIds: [creative.id],
  });
  const garden = await seedThread(db, uid, {
    title: "Grow vegetables on the allotment",
    type: "practice",
    status: "paused",
    description: "Resting over winter. Seeds are sorted for March.",
    createdAt: daysAgo(700),
    statusChangedAt: daysAgo(60),
    lastMeaningfulAt: daysAgo(60),
    domainIds: [home.id],
  });
  const promotion = await seedThread(db, uid, {
    title: "Lead the data platform migration",
    type: "project",
    status: "completed",
    createdAt: daysAgo(500),
    statusChangedAt: daysAgo(90),
    domainIds: [work.id],
  });
  await seedThread(db, uid, {
    title: "Train for a triathlon",
    type: "goal",
    status: "archived",
    description: "Let go of this one. Swimming turned out to be the part I loved.",
    createdAt: daysAgo(900),
    statusChangedAt: daysAgo(300),
    domainIds: [health.id],
  });
  // An agent's suggestion, waiting for a yes or no.
  await seedThread(db, uid, {
    title: "Start a neighbourhood book swap",
    type: "project",
    status: "exploring",
    confirmation: "proposed",
    sourceType: "agent",
    sourceLabel: "Hermes",
    description: "You mentioned this in three reflections this autumn.",
    domainIds: [people.id],
  });

  await seedGoal(db, uid, book.id, {
    title: "Finish the first full draft",
    successDescription: "Every page written, even the clumsy ones.",
    targetValue: 12,
    currentValue: 7,
    baselineValue: 0,
    unit: "chapters",
    targetDate: daysAhead(45),
    sortOrder: 0,
  });
  await seedGoal(db, uid, book.id, { title: "Find an illustrator", kind: "milestone", sortOrder: 1 });
  await seedGoal(db, uid, book.id, { title: "Outline the story", kind: "milestone", status: "achieved", achievedAt: daysAgo(100), sortOrder: 2 });
  await seedGoal(db, uid, swim.id, { title: "Swim every week of winter", targetValue: 16, currentValue: 9, unit: "weeks", sortOrder: 0 });

  // Outcomes, one in every status.
  const chapter = await seedOutcome(db, uid, {
    title: "Finished the first draft of chapter three",
    status: "reported",
    category: "creative_work",
    occurredAt: daysAgo(1),
    sourceType: "agent",
    sourceLabel: "Hermes",
    dedupeKey: "book:chapter-3:draft-1",
    corroborations: 1,
    contribution: "human",
    threadIds: [book.id],
    domainIds: [creative.id],
    evidence: [{ kind: "document", title: "Chapter three draft", url: "https://example.com/drafts/chapter-3" }],
  });
  await seedOutcome(db, uid, {
    title: "Automated the weekly swim-group sign-up",
    status: "reported",
    category: "time_reclaimed",
    occurredAt: daysAgo(2),
    sourceType: "agent",
    sourceLabel: "Atlas",
    contribution: "ai_assisted",
    impactKind: "recurring_time_saved",
    impactValue: 30,
    impactUnit: "minutes a week",
    threadIds: [swim.id],
  });
  await seedOutcome(db, uid, {
    title: "Held a ten-minute conversation in Portuguese",
    status: "verified",
    category: "skill",
    occurredAt: daysAgo(3),
    significance: "The café owner answered me in Portuguese, not English.",
    threadIds: [lang.id],
    domainIds: [learning.id],
    evidence: [{ kind: "photo", title: "Voice note from the lesson", url: "https://example.com/notes/conversation" }],
  });
  await seedOutcome(db, uid, {
    title: "Swam through the first frost",
    status: "confirmed",
    category: "personal_milestone",
    occurredAt: daysAgo(4),
    threadIds: [swim.id],
    domainIds: [health.id],
  });
  await seedOutcome(db, uid, {
    title: "Shipped the new data platform",
    status: "verified",
    category: "professional",
    occurredAt: daysAgo(95),
    contribution: "collaborative",
    impactKind: "project_delivered",
    impactValue: 1,
    threadIds: [promotion.id],
    domainIds: [work.id],
    evidence: [{ kind: "url", title: "Launch note", url: "https://example.com/launch-note" }],
  });
  await seedOutcome(db, uid, {
    title: "Send the manuscript to three illustrators",
    status: "planned",
    category: "creative_work",
    occurredAt: daysAhead(30),
    datePrecision: "month",
    threadIds: [book.id],
  });
  await seedOutcome(db, uid, {
    title: "Harvested 20 kg of potatoes",
    status: "dismissed",
    category: "personal_milestone",
    occurredAt: daysAgo(70),
    sourceType: "agent",
    sourceLabel: "Hermes",
    description: "Read from a photo caption. It was the neighbour's plot.",
    threadIds: [garden.id],
  });

  // Activities this week and month, some with agents doing the heavy lifting.
  const activities = [
    { summary: "Rewrote the opening of chapter three", days: 1, humanMinutes: 95, classification: "production", aiInvolvement: "light", threadIds: [book.id], outcomeIds: [chapter.id] },
    { summary: "Cold swim with the Tuesday group", days: 4, humanMinutes: 40, classification: "enjoyment", aiInvolvement: "none", threadIds: [swim.id] },
    { summary: "Portuguese lesson with Inês", days: 3, humanMinutes: 60, classification: "exploration", aiInvolvement: "none", threadIds: [lang.id] },
    { summary: "Agent drafted the illustrator brief", days: 2, humanMinutes: 15, aiRuntimeMinutes: 25, agentCount: 2, tokenCount: 180_000, classification: "production", aiInvolvement: "substantial", sourceType: "agent", sourceLabel: "Hermes", threadIds: [book.id] },
    { summary: "Tuned the sign-up automation", days: 6, humanMinutes: 20, aiRuntimeMinutes: 12, agentCount: 1, tokenCount: 64_000, classification: "optimization", aiInvolvement: "primary", sourceType: "agent", sourceLabel: "Atlas", threadIds: [swim.id] },
    { summary: "Compared pottery studios", days: 9, humanMinutes: 30, aiRuntimeMinutes: 8, agentCount: 1, tokenCount: 22_000, classification: "exploration", aiInvolvement: "substantial", threadIds: [pottery.id] },
  ];
  for (const { days, ...activity } of activities) await seedActivity(db, uid, { ...activity, occurredAt: daysAgo(days) });

  // Life events across many years, plus one hope for next year.
  const year = new Date().getUTCFullYear();
  await seedEvent(db, uid, { title: "Graduated in geography", eventType: "first", startDate: on(2009, 7, 2), location: "Leeds", domainIds: [learning.id] });
  await seedEvent(db, uid, { title: "First solo trip to Iceland", eventType: "travel", startDate: on(2012, 8, 3), endDate: on(2012, 8, 17), location: "Reykjavík" });
  await seedEvent(db, uid, { title: "Moved to Bristol", eventType: "move", startDate: on(2015, 9, 1), datePrecision: "month", location: "Bristol" });
  await seedEvent(db, uid, { title: "Changed careers into data engineering", eventType: "career", startDate: on(2018, 1, 8), domainIds: [work.id], reflection: "Scary and right." });
  await seedEvent(db, uid, { title: "Moved to Lisbon", eventType: "move", startDate: on(2021, 6, 15), datePrecision: "month", location: "Lisbon", people: ["Sam Example"] });
  await seedEvent(db, uid, { title: "Adopted Biscuit", eventType: "relationship", startDate: on(2023, 11, 12), people: ["Biscuit the dog"], domainIds: [people.id] });
  await seedEvent(db, uid, { title: "Joined the Tuesday sea swimmers", eventType: "first", startDate: daysAgo(400), threadIds: [swim.id], domainIds: [health.id] });
  await seedEvent(db, uid, { title: "Walk the Camino Portugués", eventType: "travel", timeframe: "planned", startDate: on(year + 1, 5, 1), datePrecision: "month" });
  await seedEvent(db, uid, {
    title: "Weekend in Porto",
    eventType: "travel",
    confirmation: "proposed",
    sourceType: "agent",
    sourceLabel: "Hermes",
    startDate: daysAgo(30),
  });

  await seedReflection(db, uid, {
    body: "Writing for one specific child makes every sentence easier to judge.",
    kind: "lesson",
    threadId: book.id,
    important: true,
    createdAt: daysAgo(20),
  });
  await seedReflection(db, uid, { body: "I like the swim more on the days I almost didn't go.", kind: "observation", threadId: swim.id, createdAt: daysAgo(4) });
  await seedReflection(db, uid, {
    body: "You seem to write most on mornings after a swim.",
    kind: "observation",
    authorType: "agent",
    sourceLabel: "Hermes",
    threadId: book.id,
    createdAt: daysAgo(2),
  });

  await seedProposal(db, uid, {
    entityType: "thread",
    entityId: book.id,
    patch: { currentFocus: "Finding an illustrator before finishing chapter four." },
    reason: "Your last three activities were about the illustrator brief.",
    baseVersion: 1,
    sourceLabel: "Hermes",
  });

  // A little history for the thread page: which fields changed and who changed them.
  for (const [action, fields, days, actorType] of [
    ["created", [], 160, "user"],
    ["updated", ["currentFocus"], 30, "user"],
    ["updated", ["description"], 5, "agent"],
  ] as const) {
    await seedChange(db, uid, {
      entityType: "thread",
      entityId: book.id,
      action,
      fields: [...fields],
      actorType,
      actorLabel: actorType === "agent" ? "Hermes" : null,
      createdAt: daysAgo(days),
    });
  }

  const week = periodBounds("weekly", new Date(), user.timeZone);
  await seedReview(db, uid, {
    period: "weekly",
    periodStart: week.start,
    periodEnd: week.end,
    title: "Cold water, warm words",
    body: "Chapter three finally has a shape. The frost swim was the best ten minutes of the week.",
  });
  const annual = periodBounds("annual", new Date(), user.timeZone);
  await seedReview(db, uid, {
    period: "annual",
    periodStart: annual.start,
    periodEnd: annual.end,
    title: "The year I wrote for someone",
    body: "A year of small, steady things.",
    answers: {
      created: "Most of a picture book, and a lot of bread.",
      learned: "Enough Portuguese to be teased in it.",
      proudOf: "Swimming every week, even in the frost.",
      carryForward: "Writing in the morning.",
    },
  });

  await db.insert("ApiToken", {
    userId: uid,
    label: "Hermes (writing assistant)",
    // A hash of random bytes: no real token exists for this row.
    tokenHash: crypto.createHash("sha256").update(crypto.randomBytes(32)).digest("hex"),
    scopes: ["life:read", "life:write"],
    lastUsedAt: daysAgo(1),
  });

  return { book };
}

async function useTheme(page: Page, theme: Theme) {
  await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
  await page.addInitScript((value) => window.localStorage.setItem("theme", value), theme);
}

async function capture(page: Page, testInfo: TestInfo, url: string, name: string, theme: Theme) {
  await page.goto(url);
  await page.waitForLoadState("networkidle");
  await expect(page.locator("html")).toHaveClass(new RegExp(`(^|\\s)${theme}(\\s|$)`));
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: path.join(testInfo.project.testDir, "screenshots", `${name}-${theme}.png`),
    fullPage: true,
    animations: "disabled",
    caret: "hide",
  });
}

test.describe("Screenshots", () => {
  for (const theme of THEMES) {
    test(`life pages in ${theme} mode`, async ({ page, db, user }, testInfo) => {
      test.setTimeout(180_000);
      const { book } = await seedLife(db, user);
      await useTheme(page, theme);
      await page.setViewportSize(DESKTOP);

      const pages: [url: string, name: string][] = [
        ["/", "overview"],
        ["/threads", "threads"],
        [`/threads/${book.id}`, "thread-detail"],
        ["/outcomes", "outcomes"],
        ["/timeline", "timeline"],
        ["/reviews?period=weekly", "reviews-weekly"],
        ["/reviews?period=annual", "reviews-annual"],
        ["/pending", "waiting-for-you"],
        ["/ai-usage", "ai-usage"],
        ["/settings", "settings"],
      ];
      for (const [url, name] of pages) await capture(page, testInfo, url, name, theme);

      await page.setViewportSize(MOBILE);
      await capture(page, testInfo, "/", "mobile-overview", theme);
      await capture(page, testInfo, `/threads/${book.id}`, "mobile-thread-detail", theme);
    });
  }
});
