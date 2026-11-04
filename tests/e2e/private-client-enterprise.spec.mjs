import { test, expect } from "@playwright/test";

const signedLink = process.env.GARCILOGA_DEMO_QA_URL;

test("signed customer journey reaches PRISMA Enterprise with working drill-down", async ({ page }) => {
  await page.goto(signedLink);
  await expect(page.getByRole("heading", {name: "Centro de inteligencia y desarrollo"})).toBeVisible();
  await expect(page.getByText("PRISMA TECHNOLOGIES")).toBeVisible();
  await page.getByRole("button", {name: /Customer Success A · 8 personas/}).click();
  await expect(page.getByRole("heading", {name: /Personas de Customer Success A/})).toBeVisible();
  await page.getByRole("button", {name: /Mariana Vega/}).click();
  await expect(page.getByRole("heading", {name:"Mariana Vega"})).toBeVisible();
  const tabs = page.getByRole("navigation", {name:"Áreas de la demostración empresarial"});
  await tabs.getByRole("button",{name:"Competencias"}).click();
  await expect(page.getByRole("heading",{name:"Inteligencia de competencias"})).toBeVisible();
  await tabs.getByRole("button",{name:"Decisiones"}).click();
  await page.getByRole("button",{name:/Capacitar y redistribuir/}).click();
  await expect(page.getByText("CONSECUENCIA HIPOTÉTICA")).toBeVisible();
  await tabs.getByRole("button",{name:"Evolución"}).click();
  await expect(page.getByRole("heading",{name:"Doce meses de evolución"})).toBeVisible();
  await page.getByRole("button",{name:"Ir al mes 1"}).click();
  await expect(page.getByText("Mes 1 / 12")).toBeVisible();
});

test("role views never surface real admin actions and demo can reset",async({page})=>{
  await page.goto(signedLink);
  const tabs = page.getByRole("navigation",{name:"Áreas de la demostración empresarial"});
  await page.getByLabel("Explorar como").selectOption("employee");
  await expect(tabs.getByRole("button",{name:"Reporte"})).toHaveCount(0);
  await expect(tabs.getByRole("button",{name:"Acciones"})).toHaveCount(0);
  await expect(page.getByRole("heading",{name:"Mi desarrollo profesional"})).toBeVisible();
  await page.getByLabel("Explorar como").selectOption("leader");
  await tabs.getByRole("button",{name:"Acciones"}).click();
  await page.getByRole("button",{name:/Registrar solo en esta demo/}).click();
  await expect(page.getByRole("status").filter({hasText:"simulada para"})).toBeVisible();
  await page.getByRole("button",{name:"Reiniciar experiencia"}).click();
  await expect(page.getByRole("heading",{name:"Organigrama navegable"})).toBeVisible();
});
