import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { formatMoney, normalizeCodes, splitCodes } from "../shared/coupon-utils";
import { clearHistory, getHistory, getSettings, saveSettings } from "../shared/storage";
import type { HistoryItem, Settings } from "../shared/types";
import "./options.css";

interface DomainDraft {
  domain: string;
  codes: string;
}

function App() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [globalText, setGlobalText] = useState("");
  const [domains, setDomains] = useState<DomainDraft[]>([]);
  const [saved, setSaved] = useState(false);
  const [saveMessage, setSaveMessage] = useState("Les changements restent locaux.");

  useEffect(() => {
    void Promise.all([getSettings(), getHistory()]).then(([loadedSettings, loadedHistory]) => {
      setSettings(loadedSettings);
      setHistory(loadedHistory);
      setGlobalText(loadedSettings.globalCodes.join("\n"));
      setDomains(
        Object.entries(loadedSettings.domainCodes).map(([domain, codes]) => ({
          domain,
          codes: codes.join(", ")
        }))
      );
    });
  }, []);

  function updateDomain(index: number, patch: Partial<DomainDraft>) {
    setDomains((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, ...patch } : row));
  }

  async function save() {
    if (!settings) return;
    const domainCodes: Record<string, string[]> = {};
    for (const row of domains) {
      const domain = row.domain.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");
      const codes = splitCodes(row.codes);
      if (domain && codes.length) domainCodes[domain] = codes;
    }
    const next: Settings = {
      ...settings,
      globalCodes: normalizeCodes(splitCodes(globalText)),
      domainCodes
    };
    if (next.communityEnabled) {
      try {
        const endpoint = new URL(next.apiBaseUrl);
        const originPattern = `${endpoint.protocol}//${endpoint.hostname}/*`;
        const granted = await chrome.permissions.request({ origins: [originPattern] });
        if (!granted) {
          setSaveMessage("Autorisation refusée : la base communautaire restera inaccessible.");
          return;
        }
      } catch {
        setSaveMessage("Adresse API invalide.");
        return;
      }
    }
    await saveSettings(next);
    setSettings(next);
    setSaved(true);
    setSaveMessage("✓ Réglages enregistrés");
    window.setTimeout(() => setSaved(false), 1800);
  }

  async function eraseHistory() {
    await clearHistory();
    setHistory([]);
  }

  if (!settings) return <main className="page"><p>Chargement…</p></main>;

  return (
    <main className="page">
      <header className="hero">
        <div className="logo">%</div>
        <div>
          <span className="kicker">CODECLAIR · V0.3 IMPORT OUVERT</span>
          <h1>Réglages</h1>
          <p>Tout reste dans ton navigateur. Aucun compte, aucune publicité, aucune collecte.</p>
        </div>
      </header>

      <div className="layout">
        <section className="card community-card">
          <div className="card-heading">
            <div><span className="step">00</span><h2>Base communautaire gratuite</h2></div>
            <p>CodeClair demande uniquement le domaine de la boutique pour obtenir les codes déjà connus.</p>
          </div>

          <label className="toggle-row">
            <span><strong>Rechercher dans la communauté</strong><small>Récupère les codes classés par fiabilité, récence et économie constatée.</small></span>
            <input
              type="checkbox"
              checked={settings.communityEnabled}
              onChange={(event) => setSettings({ ...settings, communityEnabled: event.target.checked })}
            />
            <i />
          </label>

          <label className="toggle-row">
            <span><strong>Contribuer anonymement</strong><small>Partage uniquement le domaine, le code testé et son résultat. Jamais le panier, les produits ou le prix total.</small></span>
            <input
              type="checkbox"
              checked={settings.contributeAnonymous}
              onChange={(event) => setSettings({ ...settings, contributeAnonymous: event.target.checked })}
            />
            <i />
          </label>

          <label className="field-label" htmlFor="api-url">
            <strong>Adresse du serveur CodeClair</strong>
            <span>Cloudflare Workers gratuit</span>
          </label>
          <input
            className="api-input"
            id="api-url"
            type="url"
            value={settings.apiBaseUrl}
            onChange={(event) => setSettings({ ...settings, apiBaseUrl: event.target.value.trim() })}
            placeholder="https://codeclair-community.votre-compte.workers.dev"
            disabled={!settings.communityEnabled}
          />
          <div className="privacy-explainer">
            <strong>Ce qui part :</strong> `nike.com`, `PROMO20`, fonctionne/refusé.{" "}
            <strong>Ce qui ne part jamais :</strong> l’URL complète, le panier, les articles, ton identité ou tes données de paiement.
          </div>
        </section>

        <section className="card settings-card">
          <div className="card-heading">
            <div><span className="step">01</span><h2>Sources de codes</h2></div>
            <p>Choisis les listes utilisées à chaque passage en caisse.</p>
          </div>

          <label className="toggle-row">
            <span><strong>Codes de démarrage</strong><small>Teste les variantes classiques : WELCOME10, BIENVENUE10…</small></span>
            <input
              type="checkbox"
              checked={settings.includeStarterCodes}
              onChange={(event) => setSettings({ ...settings, includeStarterCodes: event.target.checked })}
            />
            <i />
          </label>

          <label className="toggle-row">
            <span><strong>Codes visibles sur la page</strong><small>Repère localement les codes affichés par le marchand.</small></span>
            <input
              type="checkbox"
              checked={settings.includePageCodes}
              onChange={(event) => setSettings({ ...settings, includePageCodes: event.target.checked })}
            />
            <i />
          </label>

          <label className="field-label" htmlFor="global-codes">
            <strong>Mes codes permanents</strong>
            <span>Ajoutés à tous les sites</span>
          </label>
          <textarea
            id="global-codes"
            value={globalText}
            onChange={(event) => setGlobalText(event.target.value)}
            placeholder={"NEWSLETTER10\nSUMMER20"}
          />
        </section>

        <section className="card domain-card">
          <div className="card-heading">
            <div><span className="step">02</span><h2>Codes par boutique</h2></div>
            <p>Crée une petite liste réservée à un domaine précis.</p>
          </div>
          <div className="domain-list">
            {domains.map((row, index) => (
              <div className="domain-row" key={index}>
                <input
                  value={row.domain}
                  onChange={(event) => updateDomain(index, { domain: event.target.value })}
                  placeholder="exemple.fr"
                  aria-label="Domaine"
                />
                <input
                  value={row.codes}
                  onChange={(event) => updateDomain(index, { codes: event.target.value })}
                  placeholder="KAZ10, ETE20"
                  aria-label="Codes du domaine"
                />
                <button aria-label="Supprimer cette ligne" onClick={() => setDomains((current) => current.filter((_, rowIndex) => rowIndex !== index))}>×</button>
              </div>
            ))}
          </div>
          <button className="add-button" onClick={() => setDomains((current) => [...current, { domain: "", codes: "" }])}>+ Ajouter une boutique</button>
        </section>

        <section className="card behavior-card">
          <div className="card-heading">
            <div><span className="step">03</span><h2>Temporisation</h2></div>
            <p>Laisse au site le temps de recalculer le panier entre deux codes.</p>
          </div>
          <div className="range-row">
            <input
              type="range"
              min="700"
              max="3000"
              step="100"
              value={settings.testDelayMs}
              onChange={(event) => setSettings({ ...settings, testDelayMs: Number(event.target.value) })}
            />
            <strong>{(settings.testDelayMs / 1000).toFixed(1)} s</strong>
          </div>
          <p className="tip">1,4 s convient à la plupart des boutiques. Augmente la valeur si les résultats arrivent trop vite.</p>
        </section>

        <section className="card history-card">
          <div className="card-heading horizontal">
            <div>
              <div><span className="step">04</span><h2>Historique local</h2></div>
              <p>Les 50 derniers tests, stockés uniquement sur cet appareil.</p>
            </div>
            {history.length > 0 && <button className="text-button" onClick={() => void eraseHistory()}>Effacer</button>}
          </div>
          {history.length === 0 ? (
            <div className="empty-history">Aucun test enregistré pour le moment.</div>
          ) : (
            <div className="history-list">
              {history.map((item) => (
                <div className="history-row" key={item.id}>
                  <div><strong>{item.domain}</strong><span>{new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(item.date))}</span></div>
                  <div><strong>{item.bestCode ?? "Aucun code"}</strong><span>{item.saving ? `−${formatMoney(item.saving, item.currency)}` : `${item.testedCount} testés`}</span></div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <div className="privacy-strip">
        <span>🔒</span>
        <div><strong>Architecture privée par défaut</strong><p>Aucun accès permanent aux boutiques. La base reçoit seulement le domaine ; la contribution reste facultative.</p></div>
      </div>

      <div className="save-bar">
        <span>{saved ? "✓ Réglages enregistrés" : saveMessage}</span>
        <button onClick={() => void save()}>{saved ? "Enregistré" : "Enregistrer"}</button>
      </div>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<React.StrictMode><App /></React.StrictMode>);
