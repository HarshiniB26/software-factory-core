import { expect, test, type Page } from "@playwright/test";

const old = { id: "old-run", title: "Improve the checkout experience", body: "Improve the checkout experience", target: "acme/storefront", requester: "operator", status: "failed", created_at: "2026-11-24T20:00:00Z" };
const current = { ...old, id: "new-run", status: "running", created_at: "2026-11-24T21:00:00Z" };
const runtime = { execution_mode: "live", ready: true, provider: "personal", model: "coding-model", providers: [], approval: "high_risk", usage_available: false };

async function fixtures(page: Page, withActive = true) {
  let runs = withActive ? [current, old] : [old];
  let submissions = 0;
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname.replace("/api", "");
    if (path === "/requests" && route.request().method() === "POST") { submissions++; await route.fulfill({ json: current }); return; }
    if (path.startsWith("/requests/") && path.endsWith("/view")) {
      const row = path.includes("old-run") ? old : current;
      await route.fulfill({ json: { request: row, execution_mode: "live", project_type: row.id === "old-run" ? "auto" : "brownfield", stage: row.id === "old-run" ? "done" : "implement", model: row.id === "old-run" ? null : "coding-model", thread_id: row.id === "old-run" ? null : "session-123", active_seconds: row.id === "old-run" ? 0 : 38, failure: row.id === "old-run" ? "Configure FACTORY_T3_PROVIDER and FACTORY_T3_MODEL or Runtime settings" : null, pending_operation: null, plan_details: null, events: [{ id: "event1", type: "request.created", payload: {}, created_at: row.created_at }], questions: [], steps: [], messages: [], diff: "", diff_kind: "unavailable", gates: [], prs: [], crew: [], logs: [], files: [], assumptions: [], risk: "low", risk_score: 0 } });
      return;
    }
    const payload: Record<string, unknown> = {
      "/auth/me": { id: "operator", roles: ["admin", "requester"] },
      "/requests": runs,
      "/repos": { repos: [], connected: null, mode: "dev", oauth: false, github: null, install_url: null },
      "/runtime": runtime,
    };
    await route.fulfill({ json: payload[path] ?? {} });
  });
  return { introduceActive: () => { runs = [current, old]; }, submissionCount: () => submissions };
}

test("old setup failure links to the active attempt and preserves historical model context", async ({ page }) => {
  const state = await fixtures(page);
  await page.goto("/runs/old-run");
  await expect(page.getByRole("heading", { name: "Stopped before coding" })).toBeVisible();
  await expect(page.getByText("Not used in this attempt")).toBeVisible();
  await expect(page.getByText("A newer attempt for this request is running.", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Retry request" })).toHaveCount(0);
  await expect(page.getByText("Done", { exact: true })).toHaveCount(0);
  await page.screenshot({ path: "/tmp/factory-redesign-detail.png", fullPage: true });
  await page.getByRole("link", { name: "View active attempt" }).click();
  await expect(page).toHaveURL(/\/runs\/new-run$/);
  await expect(page.getByRole("heading", { name: "Implementing", exact: true })).toBeVisible();
  expect(state.submissionCount()).toBe(0);
});

test("retry rechecks for an existing attempt instead of starting duplicate work", async ({ page }) => {
  const state = await fixtures(page, false);
  await page.goto("/runs/old-run");
  const retry = page.getByRole("button", { name: "Retry request" });
  await expect(retry).toBeVisible();
  state.introduceActive();
  await retry.click();
  await expect(page).toHaveURL(/\/runs\/new-run$/);
  expect(state.submissionCount()).toBe(0);
});

test("run list prioritizes recent work, searches repositories and has no unavailable billing charts", async ({ page }) => {
  await fixtures(page);
  await page.goto("/runs");
  await expect(page.getByRole("heading", { name: "Runs", exact: true })).toBeVisible();
  await expect(page.getByText("LATEST", { exact: true })).toBeVisible();
  await expect(page.getByText("Cost per day", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Stopped", exact: true }).click();
  await expect(page.getByRole("region", { name: "Run history" }).locator('a[href="/runs/old-run"]')).toBeVisible();
  await expect(page.getByRole("region", { name: "Run history" }).locator('a[href="/runs/new-run"]')).toHaveCount(0);
  await page.getByRole("button", { name: "All runs", exact: true }).click();
  await page.getByRole("textbox", { name: "Search runs" }).fill("storefront");
  await expect(page.getByRole("region", { name: "Run history" }).locator('a[href="/runs/new-run"]')).toBeVisible();
  await page.screenshot({ path: "/tmp/factory-redesign-runs.png", fullPage: true });
});

test("mobile and dark detail stay readable without horizontal overflow", async ({ page }) => {
  await fixtures(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/runs/old-run");
  await expect(page.getByRole("heading", { name: "Stopped before coding" })).toBeVisible();
  await page.evaluate(() => document.documentElement.classList.add("dark"));
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
  await page.screenshot({ path: "/tmp/factory-redesign-mobile.png", fullPage: true });
  await page.getByRole("tab", { name: "Overview" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Activity (1)" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("heading", { name: "Recorded activity" })).toBeVisible();
});
