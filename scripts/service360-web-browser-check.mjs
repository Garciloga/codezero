import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "../sandbox-runtime/node_modules/playwright/index.mjs";

// Stand in for PostgREST transport. Requests still execute the real SQL against
// the disposable PostgreSQL instance owned by the isolation runner.
export async function checkWebBrowser({ exchange, enqueue, chat, form }) {
  const database = createServer(async (request, response) => {
    if (request.url !== "/rest/v1/rpc/service360_web" || request.method !== "POST") {
      response.writeHead(404).end();
      return;
    }
    try {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const result = await exchange(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(result));
    } catch (error) {
      response.writeHead(500).end();
      console.error(error);
    }
  });
  await new Promise((resolve, reject) => {
    database.once("error", reject);
    database.listen(3031, "127.0.0.1", resolve);
  });
  const address = "http://127.0.0.1:3032";
  const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", "3032"], {
    stdio: "inherit",
    env: { ...process.env, NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:3031",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "service360-browser-fixture", SUPABASE_SECRET_KEY: "service360-browser-fixture" },
  });
  let browser;
  try {
    let started;
    for (let attempt = 0; attempt < 50; attempt++) {
      if (child.exitCode !== null) break;
      try {
        const response = await fetch(address + "/service-360/web/" + chat);
        started = response.ok;
        if (started) break;
      } catch {
        await delay(200);
      }
    }
    assert.equal(started, true, "The compiled Next.js app did not start");
    browser = await chromium.launch({ executablePath: process.env.SERVICE360_CHROMIUM_PATH || undefined,
      headless: true, args: ["--disable-dev-shm-usage"] });
    const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, colorScheme: "dark" });
    mobile.setDefaultTimeout(25_000);
    const errors = [];
    mobile.on("pageerror", ({ message }) => errors.push(message));
    assert.equal((await mobile.goto(`${address}/service-360/web/${chat}?lang=es`)).status(), 200);
    await mobile.getByRole("heading", { name: "Browser QA Chat" }).waitFor();
    await mobile.getByLabel("Asunto", { exact: true }).fill("Browser QA case");
    await mobile.getByLabel("Mensaje", { exact: true }).fill("Pregunta inicial");
    const sendResponse = mobile.waitForResponse((response) => response.url().endsWith("/" + chat)
      && response.request().postDataJSON()?.action === "send");
    await mobile.getByRole("button", { name: "Enviar mensaje" }).click();
    const sent = await sendResponse;
    assert.equal(sent.status(), 201, await sent.text());
    await mobile.getByRole("listitem").getByText("Pregunta inicial", { exact: true }).waitFor();
    await enqueue();
    const refreshResponse = mobile.waitForResponse((response) => response.url().endsWith("/" + chat)
      && response.request().postDataJSON()?.action === "read");
    await mobile.getByRole("button", { name: "Consultar respuestas" }).click();
    assert.equal((await refreshResponse).status(), 200);
    await mobile.getByText("Respuesta del agente", { exact: true }).waitFor();
    await mobile.getByLabel("Mensaje", { exact: true }).fill("Seguimiento del chat");
    await mobile.getByRole("button", { name: "Enviar mensaje" }).click();
    await mobile.getByText("Seguimiento del chat", { exact: true }).waitFor();
    await mobile.reload();
    await mobile.getByText("Respuesta del agente", { exact: true }).waitFor();
    assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false);
    assert.deepEqual(errors, []);

    await mobile.route(`**/api/service-360/web/${chat}`, (route) =>
      route.fulfill({ status: 410, json: { status: "expired" } }));
    await mobile.getByRole("button", { name: "Consultar respuestas" }).click();
    await mobile.getByText("El acceso a esta conversación ha vencido.", { exact: true }).waitFor();
    assert.equal(await mobile.getByText("Respuesta del agente", { exact: true }).count(), 0);
    assert.equal(await mobile.evaluate((id) => localStorage.getItem(`garciloga.service360.web.${id}`), chat), null);
    await mobile.getByRole("button", { name: "Iniciar otra solicitud" }).click();
    await mobile.getByLabel("Asunto", { exact: true }).waitFor();

    const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 }, colorScheme: "light" });
    await desktop.goto(`${address}/service-360/web/${chat}?lang=en`);
    await desktop.getByRole("heading", { name: "Browser QA Chat" }).waitFor();
    assert.equal(await desktop.getByText("Respuesta del agente", { exact: true }).count(), 0);
    await desktop.goto(`${address}/service-360/web/${form}?lang=fr`);
    await desktop.getByRole("heading", { name: "Browser QA Form" }).waitFor();
    assert.equal(await desktop.locator("html").getAttribute("lang"), "fr");
    assert.match(await desktop.locator('meta[name="robots"]').getAttribute("content"), /noindex/);
    await desktop.getByLabel("Objet").fill("Demande de test");
    await desktop.getByLabel("Message", { exact: true }).fill("Formulaire de vérification");
    await desktop.getByRole("button", { name: "Envoyer le message" }).click();
    await desktop.getByRole("listitem").getByText("Formulaire de vérification", { exact: true }).waitFor();
    assert.equal(await desktop.getByRole("button", { name: "Envoyer le message" }).count(), 0);
    console.log("PASS Service 360° browser: mobile dark chat, real PostgreSQL replies, reload, separate browser and desktop light French form.");
  } finally {
    try {
      await browser?.close();
    } finally {
      child.kill("SIGTERM");
      database.close();
    }
  }
}
