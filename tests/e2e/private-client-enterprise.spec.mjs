import { test, expect } from "@playwright/test";

const signedLink = process.env.GARCILOGA_DEMO_QA_URL;

test("signed private demo presents the complete Garciloga suite and connected customer stories", async ({page})=>{
  await page.goto(signedLink);
  await expect(page.getByRole("heading",{name:/Garciloga Enterprise Experience/})).toBeVisible();
  await expect(page.getByRole("heading",{name:/Mucho más que un dashboard/})).toBeVisible();
  await expect(page.getByRole("button",{name:/Garciloga Talent/}).first()).toBeVisible();
  await expect(page.getByRole("button",{name:/Harkat/}).first()).toBeVisible();
  await page.getByRole("button",{name:"Solicitud empresarial de headhunting"}).click();
  await expect(page.getByRole("heading",{name:"Solicitud empresarial de headhunting"})).toBeVisible();
  await page.getByRole("button",{name:"Siguiente etapa"}).click();
  await expect(page.getByRole("heading",{name:"Evaluar brechas del equipo"})).toBeVisible();
});

test("84-node causal network branches, shows delayed links and navigates between scenarios",async({page})=>{
  await page.goto(signedLink);
  const tabs=page.getByRole("navigation",{name:"Áreas de la demostración empresarial"});
  await tabs.getByRole("button",{name:"Decisiones"}).click();
  await expect(page.getByRole("heading",{name:/84 situaciones y decisiones entrelazadas/})).toBeVisible();
  await expect(page.getByText(/357 relaciones/)).toBeVisible();
  await page.getByRole("button",{name:"Efectos diferidos"}).click();
  await page.getByRole("button",{name:"Red completa"}).click();
  await page.getByRole("button",{name:/Investigar con evidencia/}).click();
  await expect(page.getByRole("heading",{name:"Decisión 2 de 12"})).toBeVisible();
  await expect(page.getByText("Mes 1").first()).toBeVisible();
  await page.getByRole("button",{name:/Coordinar una intervención/}).click();
  await expect(page.getByRole("heading",{name:"Decisión 3 de 12"})).toBeVisible();
  await page.getByRole("button",{name:"Volver"}).click();
  await expect(page.getByRole("heading",{name:"Decisión 2 de 12"})).toBeVisible();
  await page.getByRole("button",{name:"Reiniciar"}).click();
  await expect(page.getByRole("heading",{name:"Decisión 1 de 12"})).toBeVisible();
});

test("organigram leads to employee dossiers, competencies and longitudinal view",async({page})=>{
  await page.goto(signedLink);
  const tabs=page.getByRole("navigation",{name:"Áreas de la demostración empresarial"});
  await tabs.getByRole("button",{name:"Organigrama"}).click();
  await page.getByRole("button",{name:/Customer Success A · 8 personas/}).click();
  await expect(page.getByRole("heading",{name:/Personas de Customer Success A/})).toBeVisible();
  await page.getByRole("button",{name:/Mariana Vega/}).click();
  await expect(page.getByRole("heading",{name:"Mariana Vega"})).toBeVisible();
  await tabs.getByRole("button",{name:"Competencias"}).click();
  await expect(page.getByRole("heading",{name:"Inteligencia de competencias"})).toBeVisible();
  await tabs.getByRole("button",{name:"Evolución"}).click();
  await page.getByRole("button",{name:"Ir al mes 1"}).click();
  await expect(page.getByText("Mes 1 / 12")).toBeVisible();
});

test("perspective is visual only, employee view hides manager actions and reset restores suite",async({page})=>{
  await page.goto(signedLink);
  const tabs=page.getByRole("navigation",{name:"Áreas de la demostración empresarial"});
  await page.getByLabel("Explorar como").selectOption("employee");
  await expect(tabs.getByRole("button",{name:"Reporte"})).toHaveCount(0);
  await expect(tabs.getByRole("button",{name:"Acciones"})).toHaveCount(0);
  await expect(page.getByRole("heading",{name:"Mi desarrollo profesional"})).toBeVisible();
  await page.getByLabel("Explorar como").selectOption("leader");
  await tabs.getByRole("button",{name:"Acciones"}).click();
  await page.getByRole("button",{name:/Registrar solo en esta demo/}).click();
  await expect(page.getByRole("status").filter({hasText:"simulada para"})).toBeVisible();
  await page.getByRole("button",{name:"Reiniciar experiencia"}).click();
  await expect(page.getByRole("heading",{name:/Mucho más que un dashboard/})).toBeVisible();
});
