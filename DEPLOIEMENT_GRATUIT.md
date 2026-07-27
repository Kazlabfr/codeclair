# Déployer gratuitement la communauté CodeClair

Le serveur communautaire utilise Cloudflare Workers et D1. L’offre gratuite actuelle suffit pour démarrer : jusqu’à 100 000 requêtes Worker par jour et une base D1 gratuite dans les limites publiées par Cloudflare.

## 1. Préparer le compte

Crée un compte gratuit sur Cloudflare, puis place-toi dans le dossier `CodeClair` :

```bash
npx wrangler login
```

Une page Cloudflare s’ouvre afin d’autoriser Wrangler. Aucun mot de passe Cloudflare ne doit être placé dans le projet.

## 2. Créer la base

```bash
npx wrangler d1 create codeclair-community
```

La commande affiche un `database_id`. Copie-le dans :

```text
community-server/wrangler.toml
```

à la place de :

```text
REMPLACER_APRES_CREATION_D1
```

## 3. Créer les tables

```bash
npx wrangler d1 migrations apply codeclair-community \
  --remote \
  --config community-server/wrangler.toml
```

## 4. Créer les secrets

Choisis deux longues valeurs aléatoires différentes. Wrangler les demande dans le terminal et ne les écrit pas dans les fichiers :

```bash
npx wrangler secret put REPORT_SALT \
  --config community-server/wrangler.toml

npx wrangler secret put ADMIN_TOKEN \
  --config community-server/wrangler.toml
```

- `REPORT_SALT` rend les identifiants communautaires non réversibles.
- `ADMIN_TOKEN` protège l’importation et la modération.

## 5. Déployer

```bash
npx wrangler deploy --config community-server/wrangler.toml
```

Cloudflare retourne une adresse semblable à :

```text
https://codeclair-community.nom-du-compte.workers.dev
```

Teste-la :

```text
https://codeclair-community.nom-du-compte.workers.dev/v1/health
```

La réponse doit contenir `"ok": true`.

## 6. Connecter Brave ou Chrome

1. Ouvre les réglages de CodeClair.
2. Active **Rechercher dans la communauté**.
3. Colle l’adresse `workers.dev`.
4. Active ou non **Contribuer anonymement**.
5. Clique sur **Enregistrer** et accepte l’accès à ce domaine précis.

## Ajouter des codes déjà connus

Le modèle se trouve dans :

```text
community-server/examples/import-example.json
```

Après l’avoir copié et rempli avec une source autorisée :

```bash
node community-server/scripts/import-coupons.mjs \
  mon-import.json \
  https://codeclair-community.nom-du-compte.workers.dev \
  VOTRE_ADMIN_TOKEN
```

L’import conserve la provenance, les conditions et l’échéance. Un code importé est proposé immédiatement, puis son rang évolue selon les résultats réellement observés.

## Import massif gratuit depuis Kindred

Le jeu [Kindred E-commerce Merchant Deals Dataset](https://github.com/kindred-app/kindred-ecommerce-merchant-deals-dataset)
est publié sous licence CC BY 4.0. Il contient environ 90 000 marchands et plusieurs
millions d’offres. Attention : toutes les offres ne contiennent pas un code.

Télécharge les deux fichiers JSONL avec Git LFS :

```bash
git lfs install
git clone --depth 1 \
  https://github.com/kindred-app/kindred-ecommerce-merchant-deals-dataset.git \
  kindred-dataset
```

Prévisualise d’abord les codes français réellement détectés :

```bash
npm run community:import:kindred -- \
  --brands kindred-dataset/data/jsonl/brands.jsonl \
  --offers kindred-dataset/data/jsonl/offers.jsonl \
  --countries FR \
  --dry-run \
  --output kindred-codes-fr.jsonl
```

Puis importe-les :

```bash
npm run community:import:kindred -- \
  --brands kindred-dataset/data/jsonl/brands.jsonl \
  --offers kindred-dataset/data/jsonl/offers.jsonl \
  --countries FR \
  --api https://codeclair-community.nom-du-compte.workers.dev \
  --token VOTRE_ADMIN_TOKEN
```

Le filtre `FR` désigne le pays de validité, pas l’extension du site : une offre
française pour `temu.com`, `shein.com` ou `nike.com` est donc bien incluse.
L’import lit les fichiers ligne par ligne, relie les offres aux domaines, écarte
les domaines de redirection d’affiliation, déduplique
et n’accepte un code que s’il suit une mention explicite (« code promo », « use
code », etc.) ou un paramètre d’URL non ambigu. La provenance et la licence sont
enregistrées automatiquement.

## Vérifier les statistiques

```bash
curl \
  -H "Authorization: Bearer VOTRE_ADMIN_TOKEN" \
  https://codeclair-community.nom-du-compte.workers.dev/v1/admin/stats
```

Les compteurs disponibles sont : boutiques, codes actifs, tests reçus et codes vérifiés.
