import { expect, test } from "@playwright/test";
import { signUp } from "./helpers";

// The header: the account menu opens on hover, search widens and searches, and the two buttons lead to their pages.
test("the account menu opens on hover, and search, Log something and Start a list work", async ({ page }) => {
  await signUp(page);
  const banner = page.getByRole("banner");

  const account = banner.getByRole("button", { name: /account menu/ });
  await account.hover();
  await expect(account).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("menuitem", { name: "Settings" })).toBeVisible();
  await page.mouse.move(5, 500);
  await expect(account).toHaveAttribute("aria-expanded", "false");

  await banner.getByRole("button", { name: "Search", exact: true }).click();
  await banner.getByRole("searchbox", { name: "Search" }).fill("dune");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/search\?q=dune/);

  await banner.getByRole("link", { name: /Log/ }).click();
  await expect(page).toHaveURL(/\/log$/);
  await banner.getByRole("link", { name: "Start a list" }).click();
  await expect(page).toHaveURL(/\/lists\/new$/);
});
