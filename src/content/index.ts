import { normalizeCodes, parsePrice } from "../shared/coupon-utils";
import type {
  CouponResult,
  PageSnapshot,
  RuntimeMessage,
  TestProgress,
  TestSummary
} from "../shared/types";

declare global {
  interface Window {
    __CODECLAIR_LOADED__?: boolean;
  }
}

const FIELD_WORDS = [
  "promo",
  "coupon",
  "discount",
  "voucher",
  "reduction",
  "réduction",
  "remise",
  "code avantage",
  "code offre",
  "gift code"
];

const APPLY_WORDS = [
  "appliquer",
  "apply",
  "ajouter",
  "add",
  "valider",
  "utiliser",
  "redeem",
  "ok"
];

const REVEAL_WORDS = [
  ...FIELD_WORDS,
  "j'ai un code",
  "i have a code",
  "code de réduction"
];

const SUCCESS_WORDS = [
  "code appliqué",
  "code accepted",
  "coupon applied",
  "réduction appliquée",
  "remise appliquée",
  "discount applied",
  "économisez",
  "you saved"
];

const ERROR_WORDS = [
  "invalide",
  "invalid",
  "expiré",
  "expired",
  "non applicable",
  "not applicable",
  "introuvable",
  "not found",
  "incorrect",
  "non reconnu",
  "ne reconnaît pas",
  "reconnaît pas",
  "erroné",
  "code inconnu",
  "n'existe pas",
  "non valide",
  "not recognized",
  "doesn't exist",
  "does not exist"
];

const REMOVE_WORDS = ["supprimer", "retirer", "remove", "delete", "annuler le code"];

function normalizedText(value: string | null | undefined): string {
  return (value ?? "")
    .toLowerCase()
    .replace(/[’ʼ`]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function containsAny(value: string, words: string[]): boolean {
  const text = normalizedText(value);
  return words.some((word) => text.includes(word));
}

function isVisible(element: Element): boolean {
  if (!(element instanceof HTMLElement)) return false;
  const style = getComputedStyle(element);
  const rect = element.getBoundingClientRect();
  return (
    style.display !== "none" &&
    style.visibility !== "hidden" &&
    style.opacity !== "0" &&
    rect.width > 0 &&
    rect.height > 0
  );
}

function elementText(element: Element): string {
  const label = element.getAttribute("aria-label") ?? "";
  const title = element.getAttribute("title") ?? "";
  const value = element instanceof HTMLInputElement ? element.value : "";
  return `${element.textContent ?? ""} ${label} ${title} ${value}`;
}

function fieldDescriptor(input: HTMLInputElement): string {
  const idLabel = input.id
    ? document.querySelector(`label[for="${CSS.escape(input.id)}"]`)?.textContent ?? ""
    : "";
  const parentText = input.closest("label, fieldset, form, [class*='promo'], [class*='coupon']")
    ?.textContent ?? "";
  return [
    input.name,
    input.id,
    input.placeholder,
    input.getAttribute("aria-label"),
    input.getAttribute("autocomplete"),
    idLabel,
    parentText.slice(0, 300)
  ]
    .filter(Boolean)
    .join(" ");
}

function findCouponField(): HTMLInputElement | null {
  const inputs = [...document.querySelectorAll<HTMLInputElement>("input")].filter((input) => {
    const excludedTypes = ["hidden", "password", "email", "number", "date", "file", "checkbox", "radio"];
    return !input.disabled && !excludedTypes.includes(input.type) && isVisible(input);
  });

  const scored = inputs
    .map((input) => {
      const descriptor = normalizedText(fieldDescriptor(input));
      let score = FIELD_WORDS.reduce((total, word) => total + (descriptor.includes(word) ? 8 : 0), 0);
      if (/promo|coupon|discount|voucher/.test(normalizedText(`${input.name} ${input.id}`))) score += 12;
      if (/postal|zip|telephone|phone|search|ville|city|adresse|address/.test(descriptor)) score -= 20;
      return { input, score };
    })
    .sort((a, b) => b.score - a.score);

  return scored[0]?.score > 0 ? scored[0].input : null;
}

function scoreButton(button: HTMLElement, field: HTMLInputElement): number {
  const text = normalizedText(elementText(button));
  let score = APPLY_WORDS.reduce((total, word) => total + (text === word ? 15 : text.includes(word) ? 7 : 0), 0);
  const fieldRect = field.getBoundingClientRect();
  const buttonRect = button.getBoundingClientRect();
  const distance = Math.hypot(fieldRect.left - buttonRect.left, fieldRect.top - buttonRect.top);
  if (button.closest("form") && button.closest("form") === field.closest("form")) score += 10;
  if (field.parentElement?.contains(button)) score += 8;
  score += Math.max(0, 8 - distance / 100);
  return score;
}

function findApplyButton(field: HTMLInputElement): HTMLElement | null {
  // Recherche d'abord dans le conteneur promo nommé, puis en élargissant
  // progressivement aux ancêtres (limité au formulaire ou à 4 niveaux) :
  // certains sites placent le bouton hors du parent direct du champ.
  const named = field.parentElement?.closest<HTMLElement>(
    "[class*='promo'], [class*='coupon'], [id*='promo'], [id*='coupon'], fieldset"
  );
  let scope: HTMLElement | null = named ?? field.parentElement;
  for (let depth = 0; scope && depth < 4; depth += 1) {
    // Les boutons désactivés restent candidats : beaucoup de sites (ex. Fnac)
    // ne les activent qu'une fois un code saisi dans le champ.
    const candidates = [
      ...scope.querySelectorAll<HTMLElement>("button, input[type='submit'], input[type='button'], [role='button']")
    ].filter((button) =>
      isVisible(button) &&
      containsAny(elementText(button), APPLY_WORDS)
    );

    const scored = candidates
      .map((button) => ({ button, score: scoreButton(button, field) }))
      .sort((a, b) => b.score - a.score);

    if (scored[0] && scored[0].score > 1) return scored[0].button;
    if (scope === field.form || scope.tagName === "BODY") break;
    scope = scope.parentElement;
  }
  return null;
}

async function revealCouponSection(): Promise<void> {
  if (findCouponField()) return;
  const candidates = [
    ...document.querySelectorAll<HTMLElement>("button, summary, [role='button'], a")
  ].filter((element) => isVisible(element) && containsAny(elementText(element), REVEAL_WORDS));
  const target = candidates.find((element) => !containsAny(elementText(element), APPLY_WORDS));
  if (target) {
    target.click();
    await sleep(250);
  }
}

interface TotalReading {
  amount: number;
  currency: string | null;
  element: Element;
  score: number;
}

function findTotal(): TotalReading | null {
  const candidates = [
    ...document.querySelectorAll<HTMLElement>(
      "[data-total], [data-testid*='total'], [class*='grand-total'], [class*='grandTotal'], [id*='grand-total'], [id*='total'], [class*='total'], aside, [role='status']"
    )
  ].filter(isVisible);

  const readings: TotalReading[] = [];
  for (const element of candidates) {
    const text = (element.innerText || element.textContent || "").trim();
    if (!text || text.length > 260) continue;
    const price = parsePrice(text);
    if (!price) continue;
    const lowered = normalizedText(text);
    let score = 0;
    if (/total (à payer|due)|grand total|order total|montant total|total ttc|total \(?tva incluse\)?/.test(lowered)) score += 18;
    else if (/\btotal\b/.test(lowered)) score += 9;
    if (/subtotal|sous-total|sous total|shipping|livraison|tax|tva\b(?! incluse)|économie|saving/.test(lowered)) score -= 7;
    // Montants de financement (paiement en plusieurs fois) : jamais le vrai total.
    if (/\/\s?mois|par mois|mensualit|taeg|financement|crédit|montant total dû/.test(lowered)) score -= 25;
    if (element.matches("[data-total], [data-testid*='total'], [class*='grand-total'], [id*='grand-total']")) score += 8;
    score += Math.min(5, Math.max(0, 5 - text.length / 40));
    readings.push({ ...price, element, score });
  }

  readings.sort((a, b) => b.score - a.score);
  return readings[0]?.score > 0 ? readings[0] : null;
}

function extractDetectedCodes(): string[] {
  const snippets: string[] = [];
  const explicit = document.querySelectorAll<HTMLElement>(
    "code, [data-coupon-code], [data-promo-code], [class*='coupon-code'], [class*='promo-code']"
  );
  explicit.forEach((element) => snippets.push(
    element.dataset.couponCode ?? element.dataset.promoCode ?? element.innerText ?? element.textContent ?? ""
  ));

  const bodyLines = (document.body?.innerText ?? document.body?.textContent ?? "").split(/\n+/);
  bodyLines
    .filter((line) => containsAny(line, FIELD_WORDS) && line.length < 180)
    .slice(0, 80)
    .forEach((line) => snippets.push(line));

  const tokens = snippets.flatMap((snippet) =>
    [...snippet.matchAll(/\b[A-Z0-9][A-Z0-9_-]{2,31}\b/g)].map((match) => match[0])
  );
  const stopWords = new Set([
    "PROMO",
    "COUPON",
    "CODE",
    "REDUCTION",
    "DISCOUNT",
    "VOUCHER",
    "APPLY",
    "TOTAL",
    "EUR",
    "USD"
  ]);
  return normalizeCodes(tokens).filter((code) => !stopWords.has(code)).slice(0, 20);
}

function feedbackText(field: HTMLInputElement): { kind: "success" | "error" | "none"; text: string } {
  const local = field.closest<HTMLElement>("form, fieldset, [class*='promo'], [class*='coupon']");
  // Cherche d'abord près du champ, puis dans toute la page si rien de concluant :
  // certains sites affichent le message hors du conteneur du champ.
  const scopes: Array<HTMLElement> = local ? [local, document.body] : [document.body];
  let lastText = "";
  for (const scope of scopes) {
    const candidates = [
      ...scope.querySelectorAll<HTMLElement>(
        "[role='alert'], [role='status'], [aria-live], [class*='error'], [class*='success'], " +
        "[class*='message'], [class*='warning'], [class*='alert'], [class*='invalid'], " +
        "[class*='feedback'], [class*='notif'], [class*='help']"
      )
    ].filter(isVisible);
    const recentText = candidates
      .map((element) => (element.innerText || element.textContent || "").trim())
      .filter(Boolean)
      .join(" ")
      .slice(0, 500);
    if (containsAny(recentText, ERROR_WORDS)) return { kind: "error", text: recentText };
    if (containsAny(recentText, SUCCESS_WORDS)) return { kind: "success", text: recentText };
    lastText = recentText || lastText;
  }
  // Filet de secours : certains sites affichent le message en texte simple,
  // sans rôle ARIA ni classe reconnaissable. On lit le conteneur du champ
  // (puis son parent) en texte brut.
  for (const fallback of [local, local?.parentElement]) {
    if (!fallback) continue;
    const plainText = (fallback.innerText || fallback.textContent || "").trim().slice(0, 600);
    if (containsAny(plainText, ERROR_WORDS)) return { kind: "error", text: plainText };
    if (containsAny(plainText, SUCCESS_WORDS)) return { kind: "success", text: plainText };
    lastText = lastText || plainText;
  }
  return { kind: "none", text: lastText };
}

function setInputValue(input: HTMLInputElement, value: string): void {
  const prototype = Object.getPrototypeOf(input) as HTMLInputElement;
  const setter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;
  if (setter) setter.call(input, value);
  else input.value = value;
  input.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: value }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

async function submitCode(field: HTMLInputElement, button: HTMLElement): Promise<void> {
  field.focus();
  // Laisse au site le temps d'activer le bouton après la saisie.
  await sleep(150);
  if ((button instanceof HTMLButtonElement || button instanceof HTMLInputElement) && button.disabled) {
    await sleep(400);
  }
  button.click();
}

function findRemoveButton(field: HTMLInputElement): HTMLElement | null {
  const namedScope = field.parentElement?.closest<HTMLElement>(
    "[class*='promo'], [class*='coupon'], [id*='promo'], [id*='coupon']"
  );
  const scope = namedScope ?? field.parentElement;
  if (!scope) return null;
  const candidates = [...scope.querySelectorAll<HTMLElement>("button, a, [role='button']")]
    .filter((element) => {
      if (!isVisible(element) || !containsAny(elementText(element), REMOVE_WORDS)) return false;
      return Boolean(namedScope) || containsAny(elementText(element), [...FIELD_WORDS, "code"]);
    });
  return candidates[0] ?? null;
}

async function removeAppliedCode(field: HTMLInputElement, delayMs: number): Promise<void> {
  const button = findRemoveButton(field);
  if (button) {
    button.click();
    await waitForSettledPage(Math.min(delayMs, 1000));
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

async function waitForSettledPage(maxWaitMs: number): Promise<void> {
  const start = Date.now();
  let lastText = (document.body?.innerText ?? document.body?.textContent ?? "").length;
  let stableTicks = 0;
  while (Date.now() - start < maxWaitMs) {
    await sleep(180);
    const nextText = (document.body?.innerText ?? document.body?.textContent ?? "").length;
    stableTicks = Math.abs(nextText - lastText) < 3 ? stableTicks + 1 : 0;
    lastText = nextText;
    if (stableTicks >= 3) break;
  }
}

function showToast(message: string, tone: "info" | "success" | "error" = "info"): void {
  document.getElementById("codeclair-toast")?.remove();
  const toast = document.createElement("div");
  toast.id = "codeclair-toast";
  toast.dataset.tone = tone;
  toast.textContent = message;
  toast.style.cssText = [
    "position:fixed",
    "z-index:2147483647",
    "right:20px",
    "bottom:20px",
    "max-width:320px",
    "padding:12px 16px",
    "border-radius:14px",
    "font:600 14px/1.35 -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif",
    "color:#f8fafc",
    `background:${tone === "success" ? "#15803d" : tone === "error" ? "#b91c1c" : "#171923"}`,
    "box-shadow:0 12px 36px rgba(0,0,0,.28)"
  ].join(";");
  document.documentElement.appendChild(toast);
  window.setTimeout(() => toast.remove(), 3200);
}

async function scanPage(): Promise<PageSnapshot> {
  await revealCouponSection();
  const field = findCouponField();
  const total = findTotal();
  return {
    url: location.href,
    domain: location.hostname.replace(/^www\./, ""),
    fieldFound: Boolean(field),
    buttonFound: field ? Boolean(findApplyButton(field)) : false,
    baselineTotal: total?.amount ?? null,
    currency: total?.currency ?? null,
    detectedCodes: extractDetectedCodes()
  };
}

async function reportProgress(payload: TestProgress): Promise<void> {
  const message: RuntimeMessage = { type: "CODECLAIR_PROGRESS", payload };
  try {
    await chrome.runtime.sendMessage(message);
  } catch {
    // Le popup peut être fermé pendant le test ; le traitement reste local à la page.
  }
}

async function testCodes(codes: string[], delayMs: number): Promise<TestSummary> {
  await revealCouponSection();
  const field = findCouponField();
  if (!field) throw new Error("Aucun champ de code promo détecté sur cette page.");
  const button = findApplyButton(field);
  if (!button) throw new Error("Le bouton d’application du code n’a pas été identifié avec certitude.");
  const initialReading = findTotal();
  const baselineTotal = initialReading?.amount ?? null;
  const currency = initialReading?.currency ?? null;
  const candidates = normalizeCodes(codes).slice(0, 40);
  const results: CouponResult[] = [];
  let bestCode: string | null = null;
  let bestTotal = baselineTotal;

  showToast(`CodeClair teste ${candidates.length} code${candidates.length > 1 ? "s" : ""}…`);

  for (let index = 0; index < candidates.length; index += 1) {
    const code = candidates[index];
    await reportProgress({ current: index + 1, total: candidates.length, code });
    if (index > 0) await removeAppliedCode(field, delayMs);

    setInputValue(field, code);
    await submitCode(field, button);
    await waitForSettledPage(delayMs);

    const reading = findTotal();
    const feedback = feedbackText(field);
    const after = reading?.amount ?? null;
    const saving = baselineTotal !== null && after !== null && after < baselineTotal
      ? Math.round((baselineTotal - after) * 100) / 100
      : null;

    let status: CouponResult["status"] = "unknown";
    let message = "Résultat impossible à confirmer automatiquement";
    if (saving !== null && saving > 0) {
      status = "accepted";
      message = `Économie détectée : ${saving.toFixed(2)}`;
    } else if (feedback.kind === "success") {
      status = "accepted";
      message = "Code accepté par le site";
    } else if (feedback.kind === "error") {
      status = "rejected";
      message = "Code refusé ou non applicable";
    }

    const result: CouponResult = {
      code,
      status,
      totalBefore: baselineTotal,
      totalAfter: after,
      saving,
      message
    };
    results.push(result);

    if (status === "accepted" && (bestCode === null || (after !== null && (bestTotal === null || after < bestTotal)))) {
      bestCode = code;
      bestTotal = after;
    }
    await reportProgress({ current: index + 1, total: candidates.length, code, result });
  }

  if (bestCode) {
    await removeAppliedCode(field, delayMs);
    setInputValue(field, bestCode);
    await submitCode(field, button);
    await waitForSettledPage(delayMs);
    const winner = results.find((result) => result.code === bestCode);
    if (winner) winner.status = "best";
    showToast(`Meilleur code appliqué : ${bestCode}`, "success");
  } else {
    setInputValue(field, "");
    showToast("Aucune réduction confirmée", "error");
  }

  const finalReading = findTotal();
  const finalTotal = finalReading?.amount ?? bestTotal;
  const saving = baselineTotal !== null && finalTotal !== null && finalTotal < baselineTotal
    ? Math.round((baselineTotal - finalTotal) * 100) / 100
    : results.find((result) => result.code === bestCode)?.saving ?? null;

  return { baselineTotal, finalTotal, currency, bestCode, saving, results };
}

if (!window.__CODECLAIR_LOADED__) {
  window.__CODECLAIR_LOADED__ = true;
  chrome.runtime.onMessage.addListener(
    (
      message: { type?: string; codes?: string[]; delayMs?: number },
      _sender,
      sendResponse
    ) => {
      if (message.type === "CODECLAIR_PING") {
        sendResponse({ ok: true, version: __CODECLAIR_VERSION__ });
        return false;
      }
      if (message.type === "CODECLAIR_SCAN") {
        void scanPage().then(sendResponse).catch((error: Error) => sendResponse({ error: error.message }));
        return true;
      }
      if (message.type === "CODECLAIR_TEST") {
        void testCodes(message.codes ?? [], message.delayMs ?? 1400)
          .then(sendResponse)
          .catch((error: Error) => {
            showToast(error.message, "error");
            sendResponse({ error: error.message });
          });
        return true;
      }
      return false;
    }
  );
}
