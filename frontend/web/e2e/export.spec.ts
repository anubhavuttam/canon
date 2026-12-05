import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { signUp } from "./helpers";

// Settings → "Download your data" gives a JSON file with the account and its log.
test("download your data from Settings", async ({ page }) => {
  const { username, email } = await signUp(page);

  await page.goto("/log/the-last-of-us-american-dreams");
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Completed" }).click();
  await dialog.getByLabel("Review").fill("Worth it");
  await dialog.getByRole("button", { name: "Save log" }).click();
  await expect(dialog.getByRole("status").filter({ hasText: "Added to your diary" })).toBeVisible();

  await page.goto("/settings");
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Download your data" }).click()]);
  const name = download.suggestedFilename();
  expect(name.startsWith(`canon-${username}-`) && name.endsWith(".json")).toBe(true);
  expect(name.slice(`canon-${username}-`.length, -".json".length)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  const data = JSON.parse(await readFile(await download.path(), "utf8"));
  expect(data.account).toMatchObject({ username, email });
  expect(data.diary).toEqual([expect.objectContaining({ review: "Worth it", work: expect.objectContaining({ slug: "the-last-of-us-american-dreams" }) })]);
});
