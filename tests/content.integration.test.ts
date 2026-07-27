// @vitest-environment jsdom

import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PageSnapshot, TestSummary } from "../src/shared/types";

type Listener = (
  message: { type: string; codes?: string[]; delayMs?: number },
  sender: unknown,
  sendResponse: (response: unknown) => void
) => boolean;

let listener: Listener;

async function send<T>(message: Parameters<Listener>[0]): Promise<T> {
  return new Promise((resolve) => {
    listener(message, {}, (response) => resolve(response as T));
  });
}

beforeAll(async () => {
  vi.stubGlobal("__CODECLAIR_VERSION__", "test");
  vi.stubGlobal("CSS", { escape: (value: string) => value });
  vi.stubGlobal("chrome", {
    runtime: {
      onMessage: { addListener: (value: Listener) => { listener = value; } },
      sendMessage: vi.fn().mockResolvedValue(undefined)
    }
  });
  Object.defineProperty(HTMLElement.prototype, "getBoundingClientRect", {
    configurable: true,
    value: () => ({ width: 180, height: 38, top: 0, left: 0, right: 180, bottom: 38, x: 0, y: 0, toJSON() {} })
  });
  await import("../src/content/index");
});

beforeEach(() => {
  document.body.innerHTML = `
    <main>
      <p>Utilisez le code promo <code>KAZ20</code></p>
      <section class="coupon-box">
        <label for="promo">Code promo</label>
        <input id="promo" name="coupon_code" placeholder="Code de réduction" />
        <button id="apply" type="button">Appliquer</button>
        <div id="message" role="alert"></div>
        <button id="remove" type="button" style="display:none">Supprimer le code</button>
      </section>
      <div data-total>Total TTC <strong id="total">129,90 €</strong></div>
    </main>
  `;
  const prices: Record<string, number> = { WELCOME10: 116.91, KAZ20: 103.92 };
  const input = document.querySelector<HTMLInputElement>("#promo")!;
  const total = document.querySelector<HTMLElement>("#total")!;
  const message = document.querySelector<HTMLElement>("#message")!;
  const remove = document.querySelector<HTMLButtonElement>("#remove")!;

  document.querySelector("#apply")!.addEventListener("click", () => {
    const price = prices[input.value];
    if (price) {
      total.textContent = `${price.toFixed(2).replace(".", ",")} €`;
      message.textContent = "Code appliqué avec succès";
      remove.style.display = "block";
    } else {
      total.textContent = "129,90 €";
      message.textContent = "Ce code est invalide ou expiré";
      remove.style.display = "none";
    }
  });
  remove.addEventListener("click", () => {
    total.textContent = "129,90 €";
    message.textContent = "";
    remove.style.display = "none";
  });
});

describe("moteur de page", () => {
  it("détecte le panier, le total et un code visible", async () => {
    const snapshot = await send<PageSnapshot>({ type: "CODECLAIR_SCAN" });
    expect(snapshot).not.toHaveProperty("error");
    expect(snapshot.fieldFound).toBe(true);
    expect(snapshot.buttonFound).toBe(true);
    expect(snapshot.baselineTotal).toBe(129.9);
    expect(snapshot.detectedCodes).toContain("KAZ20");
  });

  it("trouve le bouton hors du parent direct et ignore le total du financement (cas Fnac)", async () => {
    document.body.innerHTML = `
      <aside id="recap">
        <div class="promo-zone">
          <p>Un code promo ?</p>
          <div class="input-wrapper"><input id="promo" name="promoCode" placeholder="Ecrivez le ici" /></div>
          <div class="button-wrapper"><button id="apply" type="button" disabled>Valider</button></div>
        </div>
        <div class="cart-total"><strong>TOTAL</strong> (TVA incluse) 342 €</div>
        <div class="total-due">Dès 37 € / mois en 10 mois — TAEG fixe : 21,15 % — Montant total dû : 373,69 €</div>
      </aside>
    `;
    const snapshot = await send<PageSnapshot>({ type: "CODECLAIR_SCAN" });
    expect(snapshot).not.toHaveProperty("error");
    expect(snapshot.fieldFound).toBe(true);
    expect(snapshot.buttonFound).toBe(true);
    expect(snapshot.baselineTotal).toBe(342);
  });

  it("classe en refus un message texte sans rôle ARIA ni classe (cas SonoVente)", async () => {
    document.body.innerHTML = `
      <div class="promo-area">
        <input id="promo" name="code_promo" placeholder="code promo" />
        <button id="apply" type="button">OK</button>
        <p id="msg"></p>
        <div data-total>Total TTC <strong id="total">499,00 €</strong></div>
      </div>
    `;
    document.querySelector("#apply")!.addEventListener("click", () => {
      document.querySelector<HTMLElement>("#msg")!.textContent = "Le code promo n’existe pas.";
    });
    const summary = await send<TestSummary>({ type: "CODECLAIR_TEST", codes: ["FAUXCODE"], delayMs: 20 });
    expect(summary).not.toHaveProperty("error");
    expect(summary.results[0]?.status).toBe("rejected");
  });

  it("teste plusieurs codes et conserve le meilleur", async () => {
    const summary = await send<TestSummary>({
      type: "CODECLAIR_TEST",
      codes: ["INVALIDE", "WELCOME10", "KAZ20"],
      delayMs: 20
    });
    expect(summary).not.toHaveProperty("error");
    expect(summary.bestCode).toBe("KAZ20");
    expect(summary.finalTotal).toBe(103.92);
    expect(summary.saving).toBe(25.98);
    expect(document.querySelector<HTMLInputElement>("#promo")!.value).toBe("KAZ20");
    expect(summary.results.find((result) => result.code === "KAZ20")?.status).toBe("best");
  });
});
