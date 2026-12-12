/**
 * Fifteen browser workflows through Throughline, one test each, as a person would do them.
 *
 * Every test runs as its own fresh fictional user (see fixtures.ts). Data a workflow needs
 * but does not itself create is seeded with SQL (seed.ts); everything else goes through the
 * UI, and agent traffic goes through the real HTTP API with a token made in Settings.
 *
 * Tests tagged @smoke also run in the mobile project.
 */
import crypto from "node:crypto";
import { readFile } from "node:fs/promises";
import { test, expect, toast, type E2EUser } from "./fixtures";
import { daysAgo, on, seedActivity, seedCurriculum, seedDomain, seedEvent, seedOutcome, seedPhase, seedThread } from "./seed";

/** Today's date as YYYY-MM-DD in the user's time zone, the format a date input takes. */
function today(user: E2EUser) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: user.timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

const THREAD_URL = /\/threads\/[a-z0-9]{20,40}$/i;

test.describe("Life workflows", () => {
  test("1. create a domain and a thread in it", { tag: "@smoke" }, async ({ page, db, user }) => {
    await page.goto("/threads/domains");
    await page.getByRole("button", { name: "New domain" }).click();
    const domainDialog = page.getByRole("dialog", { name: "New domain" });
    await domainDialog.getByLabel("Name", { exact: true }).fill("Garden");
    await domainDialog.getByLabel("Description").fill("Growing food and flowers on the allotment.");
    await domainDialog.getByRole("button", { name: "Add domain" }).click();
    await expect(toast(page, "Domain added")).toBeVisible();
    await expect(page.getByRole("region", { name: "Your domains" }).getByText("Garden", { exact: true })).toBeVisible();

    await page.goto("/threads");
    await page.getByRole("button", { name: "New thread", exact: true }).click();
    const threadDialog = page.getByRole("dialog", { name: "New thread" });
    await threadDialog.getByLabel("Title", { exact: true }).fill("Grow tomatoes from seed");
    const domainToggle = threadDialog.getByRole("button", { name: "Garden", exact: true });
    await domainToggle.click();
    await expect(domainToggle).toHaveAttribute("aria-pressed", "true");
    await threadDialog.getByRole("button", { name: "Add thread" }).click();

    await expect(toast(page, "Thread added")).toBeVisible();
    await page.waitForURL(THREAD_URL);
    await expect(page.getByRole("heading", { level: 1, name: "Grow tomatoes from seed" })).toBeVisible();
    const details = page.getByRole("complementary", { name: "Thread details" });
    await expect(details.getByRole("button", { name: "Garden", exact: true })).toHaveAttribute("aria-pressed", "true");

    const rows = await db.query<{ id: string; domains: string }>(
      `SELECT t.id, count(td."domainId")::text AS domains
         FROM "LifeThread" t LEFT JOIN "LifeThreadDomain" td ON td."threadId" = t.id
        WHERE t."userId" = $1 AND t.title = $2 GROUP BY t.id`,
      [user.id, "Grow tomatoes from seed"],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].domains).toBe("1");
    expect(page.url()).toContain(`/threads/${rows[0].id}`);
  });

  test("2. link a curriculum to a thread", async ({ page, db, user }) => {
    const curriculum = await seedCurriculum(db, user.id, { name: "Watercolour Basics", icon: "🎨" });
    const thread = await seedThread(db, user.id, { title: "Paint the coastline", type: "learning" });

    await page.goto(`/threads/${thread.id}`);
    const details = page.getByRole("complementary", { name: "Thread details" });
    await details.getByRole("combobox", { name: "Linked curriculum" }).click();
    await page.getByRole("option", { name: "Watercolour Basics" }).click();
    await expect(toast(page, "Curriculum linked")).toBeVisible();

    const open = details.getByRole("link", { name: "Open Watercolour Basics" });
    await expect(open).toHaveAttribute("href", `/curriculum/${curriculum.id}`);
    const row = await db.one<{ curriculumId: number | null }>(`SELECT "curriculumId" FROM "LifeThread" WHERE id = $1`, [thread.id]);
    expect(row.curriculumId).toBe(curriculum.id);

    await open.click();
    await expect(page.getByRole("heading", { level: 1, name: "Watercolour Basics" })).toBeVisible();
  });

  test("3. add a measurable goal and a milestone", async ({ page, db, user }) => {
    const thread = await seedThread(db, user.id, { title: "Bake bread every week", type: "practice", status: "ongoing" });
    await page.goto(`/threads/${thread.id}`);
    const goals = page.getByRole("region", { name: "Goals and milestones" });
    await expect(goals.getByText("No goals here, and that is fine.")).toBeVisible();

    await goals.getByRole("button", { name: "Add", exact: true }).click();
    let dialog = page.getByRole("dialog", { name: "Add a goal or milestone" });
    await expect(dialog.getByRole("button", { name: "Goal", exact: true })).toHaveAttribute("aria-pressed", "true");
    await dialog.getByLabel("Title", { exact: true }).fill("Bake twelve loaves");
    await dialog.getByLabel("What it would look like").fill("A loaf a week through the spring, shared with the neighbours.");
    await dialog.getByRole("switch", { name: "Track it with a number" }).click();
    await dialog.getByLabel("Target", { exact: true }).fill("12");
    await dialog.getByLabel("Unit", { exact: true }).fill("loaves");
    await dialog.getByLabel("Starting point").fill("0");
    await dialog.getByRole("button", { name: "Add", exact: true }).click();
    await expect(toast(page, "Goal added")).toBeVisible();
    await expect(dialog).toBeHidden();

    await goals.getByRole("button", { name: "Add", exact: true }).click();
    dialog = page.getByRole("dialog", { name: "Add a goal or milestone" });
    await dialog.getByRole("button", { name: "Milestone", exact: true }).click();
    await dialog.getByLabel("Title", { exact: true }).fill("First open-crumb loaf");
    await dialog.getByRole("button", { name: "Add", exact: true }).click();
    await expect(toast(page, "Milestone added")).toBeVisible();

    await expect(goals.getByRole("heading", { level: 3, name: "Bake twelve loaves" })).toBeVisible();
    await expect(goals.getByText(/12 loaves/)).toBeVisible();
    await expect(goals.getByRole("heading", { level: 3, name: "First open-crumb loaf" })).toBeVisible();
    await expect(goals.getByRole("button", { name: "Options for Bake twelve loaves" })).toBeVisible();

    const rows = await db.query<{ kind: string; title: string; targetValue: number | null; unit: string | null }>(
      `SELECT kind, title, "targetValue", unit FROM "LifeGoal" WHERE "threadId" = $1 ORDER BY kind`,
      [thread.id],
    );
    expect(rows).toEqual([
      { kind: "goal", title: "Bake twelve loaves", targetValue: 12, unit: "loaves" },
      { kind: "milestone", title: "First open-crumb loaf", targetValue: null, unit: null },
    ]);
  });

  test("4. log an activity with an estimated time", { tag: "@smoke" }, async ({ page, db, user }) => {
    const thread = await seedThread(db, user.id, { title: "Learn the cello" });
    await page.goto(`/threads/${thread.id}`);
    const activity = page.getByRole("region", { name: "Activity" });
    await expect(activity.getByText("Nothing logged here yet.")).toBeVisible();

    await activity.getByRole("button", { name: "Log activity" }).click();
    const dialog = page.getByRole("dialog", { name: "Log activity" });
    await dialog.getByLabel("What you did").fill("Practised scales and the first Bach minuet");
    await dialog.getByLabel("Your time, in minutes").fill("40");
    await dialog.getByRole("switch", { name: "The time is an estimate" }).click();
    await dialog.getByRole("button", { name: "Log it" }).click();
    await expect(toast(page, "Activity logged")).toBeVisible();

    await expect(activity.getByText("Practised scales and the first Bach minuet")).toBeVisible();
    await expect(activity.getByText(/40 min/)).toBeVisible();
    const row = await db.one<{ humanMinutes: number; humanMinutesEstimate: boolean }>(
      `SELECT a."humanMinutes", a."humanMinutesEstimate" FROM "LifeActivity" a
         JOIN "LifeActivityThread" at ON at."activityId" = a.id WHERE at."threadId" = $1`,
      [thread.id],
    );
    expect(row).toEqual({ humanMinutes: 40, humanMinutesEstimate: true });
  });

  test("5. record an outcome with evidence, then verify it", async ({ page, db, user }) => {
    const thread = await seedThread(db, user.id, { title: "Sourdough at home", type: "practice" });
    await page.goto("/outcomes");
    await page.getByRole("button", { name: "Record an outcome" }).click();
    const dialog = page.getByRole("dialog", { name: "Record an outcome" });
    await dialog.getByLabel("What happened?").fill("Baked a loaf for the street party");
    await expect(dialog.getByRole("radio", { name: "It happened" })).toBeChecked();
    await dialog.getByLabel("Date", { exact: true }).fill(today(user));
    await dialog.getByLabel("Category").selectOption({ label: "Creative work" });
    await dialog.getByLabel("Why it matters (optional)").fill("The first time I baked for more than my own kitchen.");
    await dialog.getByRole("checkbox", { name: "Sourdough at home" }).click();
    await dialog.getByRole("button", { name: "Add evidence" }).click();
    await dialog.getByLabel("Evidence 1 title").fill("Photo of the loaf");
    await dialog.getByLabel("Evidence 1 link").fill("https://example.com/photos/street-party-loaf");
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(toast(page, "Outcome saved")).toBeVisible();
    await expect(dialog).toBeHidden();

    const card = page.getByRole("article", { name: /^Baked a loaf for the street party,/ });
    await expect(card.getByText("Confirmed", { exact: true })).toBeVisible();
    await expect(card.getByRole("list", { name: "Evidence" }).getByRole("link", { name: /Photo of the loaf/ })).toHaveAttribute(
      "href",
      "https://example.com/photos/street-party-loaf",
    );

    await card.getByRole("button", { name: "Baked a loaf for the street party" }).click();
    const sheet = page.getByRole("dialog", { name: "Baked a loaf for the street party" });
    await sheet.getByRole("button", { name: "Mark as verified" }).click();
    await expect(toast(page, "Verified")).toBeVisible();

    const row = await db.one<{ id: string; status: string; category: string }>(
      `SELECT id, status, category FROM "LifeOutcome" WHERE "userId" = $1`,
      [user.id],
    );
    expect(row.status).toBe("verified");
    expect(row.category).toBe("creative_work");
    expect(await db.count("LifeEvidence", { outcomeId: row.id })).toBe(1);
    expect(await db.count("LifeOutcomeThread", { outcomeId: row.id, threadId: thread.id })).toBe(1);
  });

  test("6. confirm, then edit, an outcome an agent reported", async ({ page, db, createToken, apiRequest }) => {
    const { token } = await createToken({ label: "Hermes", scopes: ["life:write"] });
    const response = await apiRequest(token, "POST", "/api/life/outcomes", {
      data: {
        title: "Published the allotment newsletter",
        occurredAt: new Date().toISOString(),
        category: "creative_work",
        sourceLabel: "Hermes",
        description: "Sent to 48 plot holders.",
      },
    });
    expect(response.status()).toBe(201);
    const body = await response.json();
    expect(body.outcome.status).toBe("reported");

    await page.goto("/outcomes");
    const card = page.getByRole("article", { name: /^Published the allotment newsletter,/ });
    await expect(card.getByText("Reported, awaiting you")).toBeVisible();
    await card.getByRole("button", { name: "Published the allotment newsletter" }).click();

    let sheet = page.getByRole("dialog", { name: "Published the allotment newsletter" });
    const decision = sheet.getByRole("region", { name: "Your decision" });
    await expect(decision.getByText(/Hermes reported this/)).toBeVisible();
    await decision.getByRole("button", { name: "Yes, this happened" }).click();
    await expect(toast(page, "Confirmed")).toBeVisible();
    await expect(decision).toBeHidden();

    await sheet.getByRole("button", { name: "Edit", exact: true }).click();
    sheet = page.getByRole("dialog", { name: "Edit outcome" });
    await sheet.getByLabel("What happened?").fill("Published the spring allotment newsletter");
    await sheet.getByLabel("Reflection (optional)").fill("Writing it was easier once I stopped trying to sound official.");
    await sheet.getByRole("button", { name: "Save changes" }).click();
    await expect(toast(page, "Outcome updated")).toBeVisible();
    await expect(page.getByRole("dialog", { name: "Published the spring allotment newsletter" })).toBeVisible();

    const row = await db.one<{ title: string; status: string; sourceType: string; reflection: string; confirmedAt: Date | null }>(
      `SELECT title, status, "sourceType", reflection, "confirmedAt" FROM "LifeOutcome" WHERE id = $1`,
      [body.outcome.id],
    );
    expect(row).toMatchObject({
      title: "Published the spring allotment newsletter",
      status: "confirmed",
      sourceType: "agent",
      reflection: "Writing it was easier once I stopped trying to sound official.",
    });
    expect(row.confirmedAt).not.toBeNull();
  });

  test("7. add a life event from years ago", async ({ page, db, user }) => {
    await page.goto("/timeline");
    await expect(page.getByText("Your timeline is waiting for its first moment")).toBeVisible();
    await page.getByRole("button", { name: "Add a life event" }).first().click();
    const dialog = page.getByRole("dialog", { name: "Add a life event" });
    await dialog.getByLabel("What happened, or what do you hope for?").fill("Moved to Lisbon");
    await expect(dialog.getByRole("radio", { name: "It happened" })).toBeChecked();
    await dialog.getByLabel("Type", { exact: true }).selectOption({ label: "Moving" });
    await dialog.getByLabel("How precise is the date?").selectOption({ label: "Month" });
    await dialog.getByLabel("Start date").fill("2021-06-15");
    await dialog.getByLabel("Where (optional)").fill("Lisbon");
    await dialog.getByLabel("With whom (optional)").fill("Sam Example, Biscuit the dog");
    await dialog.getByLabel("Reflection (optional)").fill("A small flat and a very big view.");
    await dialog.getByRole("button", { name: "Add event" }).click();
    await expect(toast(page, "Added to your timeline")).toBeVisible();

    const year = page.getByRole("region", { name: "2021", exact: true });
    await expect(year.getByRole("heading", { level: 2, name: "2021" })).toBeVisible();
    await expect(year.getByRole("region", { name: "June 2021" }).getByRole("button", { name: "Moved to Lisbon" })).toBeVisible();

    const row = await db.one<{ eventType: string; datePrecision: string; timeframe: string; people: string[]; location: string }>(
      `SELECT "eventType", "datePrecision", timeframe, people, location FROM "LifeEvent" WHERE "userId" = $1`,
      [user.id],
    );
    expect(row).toEqual({
      eventType: "move",
      datePrecision: "month",
      timeframe: "historical",
      people: ["Sam Example", "Biscuit the dog"],
      location: "Lisbon",
    });
  });

  test("8. write a reflection to keep for the yearly review", { tag: "@smoke" }, async ({ page, db, user }) => {
    const thread = await seedThread(db, user.id, { title: "Run a half marathon", type: "goal" });
    await page.goto(`/threads/${thread.id}`);
    const reflections = page.getByRole("region", { name: "Reflections" });
    await reflections.getByRole("button", { name: "Write a reflection" }).click();
    const form = reflections.getByRole("form", { name: "Write a reflection" });
    await form.getByRole("combobox", { name: "Kind of reflection" }).click();
    await page.getByRole("option", { name: "Lesson learned" }).click();
    await form.getByLabel("Your words").fill("Slow runs are the ones that make the fast ones possible.");
    await form.getByRole("switch", { name: "Keep this in mind for my yearly review" }).click();
    await form.getByRole("button", { name: "Save reflection" }).click();
    await expect(toast(page, "Reflection saved")).toBeVisible();

    await expect(reflections.getByText("Slow runs are the ones that make the fast ones possible.")).toBeVisible();
    await expect(reflections.getByText("Lesson learned", { exact: true })).toBeVisible();
    const row = await db.one<{ kind: string; important: boolean; authorType: string }>(
      `SELECT kind, important, "authorType" FROM "LifeReflection" WHERE "threadId" = $1`,
      [thread.id],
    );
    expect(row).toEqual({ kind: "lesson", important: true, authorType: "user" });
  });

  test("9. read this week's summary and save a weekly review", { tag: "@smoke" }, async ({ page, db, user }) => {
    const thread = await seedThread(db, user.id, { title: "Restore the old bicycle", type: "project" });
    const now = new Date();
    await seedOutcome(db, user.id, { title: "Fitted new brake cables", status: "confirmed", occurredAt: now, threadIds: [thread.id] });
    await seedOutcome(db, user.id, {
      title: "Ordered replacement tyres",
      status: "reported",
      occurredAt: now,
      sourceType: "agent",
      sourceLabel: "Hermes",
      threadIds: [thread.id],
    });
    await seedActivity(db, user.id, { summary: "Stripped and cleaned the chain", occurredAt: now, humanMinutes: 90, threadIds: [thread.id] });

    await page.goto("/reviews");
    await expect(page.getByRole("navigation", { name: "Period length" }).getByRole("link", { name: "Weekly" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(page.getByText(/This week/).first()).toBeVisible();
    await expect(page.getByRole("region", { name: "What you accomplished" }).getByText("Fitted new brake cables")).toBeVisible();
    await expect(page.getByRole("region", { name: "Reported by agents, waiting for you" }).getByText("Ordered replacement tyres")).toBeVisible();
    const activities = page.getByRole("region", { name: "Activities" });
    await expect(activities.getByText("1 activity.")).toBeVisible();
    await expect(activities.getByText("Stripped and cleaned the chain")).toBeVisible();

    const write = page.getByRole("region", { name: "Write a review" });
    await write.getByLabel("Title (optional)").fill("Grease and good news");
    await write.getByLabel("Your review").fill("The bike rolls again. Next week: tyres, if Hermes got that right.");
    await write.getByRole("button", { name: "Save review" }).click();
    await expect(toast(page, "Review saved")).toBeVisible();
    await expect(page.getByRole("region", { name: "Saved for this week" }).getByText(/The bike rolls again/)).toBeVisible();
    expect(await db.count("LifeReview", { userId: user.id, period: "weekly" })).toBe(1);
  });

  test("10. filter the timeline by year", async ({ page, db, user }) => {
    await seedEvent(db, user.id, { title: "First solo trip to Iceland", eventType: "travel", startDate: on(2016, 8, 3) });
    await seedEvent(db, user.id, { title: "Started at the bakery co-op", eventType: "career", startDate: on(2019, 3, 1) });
    await seedEvent(db, user.id, { title: "Adopted Biscuit", eventType: "relationship", startDate: on(2023, 11, 12) });

    await page.goto("/timeline");
    for (const title of ["First solo trip to Iceland", "Started at the bakery co-op", "Adopted Biscuit"]) {
      await expect(page.getByRole("button", { name: title })).toBeVisible();
    }

    const filters = page.getByRole("region", { name: "Filter the timeline" });
    await filters.getByLabel("Year").selectOption("2019");
    await expect(page).toHaveURL(/[?&]year=2019/);
    await expect(page.getByRole("button", { name: "Started at the bakery co-op" })).toBeVisible();
    await expect(page.getByRole("button", { name: "First solo trip to Iceland" })).toBeHidden();
    await expect(page.getByRole("button", { name: "Adopted Biscuit" })).toBeHidden();
    await expect(page.getByRole("heading", { level: 2, name: "2019" })).toBeVisible();

    await filters.getByLabel("Event type").selectOption({ label: "Travel" });
    await expect(page).toHaveURL(/[?&]eventType=travel/);
    await expect(page.getByText("Nothing here for these filters")).toBeVisible();

    await filters.getByRole("button", { name: "Clear filters" }).click();
    await expect(page).not.toHaveURL(/year=/);
    await expect(page.getByRole("button", { name: "Adopted Biscuit" })).toBeVisible();
    await expect(page.getByRole("button", { name: "First solo trip to Iceland" })).toBeVisible();
  });

  test("11. a new token is shown exactly once and stored only as a hash", async ({ page, db, user, createToken, apiRequest }) => {
    const { token } = await createToken({ label: "Reading agent", scopes: ["life:read"] });
    const access = page.getByRole("region", { name: "Agent access" });
    await expect(access.getByRole("status")).toContainText("It will not be shown again.");

    const rows = await db.query<{ tokenHash: string; scopes: string[]; label: string }>(
      `SELECT "tokenHash", scopes, label FROM "ApiToken" WHERE "userId" = $1`,
      [user.id],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].label).toBe("Reading agent");
    expect(rows[0].scopes).toEqual(["life:read"]);
    expect(rows[0].tokenHash).not.toBe(token);
    expect(rows[0].tokenHash).toBe(crypto.createHash("sha256").update(token).digest("hex"));

    await access.getByRole("button", { name: "I've saved it" }).click();
    await expect(access.getByRole("textbox", { name: "New token for Reading agent" })).toBeHidden();
    await expect(access.getByText("Reading agent", { exact: true })).toBeVisible();
    await expect(access.getByRole("button", { name: "Revoke Reading agent" })).toBeVisible();
    expect(await page.content()).not.toContain(token);

    await page.reload();
    await expect(page.getByRole("region", { name: "Agent access" }).getByRole("button", { name: "Revoke Reading agent" })).toBeVisible();
    expect(await page.content()).not.toContain(token);

    // The token works for what it was given, and nothing more.
    expect((await apiRequest(token, "GET", "/api/life/context")).status()).toBe(200);
    const write = await apiRequest(token, "POST", "/api/life/outcomes", {
      data: { title: "Should not be stored", occurredAt: new Date().toISOString() },
    });
    expect(write.status()).toBe(403);
    expect(await db.count("LifeOutcome", { userId: user.id })).toBe(0);
  });

  test("12. an agent reports an outcome and it waits for you", { tag: "@smoke" }, async ({ page, db, user, createToken, apiRequest }) => {
    const thread = await seedThread(db, user.id, { title: "Write a children's book", type: "project" });
    const { token } = await createToken({ label: "Hermes", scopes: ["life:read", "life:write"] });

    const response = await apiRequest(token, "POST", "/api/life/outcomes", {
      headers: { "Idempotency-Key": `e2e-${crypto.randomUUID()}` },
      data: {
        title: "Finished the first draft of chapter three",
        occurredAt: daysAgo(1).toISOString(),
        category: "creative_work",
        sourceLabel: "Hermes",
        dedupeKey: "book:chapter-3:draft-1",
        threadIds: [thread.id],
        evidence: [{ kind: "url", title: "Draft in the shared folder", url: "https://example.com/drafts/chapter-3" }],
      },
    });
    expect(response.status()).toBe(201);
    const body = await response.json();
    expect(body).toMatchObject({ created: true, deduplicated: false, replayed: false });
    expect(body.outcome.status).toBe("reported");

    await page.goto("/");
    await expect(page.getByRole("link", { name: "Waiting for you: 1 item" })).toBeVisible();
    await page.getByRole("link", { name: "Waiting for you: 1 item" }).click();
    await expect(page).toHaveURL(/\/pending$/);
    await expect(page.getByRole("heading", { level: 1, name: "Waiting for you" })).toBeVisible();

    const reported = page.getByRole("region", { name: "Reported outcomes" });
    await expect(reported.getByRole("heading", { level: 3, name: "Finished the first draft of chapter three" })).toBeVisible();
    await expect(reported.getByText(/1 piece of evidence/)).toBeVisible();
    await expect(reported.getByText(/Hermes/).first()).toBeVisible();

    const decide = reported.getByRole("group", { name: "Decide on Finished the first draft of chapter three" });
    await decide.getByRole("button", { name: "Confirm" }).click();
    await expect(toast(page, "Confirmed")).toBeVisible();
    await expect(page.getByText("Nothing is waiting for you.")).toBeVisible();
    const row = await db.one<{ status: string }>(`SELECT status FROM "LifeOutcome" WHERE id = $1`, [body.outcome.id]);
    expect(row.status).toBe("confirmed");
  });

  test("13. retries and repeat reports do not create duplicates", async ({ page, db, user, createToken, apiRequest }) => {
    const { token } = await createToken({ label: "Hermes", scopes: ["life:write"] });
    const report = {
      title: "Ran 10 km without stopping",
      occurredAt: daysAgo(2).toISOString(),
      category: "personal_milestone",
      sourceLabel: "Hermes",
      dedupeKey: "running:10k:first",
    };
    const key = `e2e-${crypto.randomUUID()}`;

    const first = await apiRequest(token, "POST", "/api/life/outcomes", { headers: { "Idempotency-Key": key }, data: report });
    expect(first.status()).toBe(201);
    const created = await first.json();

    // A network retry: same key, same body. The original result is replayed.
    const retry = await apiRequest(token, "POST", "/api/life/outcomes", { headers: { "Idempotency-Key": key }, data: report });
    expect(retry.status()).toBe(200);
    const replayed = await retry.json();
    expect(replayed).toMatchObject({ created: false, replayed: true });
    expect(replayed.outcome.id).toBe(created.outcome.id);

    let row = await db.one<{ corroborations: number }>(`SELECT corroborations FROM "LifeOutcome" WHERE id = $1`, [created.outcome.id]);
    expect(row.corroborations).toBe(0);

    // A second agent run reporting the same thing: new key, same dedupeKey. It corroborates.
    const again = await apiRequest(token, "POST", "/api/life/outcomes", {
      headers: { "Idempotency-Key": `e2e-${crypto.randomUUID()}` },
      data: report,
    });
    expect(again.status()).toBe(200);
    const corroborated = await again.json();
    expect(corroborated).toMatchObject({ created: false, deduplicated: true, replayed: false });
    expect(corroborated.outcome.id).toBe(created.outcome.id);

    expect(await db.count("LifeOutcome", { userId: user.id })).toBe(1);
    row = await db.one(`SELECT corroborations FROM "LifeOutcome" WHERE id = $1`, [created.outcome.id]);
    expect(row.corroborations).toBe(1);

    await page.goto("/pending");
    const reported = page.getByRole("region", { name: "Reported outcomes" });
    await expect(reported.getByRole("heading", { level: 3 })).toHaveCount(1);
    await expect(reported.getByRole("heading", { level: 3, name: "Ran 10 km without stopping" })).toBeVisible();
    await expect(reported.getByText(/Reported 2 times/)).toBeVisible();
  });

  test("14. export life data, then delete it all", async ({ page, db, user }) => {
    const domain = await seedDomain(db, user.id, { name: "Health" });
    const thread = await seedThread(db, user.id, { title: "Swim in the sea all year", domainIds: [domain.id] });
    await seedOutcome(db, user.id, { title: "First January swim", occurredAt: daysAgo(20), threadIds: [thread.id] });
    await seedCurriculum(db, user.id, { name: "Open-water safety" });

    await page.goto("/settings");
    const data = page.getByRole("region", { name: "Your life data" });
    const downloadPromise = page.waitForEvent("download");
    await data.getByRole("button", { name: "Export life data" }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^throughline-life-export-\d{4}-\d{2}-\d{2}\.json$/);
    const exported = JSON.parse(await readFile(await download.path(), "utf8"));
    expect(exported.format).toBe("throughline-life-export");
    expect(JSON.stringify(exported.threads)).toContain("Swim in the sea all year");
    expect(JSON.stringify(exported.outcomes)).toContain("First January swim");
    await expect(toast(page, "Your life data is downloading")).toBeVisible();

    await data.getByRole("button", { name: "Delete all life data" }).click();
    const dialog = page.getByRole("dialog", { name: "Delete all life data?" });
    const confirm = dialog.getByRole("button", { name: "Delete everything" });
    await expect(confirm).toBeDisabled();
    await dialog.getByLabel("Type delete my life data to confirm").fill("delete my life");
    await expect(confirm).toBeDisabled();
    await dialog.getByLabel("Type delete my life data to confirm").fill("delete my life data");
    await expect(confirm).toBeEnabled();
    await confirm.click();
    await expect(toast(page, "Your life data has been deleted")).toBeVisible();

    for (const table of ["LifeThread", "LifeOutcome", "LifeDomain", "LifeEvent", "LifeActivity", "LifeReflection", "LifeReview"]) {
      expect(await db.count(table, { userId: user.id }), table).toBe(0);
    }
    expect(await db.count("User", { id: user.id })).toBe(1);
    expect(await db.count("Curriculum", { userId: user.id })).toBe(1);

    await page.goto("/");
    await expect(page.getByText(/Welcome\. Let.s start small\./)).toBeVisible();
    await page.goto("/threads");
    await expect(page.getByText("No threads yet")).toBeVisible();
  });

  test("15. learning still works: create a curriculum and log time", async ({ page, db, user }) => {
    await page.goto("/learning");
    await expect(page.getByRole("heading", { level: 1, name: "Learning" })).toBeVisible();
    await page.getByRole("button", { name: "New Curriculum" }).first().click();
    const dialog = page.getByRole("dialog", { name: "New Curriculum" });
    await dialog.getByLabel("Name", { exact: true }).fill("Conversational Portuguese");
    await dialog.getByRole("button", { name: "Create Curriculum" }).click();
    await expect(toast(page, "Curriculum created")).toBeVisible();
    await page.waitForURL(/\/curriculum\/\d+$/);
    await expect(page.getByRole("heading", { level: 1, name: "Conversational Portuguese" })).toBeVisible();

    const curriculumId = Number(new URL(page.url()).pathname.split("/").pop());
    const row = await db.one<{ userId: string }>(`SELECT "userId" FROM "Curriculum" WHERE id = $1`, [curriculumId]);
    expect(row.userId).toBe(user.id);

    // Phases come from templates or the curriculum editor; seed one to log time against.
    const phase = await seedPhase(db, curriculumId, { name: "Everyday phrases" });
    await page.goto(`/curriculum/${curriculumId}/phase/${phase.id}`);
    await page.getByRole("button", { name: "Log Time" }).click();
    await page.getByRole("button", { name: "45m", exact: true }).click();
    await page.getByRole("textbox", { name: "Description", exact: true }).fill("Café role-play with flashcards");
    await page.getByRole("button", { name: "Log Time" }).click();
    await expect(toast(page, "Time logged")).toBeVisible();
    await expect(page.getByText("— Café role-play with flashcards")).toBeVisible();

    const logs = await db.query<{ minutes: number; phaseId: number }>(`SELECT minutes, "phaseId" FROM "TimeLog" WHERE "curriculumId" = $1`, [curriculumId]);
    expect(logs).toEqual([{ minutes: 45, phaseId: phase.id }]);
  });
});
