import { expect, test } from "@playwright/test";
import { signUp } from "./helpers";

const GAME = "The Last of Us";
const COMIC = "The Last of Us: American Dreams";

// Make a list from the profile, reorder it, edit it, then delete it.
test("make, edit and delete a list", async ({ page }) => {
  const { username } = await signUp(page);

  await test.step("make a list", async () => {
    await page.goto(`/u/${username}`);
    await page.getByRole("link", { name: "New list" }).click();
    await page.getByLabel("Title").fill("Where to start");
    await page.getByRole("searchbox", { name: "Find a work to add" }).fill("last of us");
    await page.getByRole("button", { name: `Add ${GAME}`, exact: true }).click();
    await page.getByRole("button", { name: `Add ${COMIC}`, exact: true }).click();
    await expect(page.getByRole("button", { name: `${COMIC} is on the list` })).toBeDisabled();
    // The comic is set first chronologically.
    await page.getByRole("button", { name: `Move ${COMIC} up` }).click();
    await page.getByRole("button", { name: "Create list" }).click();

    await expect(page.getByRole("heading", { name: "Where to start" })).toBeVisible();
    const items = page.getByRole("main").getByRole("listitem");
    await expect(items).toHaveCount(2);
    await expect(items.first()).toContainText(COMIC);
    await expect(items.last()).toContainText(GAME);
  });

  await test.step("edit it", async () => {
    await page.getByRole("link", { name: "Edit list" }).click();
    await page.getByLabel("Title").fill("Where to start, in story order");
    await page.getByRole("button", { name: `Remove ${GAME}`, exact: true }).click();
    await page.getByRole("button", { name: "Save list" }).click();
    await expect(page.getByRole("heading", { name: "Where to start, in story order" })).toBeVisible();
    await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(1);
  });

  await test.step("it shows on the profile; delete it", async () => {
    await page.goto(`/u/${username}`);
    const lists = page.getByRole("region", { name: "Lists" });
    await expect(lists).toContainText("Where to start, in story order");
    await lists.getByRole("link", { name: /Where to start/ }).click();
    page.once("dialog", (d) => void d.accept());
    await page.getByRole("button", { name: "Delete list" }).click();
    await expect(page.getByRole("region", { name: "Lists" })).toContainText("No lists yet.");
  });
});
