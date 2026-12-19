// Renders scripts/video/formulas.html frame by frame.  PER=1.2 node formulas-render.cjs <data.json> <frames dir> [names,comma,separated]
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const fs = require("node:fs"); const path = require("node:path");
(async () => {
  const [dataFile, dir, pick] = process.argv.slice(2);
  const per = Number(process.env.PER) || 0;
  let data = JSON.parse(fs.readFileSync(dataFile, "utf8"));
  if (pick) { const names = pick.split(","); data = names.map((n) => data.find((d) => d.name === n)).filter(Boolean); }
  const fnCount = JSON.parse(fs.readFileSync(dataFile, "utf8")).filter((d) => d.group !== "Operators" && d.group !== "Rollups").length;
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.goto("file://" + path.join(__dirname, "formulas.html"));
  const total = await page.evaluate(([d, a, b, p]) => window.setup(d, a, b, p), [data, `${fnCount} functions and rollups`, "One line each. Results stored as real properties.", per]);
  const frames = Math.round(total * 30);
  for (let i = 0; i < frames; i++) {
    await page.evaluate((t) => window.render(t), i / 30);
    await page.screenshot({ path: path.join(dir, `f${String(i).padStart(5, "0")}.jpg`), type: "jpeg", quality: 93 });
  }
  await browser.close();
  console.log(JSON.stringify({ items: data.length, seconds: total, frames }));
})();
