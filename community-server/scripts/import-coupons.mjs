import { readFile } from "node:fs/promises";

const [file, apiBaseUrl, adminToken] = process.argv.slice(2);
if (!file || !apiBaseUrl || !adminToken) {
  console.error("Usage: node import-coupons.mjs fichier.json https://api.workers.dev ADMIN_TOKEN");
  process.exit(1);
}

const payload = JSON.parse(await readFile(file, "utf8"));
const response = await fetch(`${apiBaseUrl.replace(/\/+$/, "")}/v1/admin/import`, {
  method: "POST",
  headers: {
    "Authorization": `Bearer ${adminToken}`,
    "Content-Type": "application/json"
  },
  body: JSON.stringify(payload)
});
const result = await response.json();
if (!response.ok) {
  console.error(result);
  process.exit(1);
}
console.log(result);
