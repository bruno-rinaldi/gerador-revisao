import { expect, test } from "@playwright/test";

test("redireciona usuário não autenticado para /login sem expor Supabase", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole("heading", { name: "Gerador de Revisão" })).toBeVisible();

  const html = await page.content();
  expect(html).not.toMatch(/supabase\.co/i);
});
