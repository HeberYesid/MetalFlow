import { createServer } from "vite";
import { chromium, expect } from "@playwright/test";
import { mkdir, readFile } from "node:fs/promises";

await mkdir("test-results", { recursive: true });
const server = await createServer({
  mode: "development",
  server: { port: 0, host: "127.0.0.1", watch: null },
});

const client = "Aceros del Norte E2E";
const click = (page, name) =>
  page.getByRole("button", { name, exact: true }).first().click();
const visit = async (page, url) => {
  await page.goto(url);
  await expect(
    page.getByRole("heading", { name: "Inicio", exact: true }),
  ).toBeVisible();
};
const reset = async (page, label) => {
  page.once("dialog", (dialog) => dialog.accept());
  await Promise.all([
    page.waitForEvent("domcontentloaded"),
    click(page, label),
  ]);
  await expect(
    page.getByRole("heading", { name: "Inicio", exact: true }),
  ).toBeVisible();
};
const catalogCount = async (page, count) => {
  await click(page, "Productos");
  await expect(
    page.getByRole("heading", { name: "Catálogo · " + count, exact: true }),
  ).toBeVisible();
};
const screenshot = async (page, width, name) => {
  const scrollWidth = await page.evaluate(
    () => document.documentElement.scrollWidth,
  );
  expect(scrollWidth).toBeLessThanOrEqual(width);
  await page.screenshot({
    path: `test-results/${width}-${name}.png`,
    fullPage: true,
  });
};
const download = async (page, width, label, file, signature) => {
  const [result] = await Promise.all([
    page.waitForEvent("download"),
    click(page, label),
  ]);
  expect(await result.failure()).toBeNull();
  const path = `test-results/${width}-${file}`;
  await result.saveAs(path);
  expect((await readFile(path)).subarray(0, signature.length).toString()).toBe(
    signature,
  );
};

async function runJourney(page, width) {
  await catalogCount(page, 0);
  const workbook = page.locator("input[type=file]");
  await workbook.setInputFiles({
    name: "invalido.xlsx",
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: Buffer.from("Contenido no válido"),
  });
  await expect(page.getByRole("status")).toContainText(
    "Seleccione un archivo XLSX",
  );
  await expect(page.getByRole("button", { name: "Vista previa" })).toHaveCount(
    0,
  );
  await workbook.setInputFiles("examples/catalogo.xlsx");
  await click(page, "Vista previa");
  await expect(page.getByText(/100 cambios/)).toBeVisible();
  await screenshot(page, width, "importacion");
  await click(page, "Confirmar importación");
  await catalogCount(page, 100);
  await page.reload({ waitUntil: "domcontentloaded" });
  await catalogCount(page, 100);

  await click(page, "Clientes");
  for (const [key, value] of Object.entries({
    name: client,
    nit: "100",
    address: "Calle de prueba",
    phone: "555",
    contact: "Ana",
    email: "ana@example.com",
  })) {
    await page.locator(`[name=${key}]`).fill(value);
  }
  await click(page, "Guardar cliente");
  await expect(page.getByRole("status")).toHaveText("Cambios guardados");

  await click(page, "Cotizaciones");
  await click(page, "Nueva cotización");
  await page.locator("select").selectOption("100");
  await click(page, "Continuar");
  await click(page, "Agregar");
  await page.getByLabel("Cantidad").fill("2");
  await click(page, "Agregar");
  await click(page, "Continuar");
  await expect(page.getByText(/Supera/)).toBeVisible();
  await page.getByRole("checkbox").check();
  await screenshot(page, width, "revision");
  await click(page, "Guardar cotización");
  const openQuote = () =>
    page.getByRole("button", { name: new RegExp(client) }).click();
  await openQuote();
  await click(page, "Aprobar cotización");
  await download(page, width, "Descargar PDF", "cotizacion.pdf", "%PDF");
  await download(page, width, "Word", "cotizacion.docx", "PK");
  await screenshot(page, width, "aprobada");

  await click(page, "Simular envío");
  await expect(page.getByRole("status")).toContainText(
    "Se requiere conversación",
  );
  await click(page, "Conversaciones");
  await page.locator("[name=phone]").fill("555");
  await page.locator("[name=body]").fill("Solicitud de cotización");
  await click(page, "Registrar mensaje");
  await expect(page.getByText("555 · Activa")).toBeVisible();
  await click(page, "Cotizaciones");
  await openQuote();
  await click(page, "Simular envío");
  await click(page, "Registrar aceptación");
  await click(page, "Crear remisión");
  await page.getByLabel("Destino").fill("Planta de prueba");
  await page.getByLabel("Responsable").fill("Ana");
  await click(page, "Continuar");
  const partialItem = page
    .locator("article")
    .filter({ hasText: /Pendientes 2/ });
  await expect(partialItem).toHaveCount(1);
  await partialItem.getByRole("button", { name: "Agregar" }).click();
  await expect(page.getByLabel("Cantidad")).toHaveValue("1");
  await click(page, "Continuar");
  await page.getByRole("checkbox").check();
  await click(page, "Emitir remisión");
  await page.getByText(new RegExp(`#1 · ${client}`)).click();
  await download(page, width, "Descargar PDF", "entrega.pdf", "%PDF");
  await screenshot(page, width, "remision");
  await click(page, "Cotizaciones");
  await openQuote();
  await click(page, "Crear remisión");
  await page.getByLabel("Destino").fill("Planta de prueba");
  await page.getByLabel("Responsable").fill("Ana");
  await click(page, "Continuar");
  await expect(page.getByText(/Pendientes 1/)).toHaveCount(2);
  console.log(`Demo journey passed at ${width}px`);
}

let browser;
try {
  await server.listen();
  const url = server.resolvedUrls.local[0];
  const origin = new URL(url).origin;
  browser = await chromium.launch({ executablePath: process.env.CHROME });
  const external = [];
  const apiRequests = [];
  const errors = [];
  const pages = new Map();

  for (const width of [390, 1366]) {
    const options = {
      viewport: { width, height: 850 },
      serviceWorkers: "block",
    };
    if (width === 1366 && process.env.DEMO_VIDEO === "1") {
      options.recordVideo = {
        dir: "test-results",
        size: { width: 1100, height: 684 },
      };
    }
    let context = await browser.newContext(options);
    let page;
    try {
      page = await context.newPage();
    } catch (error) {
      if (!options.recordVideo || !/ffmpeg/i.test(String(error))) throw error;
      console.log(
        "Demo video skipped because Playwright FFmpeg is unavailable.",
      );
      await context.close();
      delete options.recordVideo;
      context = await browser.newContext(options);
      page = await context.newPage();
    }
    await context.route("**/*", (route) => {
      const requestUrl = new URL(route.request().url());
      if (requestUrl.origin !== origin) {
        external.push(requestUrl.href);
        return route.abort();
      }
      if (requestUrl.pathname.startsWith("/api/"))
        apiRequests.push(requestUrl.href);
      return route.continue();
    });
    page.setDefaultTimeout(10000);
    page.on("pageerror", (error) => errors.push(error.message));
    await visit(page, url);
    await screenshot(page, width, "inicio");
    pages.set(width, { context, page });
  }

  const mobile = pages.get(390).page;
  const desktop = pages.get(1366).page;
  await reset(mobile, "Empezar en blanco");
  await catalogCount(mobile, 0);
  await mobile.reload({ waitUntil: "domcontentloaded" });
  await catalogCount(mobile, 0);
  await click(desktop, "Productos");
  await expect(
    desktop.getByRole("heading", { name: /Catálogo · [1-9]/ }),
  ).toBeVisible();
  await reset(desktop, "Empezar en blanco");
  await catalogCount(desktop, 0);

  await runJourney(desktop, 1366);
  await catalogCount(mobile, 0);
  await runJourney(mobile, 390);
  for (const { context, page } of pages.values()) {
    await reset(page, "Restaurar demo");
    await click(page, "Productos");
    await expect(
      page.getByRole("heading", { name: /Catálogo · [1-9]/ }),
    ).toBeVisible();
    await click(page, "Cotizaciones");
    await expect(
      page.getByRole("button", { name: new RegExp(client) }),
    ).toHaveCount(0);
    const video = page.video();
    await context.close();
    if (video) {
      await video.saveAs("test-results/demo.webm");
      await video.delete();
    }
  }
  expect(external).toEqual([]);
  expect(apiRequests).toEqual([]);
  expect(errors).toEqual([]);
} finally {
  try {
    await browser?.close();
  } finally {
    await server.close();
  }
}
