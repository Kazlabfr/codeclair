# CodeClair V0.3

CodeClair est une extension Chromium Manifest V3 qui trouve et teste des codes promo dans la page active. La V0.3 ajoute une alimentation massive depuis une source ouverte, avec extraction stricte et validation réelle.

## Fonctionnalités

- détection générique du champ promo et de son bouton d’application ;
- ouverture automatique de certaines zones « J’ai un code promo » ;
- lecture du total dans les formats français et internationaux ;
- test séquentiel de 40 codes maximum ;
- détection des économies et des messages de succès ou d’erreur ;
- remise en place automatique du meilleur code détecté ;
- garde-fous empêchant de cliquer sur un bouton de paiement ou de suppression d’article non identifié ;
- codes manuels, permanents, propres à une boutique et visibles sur la page ;
- historique local limité aux 50 derniers essais ;
- recherche communautaire par domaine uniquement ;
- contributions anonymes facultatives ;
- classement bayésien par réussite, récence, nombre de testeurs et économie ;
- disparition progressive des codes morts ;
- import de promotions autorisées avec provenance, conditions et échéance ;
- import en flux continu du jeu Kindred (CC BY 4.0), filtrable par pays ;
- exclusion des simples offres : seuls les codes explicitement indiqués sont importés ;
- liste locale de découverte priorisée, volontairement limitée pour éviter les blocages de panier ;
- limitation des contributions abusives et modération administrateur ;
- interface et réglages en français.

## Confidentialité

Le manifeste demande uniquement :

- `activeTab` : accès temporaire à la page lorsque l’utilisateur ouvre CodeClair ;
- `scripting` : injection du moteur de test dans cet onglet ;
- `storage` : réglages et historique locaux.

Il ne contient aucun `host_permissions` permanent ni outil analytique. L’accès au serveur communautaire est facultatif et demandé uniquement pour son domaine. Voir `CONFIDENTIALITE.md`.

## Développement

```bash
npm install
npm run check
```

Le dossier installable est généré dans `dist/`. Voir `INSTALLATION.md` pour l’installation dans Chrome.

Le déploiement gratuit du serveur est décrit dans `DEPLOIEMENT_GRATUIT.md`.

## Limites connues

Un moteur générique ne peut pas garantir la compatibilité avec tous les tunnels d’achat. Les champs contenus dans des iframes tierces, les CAPTCHA, certains Shadow DOM fermés et les formulaires qui rechargent entièrement la page peuvent interrompre le test. Le résultat doit toujours être vérifié avant paiement.

La couverture dépend des codes importés et des contributions. Aucun projet démarrant gratuitement ne peut égaler immédiatement les années de données d’un acteur établi ; CodeClair privilégie la provenance et les résultats réellement constatés.

## Licence

MIT — utilisation et modification autorisées, sans garantie.
