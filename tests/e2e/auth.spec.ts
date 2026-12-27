import { expect, test } from "@playwright/test";

const PROTECTED_ROUTES = [
  "/",
  "/areas",
  "/importar",
  "/estatisticas",
  "/agenda",
  "/regras",
  "/admin/usuarios",
];

test("redireciona todas as rotas do workspace para /login sem expor Supabase", async ({
  page,
}) => {
  for (const route of PROTECTED_ROUTES) {
    await page.goto(route);
    await expect(page).toHaveURL(/\/login/);
  }

  await expect(
    page.getByRole("heading", { name: "Gerador de Revisão" }),
  ).toBeVisible();

  const html = await page.content();
  expect(html).not.toMatch(/supabase\.co/i);
  expect(html).not.toMatch(/NEXT_PUBLIC_SUPABASE/i);
});

test("endpoints protegidos retornam 401 sem autenticação", async ({
  request,
}) => {
  const resCatalogo = await request.get("/api/catalogo/export?format=csv");
  expect(resCatalogo.status()).toBe(401);

  const resIcs = await request.get("/api/agenda/ics");
  expect(resIcs.status()).toBe(401);

  const resColetor = await request.post("/api/coletor/respostas", {
    data: { items: [] },
  });
  expect(resColetor.status()).toBe(401);
});
