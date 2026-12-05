import { expect, test } from "@playwright/test";
import { signUp } from "./helpers";

const WORK = "The Last of Us: American Dreams";

// "Plan to read" puts a work on your watchlist, which the profile links to.
test("a planned work shows on the watchlist", async ({ page }) => {
  const { username } = await signUp(page);

  await page.goto("/log/the-last-of-us-american-dreams");
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Plan to read" }).click();
  await dialog.getByRole("button", { name: "Save log" }).click();
  await expect(dialog.getByRole("status").filter({ hasText: "Added to your diary" })).toBeVisible();

  await page.goto(`/u/${username}`);
  await page.getByRole("link", { name: "Your watchlist" }).click();
  await expect(page.getByRole("heading", { name: "Your watchlist" })).toBeVisible();
  await expect(page.getByRole("link", { name: new RegExp(WORK) })).toBeVisible();

  await page.getByRole("link", { name: "Films", exact: true }).click();
  await expect(page.getByText("No films here.")).toBeVisible();
  await page.getByRole("link", { name: "See everything" }).click();
  await expect(page.getByRole("link", { name: new RegExp(WORK) })).toBeVisible();
});
