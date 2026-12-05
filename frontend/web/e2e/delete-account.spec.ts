import { expect, test } from "@playwright/test";
import { signUp } from "./helpers";

test("delete your account from Settings, and it can't sign in again", async ({ page }) => {
  const account = await signUp(page);

  await page.goto("/settings");
  const section = page.getByRole("region", { name: "Delete account" });
  await section.getByRole("button", { name: "Delete account…" }).click();

  await test.step("a wrong password is refused", async () => {
    await section.getByLabel("Your password").fill("not-the-password");
    await section.getByRole("button", { name: "Delete my account" }).click();
    await expect(section.getByRole("alert")).toHaveText("That password isn't right.");
  });

  await test.step("the right password deletes it and signs out", async () => {
    await section.getByLabel("Your password").fill(account.password);
    await section.getByRole("button", { name: "Delete my account" }).click();
    await expect(page).toHaveURL("/");
    await expect(page.getByRole("banner").getByRole("link", { name: "Sign in" })).toBeVisible();
  });

  await test.step("signing in again fails", async () => {
    await page.goto("/sign-in");
    await page.getByLabel("Email or username").fill(account.username);
    await page.getByLabel("Password").fill(account.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "don't match" })).toHaveText("That email or username and password don't match.");
  });
});
