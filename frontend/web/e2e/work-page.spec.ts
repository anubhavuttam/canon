import { expect, test } from "@playwright/test";
import { signUp } from "./helpers";

// Criterion 6: every work, standalone works included, has a page at /work/:slug with its details,
// rating, your log, reviews, lists, and a "Part of" link when it belongs to a franchise.
// Runs on the seeded sample catalogue, which has three standalone works.

test("a standalone work has a page with its details, rating, reviews and lists", async ({ page }) => {
  await page.goto("/work/spirited-away");
  const main = page.getByRole("main");
  await expect(page.getByRole("heading", { level: 1, name: "Spirited Away" })).toBeVisible();
  await expect(main).toContainText("Film · 2001");
  await expect(main).toContainText("Chihiro");
  await expect(main).toContainText("千と千尋の神隠し");

  const log = page.getByRole("complementary", { name: "Your log" });
  await expect(log).toContainText("★ 5.0 · 1 rating");
  await expect(log).toContainText("Sign in to log this and rate it.");

  await expect(page.getByRole("region", { name: "Reviews" })).toContainText("the quiet train ride");
  await expect(page.getByRole("region", { name: "On lists" }).getByRole("link", { name: "No franchise needed" })).toBeVisible();
  // Standalone: no franchise to link to.
  await expect(main.getByText("Part of", { exact: true })).toHaveCount(0);
});

test("a work in a franchise links to it with Part of", async ({ page }) => {
  await page.goto("/work/the-last-of-us-2013");
  await expect(page.getByRole("heading", { level: 1, name: "The Last of Us" })).toBeVisible();
  // The remake points back at this game.
  await expect(page.getByRole("main")).toContainText("Remade as");
  await page.getByRole("link", { name: /Part of\s*The Last of Us/ }).click();
  await expect(page).toHaveURL(/\/franchise\/the-last-of-us$/);
});

test("search and the franchise page lead to the work page", async ({ page }) => {
  await page.goto("/search?q=hades");
  await page.getByRole("main").getByRole("link", { name: /Hades/ }).first().click();
  await expect(page).toHaveURL(/\/work\/hades$/);
  await expect(page.getByRole("heading", { level: 1, name: "Hades" })).toBeVisible();

  await page.goto("/franchise/the-last-of-us#reviews");
  // "How each version rates" names each rated work; the name links to its page.
  await page.locator("#reviews").getByRole("link", { name: "Season 1", exact: true }).first().click();
  await expect(page).toHaveURL(/\/work\/the-last-of-us-season-1$/);
});

test("your log shows on the work page after you log it", async ({ page }) => {
  await signUp(page);
  await page.goto("/work/project-hail-mary");
  const log = page.getByRole("complementary", { name: "Your log" });
  await expect(log).toContainText("You haven't logged this yet.");

  await log.getByRole("link", { name: "Log Project Hail Mary" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Completed" }).click();
  await dialog.getByRole("button", { name: "Save log" }).click();
  await expect(dialog.getByRole("status").filter({ hasText: "Logged" })).toContainText("· Completed");
  await dialog.getByRole("link", { name: "Close" }).click();
  await expect(dialog).toBeHidden();

  await expect(log).toContainText("Completed");
  await expect(log.getByRole("link", { name: "Edit your log" })).toBeVisible();
});
