// Draws build/icon.png and build/icon.ico from build/icon.svg. Run after changing the drawing.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const svg = fs.readFileSync(path.join(root, "build/icon.svg"), "utf8");
const { launch } = await import("../tests/driver.mjs");
const { app, page } = await launch();
const draw = (size) =>
  page.evaluate(async ([s, n]) => {
    const i = new Image();
    i.src = "data:image/svg+xml;base64," + btoa(s);
    await i.decode();
    const c = document.createElement("canvas");
    c.width = c.height = n;
    c.getContext("2d").drawImage(i, 0, 0, n, n);
    return c.toDataURL("image/png").split(",")[1];
  }, [svg, size]);
const sizes = [16, 20, 24, 32, 40, 48, 64, 128, 256];
const pngs = [];
for (const n of sizes) pngs.push(Buffer.from(await draw(n), "base64"));
fs.writeFileSync(path.join(root, "build/icon.png"), pngs.at(-1));
const head = Buffer.alloc(6 + 16 * sizes.length);
head.writeUInt16LE(1, 2);
head.writeUInt16LE(sizes.length, 4);
let at = head.length;
sizes.forEach((n, i) => {
  const o = 6 + 16 * i;
  head[o] = head[o + 1] = n === 256 ? 0 : n;
  head.writeUInt16LE(1, o + 4);
  head.writeUInt16LE(32, o + 6);
  head.writeUInt32LE(pngs[i].length, o + 8);
  head.writeUInt32LE(at, o + 12);
  at += pngs[i].length;
});
fs.writeFileSync(path.join(root, "build/icon.ico"), Buffer.concat([head, ...pngs]));
await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
process.exit(0);
