import { expect, test } from "@playwright/test";

// Criterion 16 (credits part): before TMDB data goes live, the credits page shows TMDB's logo and the
// notice section 3 of TMDB's API terms requires, word for word (spec section 6, appendix B).
// Marked test.fail() until it's added in week 4: remove the mark then.
test("the credits page shows TMDB's logo and notice", async ({ page }) => {
  test.fail(true, "TMDB credit not added yet (week 4)");
  await page.goto("/credits");
  const main = page.getByRole("main");
  await expect(main.getByRole("img", { name: /TMDB/ })).toBeVisible();
  await expect(main).toContainText("This product uses the TMDB API but is not endorsed or certified by TMDB.");
});
