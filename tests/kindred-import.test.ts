import { describe, expect, it } from "vitest";
import {
  domainsFromBrand,
  extractExplicitCodes,
  isBrandLikeCode,
  normalizeImportedCode,
  normalizeImportedDomain
} from "../community-server/scripts/kindred-utils.mjs";

describe("import Kindred", () => {
  it("extrait uniquement les codes explicitement annoncés", () => {
    expect(extractExplicitCodes(
      "Profitez de 20 % avec le code ETE20 jusqu'à dimanche",
      "https://shop.fr/deal"
    )).toEqual(["ETE20"]);
    expect(extractExplicitCodes(
      "Get 15% off all summer items",
      "https://shop.fr/deal"
    )).toEqual([]);
  });

  it("lit aussi les paramètres de lien non ambigus", () => {
    expect(extractExplicitCodes(
      null,
      "https://shop.fr/deal?utm_source=x&promo_code=VIP-25"
    )).toEqual(["VIP-25"]);
  });

  it("normalise sans accepter des mots génériques ou des domaines invalides", () => {
    expect(normalizeImportedCode(" kaz_20 ")).toBe("KAZ_20");
    expect(normalizeImportedCode("code")).toBeNull();
    expect(normalizeImportedDomain("https://www.Example.FR/path")).toBe("example.fr");
    expect(normalizeImportedDomain("localhost")).toBeNull();
  });

  it("écarte les pseudo-codes qui ne sont que le nom de la boutique", () => {
    expect(isBrandLikeCode("FNAC", "fnac.com")).toBe(true);
    expect(isBrandLikeCode("FNACCOM", "fnac.com")).toBe(true);
    expect(isBrandLikeCode("SONO-VENTE", "sonovente.com")).toBe(true);
    expect(isBrandLikeCode("FNAC10", "fnac.com")).toBe(false);
    expect(isBrandLikeCode("ETE20", "fnac.com")).toBe(false);
  });

  it("déduplique les domaines d'une marque", () => {
    expect(domainsFromBrand({
      name: "Shop",
      domains: ["www.shop.fr", "shop.fr", "https://shop.eu/fr"]
    })).toEqual(["shop.fr", "shop.eu"]);
  });

  it("écarte les redirections d'affiliation des grandes enseignes", () => {
    expect(domainsFromBrand({
      name: "Temu",
      domains: ["temu.com", "app.temu.com", "pxf.io", "temuaffiliateprogram.pxf.io"]
    })).toEqual(["temu.com", "app.temu.com"]);
  });
});
