import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { formatMoney, splitCodes, uniqueCodesForDomain } from "../shared/coupon-utils";
import {
  fetchCommunityCoupons,
  reportCommunityResults
} from "../shared/community-client";
import { addHistory, getSettings } from "../shared/storage";
import {
  STARTER_CODES,
  type CommunityCoupon,
  type CommunityStatus,
  type CouponResult,
  type PageSnapshot,
  type RuntimeMessage,
  type Settings,
  type TestProgress,
  type TestSummary
} from "../shared/types";
import "./popup.css";

async function getActiveTab(): Promise<chrome.tabs.Tab> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) throw new Error("Aucun onglet actif disponible.");
  return tab;
}

async function ensureContentScript(tabId: number): Promise<void> {
  try {
    await chrome.tabs.sendMessage(tabId, { type: "CODECLAIR_PING" });
  } catch {
    await chrome.scripting.executeScript({ target: { tabId }, files: ["content.js"] });
  }
}

function StatusDot({ ok }: { ok: boolean }) {
  return <span className={`status-dot ${ok ? "ok" : "off"}`} aria-hidden="true" />;
}

function ResultRow({ result, currency }: { result: CouponResult; currency: string | null }) {
  const label = result.status === "best"
    ? "Meilleur"
    : result.status === "accepted"
      ? "Accepté"
      : result.status === "rejected"
        ? "Refusé"
        : "À vérifier";
  return (
    <li className="result-row">
      <div>
        <strong>{result.code}</strong>
        <span>{result.message}</span>
      </div>
      <div className={`pill ${result.status}`}>{result.saving ? `−${formatMoney(result.saving, currency)}` : label}</div>
    </li>
  );
}

function App() {
  const [tabId, setTabId] = useState<number | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [page, setPage] = useState<PageSnapshot | null>(null);
  const [manualText, setManualText] = useState("");
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<TestProgress | null>(null);
  const [summary, setSummary] = useState<TestSummary | null>(null);
  const [communityCoupons, setCommunityCoupons] = useState<CommunityCoupon[]>([]);
  const [communityStatus, setCommunityStatus] = useState<CommunityStatus>({
    state: "disabled",
    count: 0,
    message: "Base communautaire désactivée"
  });

  const codes = useMemo(() => {
    if (!settings || !page) return [];
    return uniqueCodesForDomain(
      page.domain,
      splitCodes(manualText),
      settings.globalCodes,
      settings.domainCodes[page.domain] ?? [],
      communityCoupons.map((coupon) => coupon.code),
      settings.includeStarterCodes ? STARTER_CODES : [],
      settings.includePageCodes ? page.detectedCodes : []
    );
  }, [manualText, page, settings, communityCoupons]);

  async function initialize() {
    setLoading(true);
    setError(null);
    try {
      const [tab, loadedSettings] = await Promise.all([getActiveTab(), getSettings()]);
      if (!tab.id) throw new Error("Onglet inaccessible.");
      if (!/^https?:/.test(tab.url ?? "")) {
        throw new Error("Ouvre la page panier ou paiement d’un site marchand.");
      }
      setTabId(tab.id);
      setSettings(loadedSettings);
      await ensureContentScript(tab.id);
      const snapshot = (await chrome.tabs.sendMessage(tab.id, { type: "CODECLAIR_SCAN" })) as PageSnapshot & {
        error?: string;
      };
      if (snapshot.error) throw new Error(snapshot.error);
      setPage(snapshot);
      if (loadedSettings.communityEnabled) {
        setCommunityStatus({ state: "loading", count: 0, message: "Recherche communautaire…" });
        try {
          const response = await fetchCommunityCoupons(loadedSettings, snapshot.domain);
          setCommunityCoupons(response.coupons);
          setCommunityStatus({
            state: "online",
            count: response.coupons.length,
            message: response.coupons.length
              ? `${response.coupons.length} code${response.coupons.length > 1 ? "s" : ""} communautaire${response.coupons.length > 1 ? "s" : ""}`
              : "Aucun code communautaire connu"
          });
        } catch {
          setCommunityCoupons([]);
          setCommunityStatus({
            state: "offline",
            count: 0,
            message: "Base communautaire indisponible — test local maintenu"
          });
        }
      } else {
        setCommunityCoupons([]);
        setCommunityStatus({ state: "disabled", count: 0, message: "Base communautaire désactivée" });
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Impossible d’analyser cette page.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void initialize();
    const listener = (message: RuntimeMessage) => {
      if (message.type === "CODECLAIR_PROGRESS") setProgress(message.payload);
    };
    chrome.runtime.onMessage.addListener(listener);
    return () => chrome.runtime.onMessage.removeListener(listener);
  }, []);

  async function startTest() {
    if (!tabId || !settings || !page || !codes.length) return;
    setRunning(true);
    setSummary(null);
    setError(null);
    setProgress({ current: 0, total: codes.length, code: "Préparation" });
    try {
      const response = (await chrome.tabs.sendMessage(tabId, {
        type: "CODECLAIR_TEST",
        codes,
        delayMs: settings.testDelayMs
      })) as TestSummary & { error?: string };
      if (response.error) throw new Error(response.error);
      setSummary(response);
      await addHistory({
        id: crypto.randomUUID(),
        domain: page.domain,
        date: new Date().toISOString(),
        bestCode: response.bestCode,
        saving: response.saving,
        currency: response.currency,
        testedCount: response.results.length
      });
      await Promise.allSettled([
        reportCommunityResults(settings, page.domain, response.results, response.currency)
      ]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Le test a été interrompu.");
    } finally {
      setRunning(false);
    }
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand-mark" aria-hidden="true">%</div>
        <div className="brand-copy">
          <h1>CodeClair</h1>
          <p>Vos codes. Votre navigateur. Zéro pistage.</p>
        </div>
        <button
          className="icon-button"
          title="Réglages"
          aria-label="Ouvrir les réglages"
          onClick={() => chrome.runtime.openOptionsPage()}
        >
          ⚙
        </button>
      </header>

      {loading && (
        <section className="loading-card">
          <span className="spinner" />
          <div><strong>Analyse de la page…</strong><span>Recherche du panier et du champ promo</span></div>
        </section>
      )}

      {!loading && error && !page && (
        <section className="empty-state">
          <div className="empty-icon">↗</div>
          <h2>Page non compatible</h2>
          <p>{error}</p>
          <button className="secondary-button" onClick={() => void initialize()}>Réessayer</button>
        </section>
      )}

      {!loading && page && (
        <>
          <section className="site-card">
            <div className="site-heading">
              <div>
                <span className="eyebrow">SITE ACTUEL</span>
                <strong>{page.domain}</strong>
              </div>
              <span className={`local-badge community-${communityStatus.state}`}>
                {communityStatus.state === "online" ? "Communauté active" : "Mode local"}
              </span>
            </div>
            <div className="checks">
              <span><StatusDot ok={page.fieldFound} />Champ promo {page.fieldFound ? "détecté" : "introuvable"}</span>
              <span><StatusDot ok={page.baselineTotal !== null} />Total {formatMoney(page.baselineTotal, page.currency)}</span>
            </div>
            <div className={`community-line ${communityStatus.state}`}>
              <StatusDot ok={communityStatus.state === "online"} />
              {communityStatus.message}
              {communityCoupons.some((coupon) => coupon.confidence === "verified") && (
                <strong>{communityCoupons.filter((coupon) => coupon.confidence === "verified").length} vérifié(s)</strong>
              )}
            </div>
          </section>

          {!page.fieldFound && (
            <div className="notice warning">
              Ouvre la zone « Code promo » du panier, puis relance l’analyse.
              <button onClick={() => void initialize()}>Relancer</button>
            </div>
          )}

          {page.fieldFound && !page.buttonFound && (
            <div className="notice warning">
              Le bouton « Appliquer » n’est pas identifié avec certitude. CodeClair bloque le test par sécurité.
            </div>
          )}

          <section className="codes-card">
            <div className="section-title">
              <div>
                <span className="eyebrow">CODES À TESTER</span>
                <h2>{codes.length} code{codes.length !== 1 ? "s" : ""} prêt{codes.length !== 1 ? "s" : ""}</h2>
              </div>
              {page.detectedCodes.length > 0 && <span className="found-count">+{page.detectedCodes.length} sur la page</span>}
            </div>
            <textarea
              value={manualText}
              onChange={(event) => setManualText(event.target.value)}
              placeholder={"Ajoute tes codes ici\nEx. SOLDES20, KAZ10"}
              aria-label="Codes promo manuels"
              disabled={running}
            />
            <p className="helper">Sépare les codes par une virgule ou un retour à la ligne.</p>
            {codes.length > 0 && (
              <details className="codes-preview">
                <summary>Voir les {codes.length} codes</summary>
                <div className="code-chips">
                  {codes.map((code) => {
                    const isCommunity = communityCoupons.some((coupon) => coupon.code === code);
                    return (
                      <span key={code} className={`code-chip${isCommunity ? " community" : ""}`} title={isCommunity ? "Code communautaire" : "Code de découverte ou manuel"}>
                        {code}
                      </span>
                    );
                  })}
                </div>
                <p className="helper">En vert : codes communautaires. Les autres viennent de la liste de découverte ou de tes ajouts.</p>
              </details>
            )}
          </section>

          {running && progress && (
            <section className="progress-card" aria-live="polite">
              <div className="progress-copy">
                <strong>Test {progress.current}/{progress.total}</strong>
                <span>{progress.code}</span>
              </div>
              <div className="progress-track">
                <span style={{ width: `${Math.max(4, (progress.current / progress.total) * 100)}%` }} />
              </div>
              <small>Ne ferme pas cet onglet pendant le test.</small>
            </section>
          )}

          {summary && (
            <section className={`summary-card ${summary.bestCode ? "success" : "neutral"}`}>
              <div className="summary-hero">
                <span className="trophy">{summary.bestCode ? "✓" : "·"}</span>
                <div>
                  <span className="eyebrow">RÉSULTAT</span>
                  <h2>{summary.bestCode ? `${summary.bestCode} appliqué` : "Aucun gain confirmé"}</h2>
                  {summary.saving !== null && <strong className="saving">Tu économises {formatMoney(summary.saving, summary.currency)}</strong>}
                </div>
              </div>
              <ul className="results-list">
                {summary.results.map((result) => <ResultRow key={result.code} result={result} currency={summary.currency} />)}
              </ul>
            </section>
          )}

          {error && <div className="notice error">{error}</div>}

          <button
            className="primary-button"
            disabled={running || !page.fieldFound || !page.buttonFound || codes.length === 0}
            onClick={() => void startTest()}
          >
            {running ? "Test en cours…" : `Tester ${codes.length} code${codes.length !== 1 ? "s" : ""}`}
            {!running && <span>→</span>}
          </button>
          <footer>
            <span>🔒</span>{" "}
            {settings?.communityEnabled
              ? settings.contributeAnonymous
                ? "Domaine et résultats anonymes partagés — jamais le panier"
                : "Seul le domaine est demandé à la base — aucune contribution"
              : "Aucune donnée ne quitte cet appareil"}
          </footer>
        </>
      )}
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
