import { access, readFile } from "node:fs/promises";
import { join } from "node:path";

const root = new URL("../dist/", import.meta.url);
const manifest = JSON.parse(await readFile(new URL("manifest.json", root), "utf8"));

if (manifest.manifest_version !== 3) throw new Error("Le manifeste doit utiliser MV3.");
if (manifest.host_permissions) throw new Error("CodeClair ne doit pas demander d’accès permanent aux sites.");

const expected = [
  manifest.action.default_popup,
  manifest.background.service_worker,
  manifest.options_page,
  "content.js",
  ...Object.values(manifest.icons)
];

for (const relativePath of expected) {
  await access(join(root.pathname, relativePath));
}

const allText = await Promise.all(
  ["manifest.json", "background.js", "content.js", "popup.html", "options.html"].map((file) =>
    readFile(new URL(file, root), "utf8")
  )
);

if (allText.some((text) => /google-analytics|doubleclick|googletagmanager|facebook\.net/i.test(text))) {
  throw new Error("Un tracker interdit a été détecté dans le paquet final.");
}

console.log(`Paquet vérifié : ${expected.length} fichiers référencés, aucun accès hôte permanent ni tracker.`);
