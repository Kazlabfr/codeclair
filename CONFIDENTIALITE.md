# Confidentialité de CodeClair

## Mode local

Lorsque la communauté est désactivée, aucune donnée ne quitte le navigateur.

## Recherche communautaire

Lorsque la communauté est activée, CodeClair envoie uniquement le domaine de la boutique, par exemple `nike.com`, afin de demander les codes connus. L’URL complète, le contenu du panier, les produits, le total, l’adresse, l’identité et les moyens de paiement ne sont jamais envoyés.

## Contribution facultative

La contribution est désactivée par défaut. Si l’utilisateur l’active, CodeClair transmet :

- le domaine de la boutique ;
- le code testé ;
- le résultat `fonctionne` ou `refusé` ;
- l’économie constatée et la devise lorsqu’elles sont détectables.

Un identifiant aléatoire local est transformé côté serveur avec un secret et l’adresse réseau afin de limiter les abus. L’identifiant brut et l’adresse réseau brute ne sont pas enregistrés dans la base. Les rapports sont agrégés pour établir la fiabilité des codes.

## Absence de monétisation cachée

CodeClair V0.3 n’injecte aucun lien, cookie ou identifiant d’affiliation. Il n’altère pas l’origine de la navigation et ne revend aucune donnée.

## Suppression

L’utilisateur peut effacer son historique local depuis les réglages. Les rapports communautaires sont anonymisés et ne peuvent pas être rattachés à une personne identifiée.
