import { describe, expect, it } from "vitest";
import { normalizeCodes, parsePrice, splitCodes, uniqueCodesForDomain } from "../src/shared/coupon-utils";

describe("parsePrice", () => {
  it.each([
    ["Total TTC 1 299,90 €", 1299.9, "EUR"],
    ["Grand total: $1,299.90", 1299.9, "USD"],
    ["À payer 89,99 EUR", 89.99, "EUR"],
    ["Order total £42.00", 42, "GBP"],
    ["Total 1.299,50 CHF", 1299.5, "CHF"]
  ])("lit %s", (text, amount, currency) => {
    expect(parsePrice(text)).toEqual({ amount, currency });
  });

  it("ignore un texte sans montant", () => {
    expect(parsePrice("Total à payer")).toBeNull();
  });
});

describe("codes", () => {
  it("nettoie, déduplique et filtre", () => {
    expect(normalizeCodes([" kaz10 ", "KAZ10", "été-20", "A", "VIP_25"])).toEqual([
      "KAZ10",
      "VIP_25"
    ]);
  });

  it("accepte virgules, points-virgules et lignes", () => {
    expect(splitCodes("one10, TWO20;three30\nFOUR40")).toEqual([
      "ONE10",
      "TWO20",
      "THREE30",
      "FOUR40"
    ]);
  });

  it("priorise les codes manuels puis boutique puis globaux", () => {
    expect(uniqueCodesForDomain("shop.fr", ["NOW20"], ["GLOBAL"], ["SHOP10"], ["COMM15"], ["WELCOME10"], ["PAGE5"]))
      .toEqual(["NOW20", "SHOP10", "GLOBAL", "COMM15", "PAGE5", "WELCOME10"]);
  });
});
