import { describe, expect, it } from "vitest";
import { rankCoupon, rankCoupons } from "../community-server/src/ranking";
import { normalizeCouponCode, normalizeDomain } from "../community-server/src/validation";

const now = new Date("2026-07-27T12:00:00Z");

describe("classement communautaire", () => {
  it("classe un code récent et confirmé devant un code ancien", () => {
    const ranked = rankCoupons([
      {
        code: "RECENT20",
        source: "community",
        successes: 8,
        failures: 1,
        uniqueTesters: 7,
        lastSuccess: "2026-07-26T12:00:00Z",
        averageSavingCents: 2000,
        currency: "EUR"
      },
      {
        code: "OLD20",
        source: "merchant",
        successes: 20,
        failures: 2,
        uniqueTesters: 15,
        lastSuccess: "2025-12-01T12:00:00Z",
        averageSavingCents: 2500,
        currency: "EUR"
      }
    ], now);
    expect(ranked[0].code).toBe("RECENT20");
    expect(ranked[0].confidence).toBe("verified");
  });

  it("écarte un code massivement refusé", () => {
    const ranked = rankCoupons([{
      code: "DEAD10",
      source: "community",
      successes: 0,
      failures: 9,
      uniqueTesters: 9,
      lastSuccess: null,
      averageSavingCents: null,
      currency: null
    }], now);
    expect(ranked).toEqual([]);
  });

  it("ne promet pas une forte confiance après un seul succès", () => {
    const ranked = rankCoupon({
      code: "NEW15",
      source: "page",
      successes: 1,
      failures: 0,
      uniqueTesters: 1,
      lastSuccess: "2026-07-27T10:00:00Z",
      averageSavingCents: 1500,
      currency: "EUR"
    }, now);
    expect(ranked.confidence).toBe("promising");
    expect(ranked.score).toBeGreaterThan(40);
  });
});

describe("validation API", () => {
  it("normalise les domaines et rejette les entrées dangereuses", () => {
    expect(normalizeDomain("https://www.Example.fr/panier")).toBe("example.fr");
    expect(normalizeDomain("javascript:alert(1)")).toBeNull();
    expect(normalizeDomain("example")).toBeNull();
  });

  it("normalise uniquement les codes plausibles", () => {
    expect(normalizeCouponCode(" kaz-20 ")).toBe("KAZ-20");
    expect(normalizeCouponCode("<script>")).toBeNull();
  });
});
