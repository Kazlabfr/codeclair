# Installer CodeClair dans Brave ou Chrome

## Installation rapide

1. Décompresse l’archive `CodeClair.zip`.
2. Ouvre `brave://extensions` dans Brave ou `chrome://extensions` dans Chrome.
3. Active **Mode développeur** en haut à droite.
4. Clique sur **Charger l’extension non empaquetée**.
5. Sélectionne uniquement le dossier `CodeClair/dist`.
6. Épingle CodeClair depuis le menu des extensions pour l’avoir près de la barre d’adresse.

La base communautaire nécessite ensuite l’adresse du serveur gratuit. Suis `DEPLOIEMENT_GRATUIT.md`, puis colle l’adresse `workers.dev` dans les réglages de l’extension.

## Premier essai

1. Ouvre le panier d’une boutique et affiche la zone **Code promo** si elle est repliée.
2. Clique sur CodeClair.
3. Ajoute tes propres codes si nécessaire.
4. Clique sur **Tester les codes**.
5. Vérifie visuellement le total avant toute validation de commande.

## Tester avec la boutique de démonstration

Depuis le dossier `CodeClair`, lance :

```bash
npx serve demo
```

Ouvre l’adresse indiquée par la commande, puis utilise l’extension. Les codes reconnus sont `KAZ20`, `WELCOME10` et `BIENVENUE10` ; `KAZ20` doit gagner.

## Important

- CodeClair ne passe jamais de commande : il agit uniquement sur le champ de réduction.
- Les boutiques ont toutes un fonctionnement différent. La V0.1 couvre les paniers classiques ; certains sites avec iframe de paiement, CAPTCHA ou rechargement complet peuvent nécessiter une adaptation.
- Aucun code promo trouvé sur Internet n’est garanti. Vérifie toujours le prix final affiché par le marchand.
