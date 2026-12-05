import { expect, type Page } from "@playwright/test";

/** Signs up a new account through the form and waits for the signed-in home page. */
export async function signUp(page: Page): Promise<{ username: string; email: string; password: string }> {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const account = { username: `e2e_${id}`, email: `e2e-${id}@example.test`, password: "e2e-password-123" };
  await page.goto("/sign-up");
  await page.getByLabel("Name", { exact: true }).fill("E2E Reader");
  await page.getByLabel("Username").fill(account.username);
  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Password").fill(account.password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("region", { name: "Up next" })).toBeVisible();
  return account;
}
