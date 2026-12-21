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
  await page.goto(base, { waitUntil: "networkidle", timeout: 60000 });
  // esperar animaciones de entrada (AOS) y que imagenes carguen
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${outDir}/${name}-fold.png` });
  await page.screenshot({ path: `${outDir}/${name}-full.png`, fullPage: true });
  await page.close();
  console.log(`ok: ${outDir}/${name}`);
}

await browser.close();
