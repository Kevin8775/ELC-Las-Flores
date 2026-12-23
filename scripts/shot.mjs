// Screenshots del landing antes/después del rediseño.
// Uso: node scripts/shot.mjs before|after
import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";

const label = process.argv[2] ?? "before";
const base = process.env.SHOT_URL ?? "http://localhost:3000";
const outDir = `screenshots/${label}`;
await mkdir(outDir, { recursive: true });

const browser = await chromium.launch();

const shots = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "mobile", width: 390, height: 844 },
];

for (const { name, width, height } of shots) {
  const page = await browser.newPage({ viewport: { width, height } });
  // domcontentloaded + espera explícita: networkidle nunca se cumple en dev
  // (el optimizer de imágenes y el HMR mantienen actividad continua).
  await page.goto(base, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page
    .waitForFunction(
      () => {
        const img = document.querySelector("main > section:first-child img");
        return !img || img.complete;
      },
      { timeout: 30000 }
    )
    .catch(() => {});
  // esperar animaciones de entrada y que las imágenes terminen
  await page.waitForTimeout(3000);
  await page.screenshot({ path: `${outDir}/${name}-fold.png` });
  await page.screenshot({ path: `${outDir}/${name}-full.png`, fullPage: true });
  await page.close();
  console.log(`ok: ${outDir}/${name}`);
}

await browser.close();
