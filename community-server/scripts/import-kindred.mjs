import { createReadStream } from "node:fs";
import { open } from "node:fs/promises";
import { createInterface } from "node:readline";
import {
  domainsFromBrand,
  extractExplicitCodes,
  isBrandLikeCode
} from "./kindred-utils.mjs";

const args = process.argv.slice(2);

function option(name, fallback = null) {
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
}

function has(name) {
  return args.includes(name);
}

const brandsFile = option("--brands");
const offersFile = option("--offers");
const apiBaseUrl = option("--api");
const adminToken = option("--token");
const outputFile = option("--output");
const countries = new Set(
  option("--countries", "FR")
    .split(",")
    .map((country) => country.trim().toUpperCase())
    .filter(Boolean)
);
const dryRun = has("--dry-run") || !apiBaseUrl || !adminToken;

if (!brandsFile || !offersFile || (!outputFile && dryRun)) {
  console.error(`
Usage :
  node community-server/scripts/import-kindred.mjs \\
    --brands /chemin/brands.jsonl \\
    --offers /chemin/offers.jsonl \\
    --countries FR \\
    --api https://codeclair-community.exemple.workers.dev \\
    --token VOTRE_ADMIN_TOKEN

Prévisualisation sans serveur :
  ajoutez --dry-run --output kindred-codes-fr.jsonl
`.trim());
  process.exit(1);
}

async function readJsonLines(path, onRecord) {
  const input = createReadStream(path, { encoding: "utf8" });
  const lines = createInterface({ input, crlfDelay: Infinity });
  let lineNumber = 0;
  for await (const line of lines) {
    lineNumber += 1;
    if (!line.trim()) continue;
    try {
      await onRecord(JSON.parse(line), lineNumber);
    } catch (error) {
      if (error instanceof SyntaxError) {
        console.warn(`Ligne JSON ignorée (${path}:${lineNumber}).`);
        continue;
      }
      throw error;
    }
  }
}

const domainsByBrand = new Map();
console.log("Indexation des marchands Kindred…");
await readJsonLines(brandsFile, (brand) => {
  const brandId = typeof brand?.brand_id === "string" ? brand.brand_id : null;
  const domains = domainsFromBrand(brand);
  if (brandId && domains.length) domainsByBrand.set(brandId, domains);
});
console.log(`${domainsByBrand.size.toLocaleString("fr-FR")} marchands indexés.`);

const source = {
  name: "Kindred E-commerce Merchant Deals Dataset",
  url: "https://github.com/kindred-app/kindred-ecommerce-merchant-deals-dataset",
  type: "manual_import",
  licenseNote: "CC BY 4.0 — codes extraits uniquement lorsqu'un marqueur explicite est présent."
};

const seen = new Set();
let batch = [];
let scanned = 0;
let eligible = 0;
let extracted = 0;
let imported = 0;
const output = outputFile ? await open(outputFile, "w") : null;

async function flush() {
  if (!batch.length) return;
  if (dryRun) {
    for (const coupon of batch) await output.write(`${JSON.stringify(coupon)}\n`);
    imported += batch.length;
    batch = [];
    return;
  }

  const response = await fetch(
    `${apiBaseUrl.replace(/\/+$/, "")}/v1/admin/import`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${adminToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ source, coupons: batch })
    }
  );
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(`Import refusé (${response.status}) : ${JSON.stringify(result)}`);
  }
  imported += Number(result.imported ?? batch.length);
  batch = [];
}

console.log(`Lecture des offres (${[...countries].join(", ")})…`);
await readJsonLines(offersFile, async (offer) => {
  scanned += 1;
  const country = String(offer?.country_code ?? "").toUpperCase();
  if (!countries.has(country)) return;
  eligible += 1;
  const domains = domainsByBrand.get(offer?.brand_id) ?? [];
  if (!domains.length) return;
  const codes = extractExplicitCodes(offer?.summary, offer?.redeem_url);
  if (!codes.length) return;

  for (const domain of domains) {
    for (const code of codes) {
      if (isBrandLikeCode(code, domain)) continue;
      const key = `${domain}\u0000${code}`;
      if (seen.has(key)) continue;
      seen.add(key);
      batch.push({
        domain,
        code,
        terms: typeof offer?.summary === "string" ? offer.summary.slice(0, 500) : null
      });
      extracted += 1;
      if (batch.length >= 75) await flush();
    }
  }

  if (scanned % 100_000 === 0) {
    console.log(
      `${scanned.toLocaleString("fr-FR")} offres lues, ` +
      `${extracted.toLocaleString("fr-FR")} codes explicites uniques.`
    );
  }
});
await flush();
await output?.close();

console.log(JSON.stringify({
  scanned,
  eligible,
  explicitUniqueCodes: extracted,
  imported,
  mode: dryRun ? "dry-run" : "api"
}, null, 2));

