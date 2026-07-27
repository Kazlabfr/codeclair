#!/usr/bin/env bash
# Déploiement complet du serveur communautaire CodeClair (Cloudflare Workers + D1).
# Prérequis : Node.js installé, puis `npx wrangler login` exécuté une fois.
# Usage : ./deploy.sh
set -euo pipefail
cd "$(dirname "$0")"

CONFIG="community-server/wrangler.toml"
DB_NAME="codeclair-community"

echo "==> Vérification de l'authentification Cloudflare…"
if ! npx wrangler whoami >/dev/null 2>&1; then
  echo "Non authentifié. Lance d'abord : npx wrangler login"
  exit 1
fi

echo "==> Base D1 « $DB_NAME »…"
if grep -q "REMPLACER_APRES_CREATION_D1" "$CONFIG"; then
  # Créer la base si elle n'existe pas encore, sinon récupérer son id.
  DB_ID=$(npx wrangler d1 list --json | node -e "
    let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{
      const db=JSON.parse(s).find(d=>d.name==='$DB_NAME');
      if(db) process.stdout.write(db.uuid);
    })")
  if [ -z "$DB_ID" ]; then
    npx wrangler d1 create "$DB_NAME" >/dev/null
    DB_ID=$(npx wrangler d1 list --json | node -e "
      let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{
        process.stdout.write(JSON.parse(s).find(d=>d.name==='$DB_NAME').uuid);
      })")
  fi
  [ -n "$DB_ID" ] || { echo "Impossible d'obtenir le database_id."; exit 1; }
  sed -i.bak "s/REMPLACER_APRES_CREATION_D1/$DB_ID/" "$CONFIG" && rm -f "$CONFIG.bak"
  echo "    database_id intégré : $DB_ID"
else
  echo "    database_id déjà présent, étape ignorée."
fi

echo "==> Migrations (tables) sur la base distante…"
npx wrangler d1 migrations apply "$DB_NAME" --remote --config "$CONFIG"

echo "==> Secrets…"
EXISTING=$(npx wrangler secret list --config "$CONFIG" 2>/dev/null || echo "[]")
gen() { node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"; }
if ! echo "$EXISTING" | grep -q REPORT_SALT; then
  gen | npx wrangler secret put REPORT_SALT --config "$CONFIG"
  echo "    REPORT_SALT généré (aléatoire, non conservé)."
fi
if ! echo "$EXISTING" | grep -q ADMIN_TOKEN; then
  ADMIN_TOKEN=$(gen)
  printf '%s' "$ADMIN_TOKEN" | npx wrangler secret put ADMIN_TOKEN --config "$CONFIG"
  echo "    ADMIN_TOKEN généré. NOTE-LE MAINTENANT (nécessaire pour les imports) :"
  echo "    $ADMIN_TOKEN"
fi

echo "==> Déploiement du Worker…"
npx wrangler deploy --config "$CONFIG"

echo "==> Test de santé…"
URL=$(npx wrangler deployments list --config "$CONFIG" 2>/dev/null | grep -o 'https://[^ ]*workers.dev' | head -1 || true)
if [ -n "$URL" ]; then
  curl -fsS "$URL/v1/health" && echo && echo "==> OK : $URL"
else
  echo "Déployé. Récupère l'URL workers.dev affichée ci-dessus et teste /v1/health."
fi
