// Writes ATTRIBUTION.md from src/plates.json and src/sprites.json.  Usage: node scripts/make_attribution.mjs
import fs from "node:fs";
const plates = JSON.parse(fs.readFileSync("src/plates.json", "utf8"));
const sprites = JSON.parse(fs.readFileSync("src/sprites.json", "utf8"));
const clean = s => s.replace(/[:;,.\s/]+$/, "");
let md = `# Attribution\n\nEvery image in this project is a scan published by the **Biodiversity Heritage Library** (BHL) on Flickr — <https://www.flickr.com/photos/biodivlibrary/> — where BHL publishes them under the Flickr **Public Domain Mark**. The plates come from public-domain books, mostly of the 18th and 19th centuries. With thanks to BHL and its member libraries.\n\nEach plate below is credited to the book it comes from, with links to the Flickr photo and, where BHL gave one, the BHL page.\n\nFiles: \`public/plates/<category>/<flickr-id>-full.jpg\` (long edge ≤ 2048 px), \`-1200.webp\`, \`-400.webp\`.\n`;
const cats = [...new Set(plates.map(p => p.category))];
for (const c of cats) {
  md += `\n## ${c[0].toUpperCase() + c.slice(1)}\n\n| Flickr ID | Source book | Links |\n|---|---|---|\n`;
  for (const p of plates.filter(p => p.category === c))
    md += `| ${p.id} | ${clean(p.source).replace(/\|/g, "\\|")} | [Flickr](${p.flickr})${p.bhl ? ` · [BHL](${p.bhl})` : ""} |\n`;
}
md += `\n## Cut-out sprites\n\nThe animated creatures in \`public/sprites/\` were cut out of these plates with \`scripts/make_sprites.py\`:\n\n`;
for (const [k, v] of Object.entries(sprites)) {
  const p = plates.find(x => x.id === v.plate);
  md += `- **${k}**: from Flickr ${v.plate}, *${clean(p.source)}* (${p.flickr})\n`;
}
fs.writeFileSync("ATTRIBUTION.md", md);
console.log("ATTRIBUTION.md:", plates.length, "plates");
