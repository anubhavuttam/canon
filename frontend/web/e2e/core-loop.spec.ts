import { expect, test } from "@playwright/test";

// The phase 1 core loop: sign up → open a franchise → follow it → log a work → Up next moves on.
// Runs on the seeded sample catalogue. Star Wars starts with two films in both of its orders, so
// the first two steps are logged in one tap each.
test("sign up, follow a franchise, log a work, and Up next moves on", async ({ page }) => {
  const id = Date.now().toString(36);

  await test.step("sign up", async () => {
    await page.goto("/sign-up");
    await page.getByLabel("Name", { exact: true }).fill("E2E Reader");
    await page.getByLabel("Username").fill(`e2e_${id}`);
    await page.getByLabel("Email").fill(`e2e-${id}@example.test`);
    await page.getByLabel("Password").fill("e2e-password-123");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByRole("region", { name: "Up next" })).toContainText("Follow a franchise to see what's next.");
  });

  const progress = page.getByRole("complementary", { name: "Your progress" });
  const nextLink = progress.getByRole("link", { name: /^Log / });
  let total = 0;
  let first = "";
  let second = "";

  await test.step("follow a franchise", async () => {
    await page.goto("/franchise/star-wars");
    await page.getByRole("button", { name: "Follow franchise" }).click();
    await expect(page.getByRole("button", { name: "Following franchise" })).toHaveAttribute("aria-pressed", "true");

    const bar = progress.getByRole("img", { name: /^0 of \d+ done$/ });
    await expect(bar).toBeVisible();
    total = Number((await bar.getAttribute("aria-label"))?.match(/of (\d+)/)?.[1]);
    expect(total).toBeGreaterThan(2);
  });

  await test.step("log the first work", async () => {
    first = (await nextLink.innerText()).replace(/^Log /, "");
    await nextLink.click();

    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Completed" }).click();
    await dialog.getByRole("button", { name: "Save log" }).click();
    await expect(dialog.getByRole("status")).toContainText(`· Completed`);
    await dialog.getByRole("link", { name: "Close" }).click();
    await expect(dialog).toBeHidden();

    await expect(progress.getByRole("img", { name: `1 of ${total} done` })).toBeVisible();
    await expect(nextLink).not.toHaveText(`Log ${first}`);
    second = (await nextLink.innerText()).replace(/^Log /, "");
  });

  await test.step("Up next on the home page moves on", async () => {
    await page.goto("/");
    const upNext = page.getByRole("region", { name: "Up next" });
    const done = upNext.getByRole("button", { name: new RegExp(`^Mark .*${escapeRegExp(second)} done$`) });
    await expect(done).toBeVisible();
    await done.click();
    await expect(done).toBeHidden();

    await page.goto("/franchise/star-wars");
    await expect(progress.getByRole("img", { name: `2 of ${total} done` })).toBeVisible();
    await expect(nextLink).not.toHaveText(`Log ${second}`);
  });
});

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
