import { expect, test } from "@playwright/test";
import { signUp } from "./helpers";

const WORK = "The Last of Us: American Dreams";

// Your diary: every log, newest first. An entry's date, review and privacy can be fixed, and an
// entry can be deleted while the work stays in your log.
test("edit and delete a diary entry", async ({ page }) => {
  const { username } = await signUp(page);

  await test.step("log a work with a review", async () => {
    await page.goto("/log/the-last-of-us-american-dreams");
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Completed" }).click();
    await dialog.getByLabel("Review").fill("First read");
    await dialog.getByRole("button", { name: "Save log" }).click();
    await expect(dialog.getByRole("status").filter({ hasText: "Added to your diary" })).toBeVisible();
  });

  const entries = page.getByRole("list").filter({ hasText: WORK });

  await test.step("the profile links to the whole diary", async () => {
    await page.goto(`/u/${username}`);
    await page.getByRole("link", { name: "See all and edit" }).click();
    await expect(page.getByRole("heading", { name: "Your diary" })).toBeVisible();
    await expect(entries).toContainText("First read");
  });

  await test.step("edit the review and make it private", async () => {
    await page.getByRole("button", { name: `Edit diary entry for ${WORK}` }).click();
    const form = page.getByRole("form", { name: `Edit diary entry for ${WORK}` });
    await form.getByLabel("Review").fill("Second thoughts");
    await form.getByRole("switch", { name: "Share to my followers' feed" }).uncheck();
    await form.getByRole("button", { name: "Save" }).click();
    await expect(form).toBeHidden();
    await expect(entries).toContainText("Second thoughts");
    await expect(entries).toContainText("Private");
    await expect(entries).not.toContainText("First read");
  });

  await test.step("delete it; the work stays logged", async () => {
    await page.getByRole("button", { name: `Edit diary entry for ${WORK}` }).click();
    page.once("dialog", (d) => void d.accept());
    await page.getByRole("button", { name: "Delete entry" }).click();
    await expect(page.getByText("Nothing logged yet.")).toBeVisible();

    await page.goto(`/u/${username}`);
    await expect(page.getByRole("region", { name: "Everything logged" })).toContainText(WORK);
  });
});
