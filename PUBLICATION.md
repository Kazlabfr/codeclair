# Publication de CodeClair — dossier complet

Trois chantiers, dans l'ordre. Les étapes marquées **[TOI]** nécessitent ton
authentification personnelle : je ne peux pas les faire à ta place.

---

## 1. Dépôt GitHub + site (DÉJÀ PRÉPARÉ)

Le dépôt git est prêt localement : commit fait, remote configuré vers
`https://github.com/Kazlabfr/codeclair.git`, site dans `docs/`, secrets exclus.

1. **[TOI]** Sur https://github.com/new : nom `codeclair`, visibilité
   **Public**, ne coche RIEN (ni README ni licence) → « Create repository ».
2. **[TOI]** Dans le Terminal :

```bash
cd ~/Downloads/CodeClair-v0.3.0-complet
git push -u origin main
```

   (GitHub te demandera de t'authentifier — suis ce qu'il propose.)
3. **[TOI]** Sur le dépôt → Settings → Pages → Source « Deploy from a
   branch » → branche `main`, dossier `/docs` → Save.
4. Le site sera à **https://kazlabfr.github.io/codeclair/** et la politique de
   confidentialité à **https://kazlabfr.github.io/codeclair/confidentialite.html**
   — c'est cette dernière adresse qu'exige le Web Store.

---

## 2. Chrome Web Store

Paquet prêt : `codeclair-webstore-0.3.0.zip` (contenu de `dist/`, vérifié sans
tracker ni accès permanent).

### Étapes

1. **[TOI]** https://chromewebstore.google.com/devconsole → connexion Google →
   frais d'inscription unique **5 $** (carte bancaire).
2. « + Nouvel élément » → téléverse `codeclair-webstore-0.3.0.zip`.
3. Remplis la fiche avec les textes ci-dessous.
4. Captures d'écran : 1280×800, entre 1 et 5. Prends le popup ouvert sur un
   panier (comme tes captures Fnac/SonoVente). Je peux te les cadrer si tu me
   les envoies.
5. Soumets pour examen. Délai habituel : quelques jours. Les extensions
   « codes promo » sont examinées de près : les justifications ci-dessous sont
   rédigées pour répondre à leurs critères.

### Fiche — textes prêts à coller

**Titre** : CodeClair — Testeur de codes promo

**Résumé (132 car. max)** :
Teste les codes promo directement dans votre panier. Sans pistage, sans
affiliation cachée, open source.

**Description** :

CodeClair trouve et teste des codes promo directement dans votre panier, puis
applique automatiquement le meilleur.

CE QUE FAIT CODECLAIR
• Détecte le champ « code promo » et le bouton d'application de la boutique
• Teste les codes un par un et mesure la vraie différence sur le total
• Réapplique automatiquement le meilleur code trouvé
• Propose les codes d'une base communautaire transparente : les codes qui
  marchent montent, les codes morts disparaissent
• Vous laisse ajouter vos propres codes, ponctuels ou permanents

CE QUE CODECLAIR NE FAIT JAMAIS
• Aucun accès permanent à votre navigation : l'extension n'agit que sur
  l'onglet actif, quand vous l'ouvrez
• Aucun tracker, aucune statistique d'audience
• Aucun lien ou cookie d'affiliation injecté — aucune commission détournée
• Aucune revente de données ; seul le domaine de la boutique (ex. nike.com)
  est envoyé pour chercher des codes — désactivable à tout moment

VIE PRIVÉE PAR CONSTRUCTION
Trois permissions seulement (onglet actif, injection du testeur, stockage
local). Contribution communautaire anonyme et désactivée par défaut. Code
source ouvert sous licence MIT.

Projet jeune et honnête : la couverture grandit avec la communauté, et le
résultat est toujours vérifié sur le total réel — jamais de fausse promesse.

**Catégorie** : Shopping

**Langue** : Français

### Justification des permissions (formulaire « Privacy practices »)

- **activeTab** : « L'extension n'agit que lorsque l'utilisateur clique sur son
  icône, afin d'analyser la page panier de l'onglet actif (champ code promo,
  total). Aucun accès permanent aux sites n'est demandé. »
- **scripting** : « Injecte le moteur de test de codes dans l'onglet actif, à
  la demande de l'utilisateur, pour appliquer les codes dans le champ promo et
  lire le total affiché. »
- **storage** : « Conserve localement les réglages de l'utilisateur, ses codes
  personnels et son historique des 50 derniers tests. »
- **optional_host_permissions** : « Demandée uniquement si l'utilisateur active
  la recherche communautaire, pour le seul domaine de son serveur
  communautaire. »
- **Usage de données** : cocher « ne vend pas de données », « ne les utilise
  pas à des fins étrangères à la fonction principale », « pas de données
  personnelles collectées ».
- **URL de la politique de confidentialité** : l'adresse GitHub Pages de
  l'étape 1 (`.../confidentialite.html`).

### Note « single purpose » (si demandée)

« CodeClair a une fonction unique : trouver et tester des codes de réduction
sur la page panier ouverte par l'utilisateur. »

---

## 3. Awin (éditeur) — après le lancement

1. **[TOI]** https://www.awin.com → « Publishers » → inscription (gratuite,
   caution d'environ 1 € remboursable).
2. Type d'espace : « Technologie / extension navigateur ». URL : ton site
   GitHub Pages. Description honnête : « Extension navigateur open source qui
   teste des codes promo publics dans le panier de l'utilisateur, sans
   injection de liens d'affiliation à son insu. »
3. Une fois approuvé : demande l'accès aux annonceurs FR (beaucoup
   auto-approuvent les nouveaux éditeurs).
4. Dis-moi quand ton compte est actif : je te construis le script d'import
   automatique depuis leur API Promotions vers ton serveur (`/v1/admin/import`,
   source `merchant`, rang de confiance maximal).

---

## Ce qu'il te reste à faire, en résumé

| # | Action | Où |
|---|--------|-----|
| 1 | Créer le dépôt GitHub + activer Pages | github.com |
| 2 | `git push` du dossier `site/` | Terminal |
| 3 | Payer les 5 $ développeur | Chrome Web Store |
| 4 | Téléverser le zip + coller les textes | Chrome Web Store |
| 5 | 1 à 5 captures d'écran 1280×800 | — |
| 6 | (Plus tard) Inscription Awin | awin.com |

Installe l'extension « Claude pour Chrome » si tu veux que je remplisse les
formulaires du Web Store à ta place dans ton navigateur connecté (je ne
toucherai jamais aux mots de passe ni au paiement).
