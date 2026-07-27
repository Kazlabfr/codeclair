import { rankCoupons, type CouponAggregate } from "./ranking";
import { normalizeCouponCode, normalizeDomain, safeCurrency } from "./validation";

interface Env {
  DB: D1Database;
  API_VERSION: string;
  REPORT_SALT?: string;
  ADMIN_TOKEN?: string;
}

interface ReportInput {
  code?: unknown;
  result?: unknown;
  savingCents?: unknown;
  currency?: unknown;
}

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS",
  "Cache-Control": "no-store"
};

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: CORS_HEADERS });
}

async function bodyJson(request: Request): Promise<Record<string, unknown> | null> {
  const size = Number(request.headers.get("content-length") ?? "0");
  if (size > 30_000) return null;
  try {
    const parsed = await request.json();
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
}

async function sha256(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function reporterHash(request: Request, anonymousId: unknown, env: Env): Promise<string | null> {
  if (typeof anonymousId !== "string" || !/^[a-f0-9-]{20,80}$/i.test(anonymousId)) return null;
  const ip = request.headers.get("CF-Connecting-IP") ?? "local";
  return sha256(`${anonymousId}|${ip}|${env.REPORT_SALT ?? "local-dev-salt"}`);
}

async function rateLimited(env: Env, hash: string, incomingCount: number): Promise<boolean> {
  const existing = await env.DB.prepare(
    "SELECT COUNT(*) AS count FROM reports WHERE reporter_hash = ? AND created_at >= datetime('now', '-1 hour')"
  ).bind(hash).first<{ count: number }>();
  return Number(existing?.count ?? 0) + incomingCount > 120;
}

async function ensureMerchant(env: Env, domain: string): Promise<number> {
  await env.DB.prepare(
    "INSERT INTO merchants(domain) VALUES (?) ON CONFLICT(domain) DO UPDATE SET updated_at = CURRENT_TIMESTAMP"
  ).bind(domain).run();
  const merchant = await env.DB.prepare("SELECT id FROM merchants WHERE domain = ?")
    .bind(domain)
    .first<{ id: number }>();
  if (!merchant) throw new Error("merchant_creation_failed");
  return merchant.id;
}

async function getCoupons(request: Request, env: Env): Promise<Response> {
  const domain = normalizeDomain(new URL(request.url).searchParams.get("domain"));
  if (!domain) return json({ error: "invalid_domain" }, 400);
  const result = await env.DB.prepare(`
    SELECT
      c.code,
      c.source_type AS source,
      SUM(CASE WHEN r.result = 'success' THEN 1 ELSE 0 END) AS successes,
      SUM(CASE WHEN r.result = 'failure' THEN 1 ELSE 0 END) AS failures,
      COUNT(DISTINCT r.reporter_hash) AS unique_testers,
      MAX(CASE WHEN r.result = 'success' THEN r.created_at ELSE NULL END) AS last_success,
      CAST(AVG(CASE WHEN r.result = 'success' THEN r.saving_cents ELSE NULL END) AS INTEGER) AS average_saving_cents,
      MAX(CASE WHEN r.result = 'success' THEN r.currency ELSE NULL END) AS currency
    FROM coupons c
    JOIN merchants m ON m.id = c.merchant_id
    LEFT JOIN reports r ON r.coupon_id = c.id AND r.created_at >= datetime('now', '-180 days')
    WHERE m.domain = ?
      AND c.status = 'active'
      AND (c.expires_at IS NULL OR c.expires_at >= CURRENT_TIMESTAMP)
    GROUP BY c.id
    LIMIT 100
  `).bind(domain).all<{
    code: string;
    source: CouponAggregate["source"];
    successes: number | null;
    failures: number | null;
    unique_testers: number | null;
    last_success: string | null;
    average_saving_cents: number | null;
    currency: string | null;
  }>();

  const coupons = rankCoupons(result.results.map((row) => ({
    code: row.code,
    source: row.source,
    successes: Number(row.successes ?? 0),
    failures: Number(row.failures ?? 0),
    uniqueTesters: Number(row.unique_testers ?? 0),
    lastSuccess: row.last_success,
    averageSavingCents: row.average_saving_cents === null ? null : Number(row.average_saving_cents),
    currency: row.currency
  })));

  return json({
    domain,
    coupons,
    generatedAt: new Date().toISOString(),
    privacy: "domain-only"
  });
}

async function postReports(request: Request, env: Env): Promise<Response> {
  const body = await bodyJson(request);
  if (!body) return json({ error: "invalid_body" }, 400);
  const domain = normalizeDomain(body.domain);
  const reports = Array.isArray(body.reports) ? body.reports.slice(0, 40) as ReportInput[] : [];
  const hash = await reporterHash(request, body.anonymousId, env);
  if (!domain || !hash || !reports.length) return json({ error: "invalid_report" }, 400);
  if (await rateLimited(env, hash, reports.length)) {
    await env.DB.prepare("INSERT INTO abuse_events(reporter_hash, reason) VALUES (?, 'rate_limit')")
      .bind(hash).run();
    return json({ error: "rate_limited" }, 429);
  }

  const valid = reports.flatMap((report) => {
    const code = normalizeCouponCode(report.code);
    const result = report.result === "success" || report.result === "failure" ? report.result : null;
    if (!code || !result) return [];
    const savingCents = typeof report.savingCents === "number"
      ? Math.min(1_000_000, Math.max(0, Math.round(report.savingCents)))
      : null;
    return [{ code, result, savingCents, currency: safeCurrency(report.currency) }];
  });
  if (!valid.length) return json({ error: "no_valid_reports" }, 400);

  const merchantId = await ensureMerchant(env, domain);
  const statements: D1PreparedStatement[] = [];
  for (const report of valid) {
    statements.push(
      env.DB.prepare(`
        INSERT INTO coupons(merchant_id, code, source_type)
        VALUES (?, ?, 'community')
        ON CONFLICT(merchant_id, code) DO UPDATE SET last_seen = CURRENT_TIMESTAMP
      `).bind(merchantId, report.code),
      env.DB.prepare(`
        INSERT INTO reports(coupon_id, reporter_hash, report_day, result, saving_cents, currency)
        SELECT id, ?, date('now'), ?, ?, ? FROM coupons WHERE merchant_id = ? AND code = ?
        ON CONFLICT(coupon_id, reporter_hash, report_day) DO UPDATE SET
          result = excluded.result,
          saving_cents = excluded.saving_cents,
          currency = excluded.currency,
          created_at = CURRENT_TIMESTAMP
      `).bind(hash, report.result, report.savingCents, report.currency, merchantId, report.code)
    );
  }
  await env.DB.batch(statements);
  return json({ accepted: valid.length }, 202);
}

async function postDiscover(request: Request, env: Env): Promise<Response> {
  const body = await bodyJson(request);
  if (!body) return json({ error: "invalid_body" }, 400);
  const domain = normalizeDomain(body.domain);
  const hash = await reporterHash(request, body.anonymousId, env);
  const codes = Array.isArray(body.codes)
    ? [...new Set(body.codes.map(normalizeCouponCode).filter((code): code is string => Boolean(code)))].slice(0, 20)
    : [];
  if (!domain || !hash || !codes.length) return json({ error: "invalid_discovery" }, 400);
  const merchantId = await ensureMerchant(env, domain);
  await env.DB.batch(codes.map((code) => env.DB.prepare(`
    INSERT INTO coupons(merchant_id, code, source_type)
    VALUES (?, ?, 'page')
    ON CONFLICT(merchant_id, code) DO UPDATE SET last_seen = CURRENT_TIMESTAMP
  `).bind(merchantId, code)));
  return json({ accepted: codes.length }, 202);
}

async function adminModerate(request: Request, env: Env): Promise<Response> {
  if (!env.ADMIN_TOKEN || request.headers.get("Authorization") !== `Bearer ${env.ADMIN_TOKEN}`) {
    return json({ error: "unauthorized" }, 401);
  }
  const body = await bodyJson(request);
  const domain = normalizeDomain(body?.domain);
  const code = normalizeCouponCode(body?.code);
  const status = body?.status === "active" || body?.status === "blocked" || body?.status === "expired"
    ? body.status
    : null;
  if (!domain || !code || !status) return json({ error: "invalid_moderation" }, 400);
  const result = await env.DB.prepare(`
    UPDATE coupons SET status = ?
    WHERE code = ? AND merchant_id = (SELECT id FROM merchants WHERE domain = ?)
  `).bind(status, code, domain).run();
  return json({ updated: result.meta.changes });
}

function isAdmin(request: Request, env: Env): boolean {
  return Boolean(env.ADMIN_TOKEN) &&
    request.headers.get("Authorization") === `Bearer ${env.ADMIN_TOKEN}`;
}

async function adminImport(request: Request, env: Env): Promise<Response> {
  if (!isAdmin(request, env)) return json({ error: "unauthorized" }, 401);
  const body = await bodyJson(request);
  const sourceInput = body?.source;
  const source = sourceInput && typeof sourceInput === "object" && !Array.isArray(sourceInput)
    ? sourceInput as Record<string, unknown>
    : null;
  const sourceName = typeof source?.name === "string" ? source.name.trim().slice(0, 120) : "";
  const sourceUrl = typeof source?.url === "string" ? source.url.trim().slice(0, 500) : "";
  const sourceType = source?.type === "merchant" ? "merchant" : "manual_import";
  const licenseNote = typeof source?.licenseNote === "string" ? source.licenseNote.trim().slice(0, 500) : null;
  try {
    const parsedUrl = new URL(sourceUrl);
    if (!["http:", "https:"].includes(parsedUrl.protocol)) throw new Error("bad protocol");
  } catch {
    return json({ error: "invalid_source" }, 400);
  }
  if (!sourceName) return json({ error: "invalid_source" }, 400);

  const rawCoupons = Array.isArray(body?.coupons) ? body.coupons.slice(0, 100) : [];
  const coupons = rawCoupons.flatMap((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return [];
    const row = item as Record<string, unknown>;
    const domain = normalizeDomain(row.domain);
    const code = normalizeCouponCode(row.code);
    if (!domain || !code) return [];
    const terms = typeof row.terms === "string" ? row.terms.trim().slice(0, 500) : null;
    const expiresAt = typeof row.expiresAt === "string" && !Number.isNaN(Date.parse(row.expiresAt))
      ? new Date(row.expiresAt).toISOString()
      : null;
    return [{ domain, code, terms, expiresAt }];
  });
  if (!coupons.length) return json({ error: "no_valid_coupons" }, 400);

  await env.DB.prepare(`
    INSERT INTO sources(name, source_url, source_type, license_note, last_checked_at)
    VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(source_url) DO UPDATE SET
      name = excluded.name,
      license_note = excluded.license_note,
      last_checked_at = CURRENT_TIMESTAMP,
      enabled = 1
  `).bind(sourceName, sourceUrl, sourceType, licenseNote).run();
  const sourceRow = await env.DB.prepare("SELECT id FROM sources WHERE source_url = ?")
    .bind(sourceUrl)
    .first<{ id: number }>();
  if (!sourceRow) throw new Error("source_creation_failed");

  let imported = 0;
  for (const coupon of coupons) {
    const merchantId = await ensureMerchant(env, coupon.domain);
    await env.DB.prepare(`
      INSERT INTO coupons(merchant_id, code, source_type, source_id, terms, expires_at)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(merchant_id, code) DO UPDATE SET
        source_type = excluded.source_type,
        source_id = excluded.source_id,
        terms = COALESCE(excluded.terms, coupons.terms),
        expires_at = COALESCE(excluded.expires_at, coupons.expires_at),
        status = 'active',
        last_seen = CURRENT_TIMESTAMP
    `).bind(
      merchantId,
      coupon.code,
      sourceType === "merchant" ? "merchant" : "admin",
      sourceRow.id,
      coupon.terms,
      coupon.expiresAt
    ).run();
    imported += 1;
  }
  return json({ imported, sourceId: sourceRow.id }, 202);
}

async function adminStats(request: Request, env: Env): Promise<Response> {
  if (!isAdmin(request, env)) return json({ error: "unauthorized" }, 401);
  const [merchants, coupons, reports, verified] = await env.DB.batch([
    env.DB.prepare("SELECT COUNT(*) AS count FROM merchants"),
    env.DB.prepare("SELECT COUNT(*) AS count FROM coupons WHERE status = 'active'"),
    env.DB.prepare("SELECT COUNT(*) AS count FROM reports"),
    env.DB.prepare(`
      SELECT COUNT(*) AS count FROM (
        SELECT coupon_id FROM reports
        GROUP BY coupon_id
        HAVING SUM(CASE WHEN result = 'success' THEN 1 ELSE 0 END) >= 3
          AND COUNT(DISTINCT reporter_hash) >= 3
      )
    `)
  ]);
  const count = (result: D1Result) => Number((result.results[0] as { count?: number } | undefined)?.count ?? 0);
  return json({
    merchants: count(merchants),
    activeCoupons: count(coupons),
    reports: count(reports),
    verifiedCoupons: count(verified)
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS_HEADERS });
    const url = new URL(request.url);
    try {
      if (request.method === "GET" && url.pathname === "/v1/health") {
        return json({ ok: true, version: env.API_VERSION, service: "codeclair-community" });
      }
      if (request.method === "GET" && url.pathname === "/v1/coupons") return getCoupons(request, env);
      if (request.method === "POST" && url.pathname === "/v1/reports") return postReports(request, env);
      if (request.method === "POST" && url.pathname === "/v1/discover") return postDiscover(request, env);
      if (request.method === "PATCH" && url.pathname === "/v1/admin/coupon") return adminModerate(request, env);
      if (request.method === "POST" && url.pathname === "/v1/admin/import") return adminImport(request, env);
      if (request.method === "GET" && url.pathname === "/v1/admin/stats") return adminStats(request, env);
      return json({ error: "not_found" }, 404);
    } catch (error) {
      console.error("CodeClair API error", error);
      return json({ error: "internal_error" }, 500);
    }
  }
} satisfies ExportedHandler<Env>;
