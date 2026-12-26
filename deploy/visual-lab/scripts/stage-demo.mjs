import { mkdir, copyFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join, dirname } from "node:path";
const repoRoot = fileURLToPath(new URL("../../../", import.meta.url));
const output = fileURLToPath(new URL("../public/", import.meta.url));
const sources = [
  "experience-center/index.html",
  "recorrido/index.html",
  "recorrido/styles.css",
  "recorrido/app.mjs",
  "recorrido/model.mjs",
];
for (const file of sources) {
  const destination = join(output, file);
  await mkdir(dirname(destination), { recursive: true });
  await copyFile(join(repoRoot, "public", file), destination);
}
await writeFile(join(output, "robots.txt"), "User-agent: *\nDisallow: /\n");
console.log("Visual-only files staged:", sources.length);
