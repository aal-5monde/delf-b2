# delf-b2

Plateforme privée d'entraînement au DELF B2 (interface en arabe).

- Site statique servi par GitHub Pages.
- Le contenu (`data/vault.json`) et la configuration (`data/keys.json`) sont chiffrés en AES-256-GCM ; seule une personne disposant d'un compte peut les déchiffrer dans son navigateur.
- Comptes : `data/users.json` contient, pour chaque compte, la clé maître chiffrée par une clé dérivée du mot de passe (PBKDF2-SHA256). Les identifiants sont hachés.
- Gestion des comptes, de la clé Claude et du quota quotidien : page `admin.html` (compte administrateur).
- La progression de chaque utilisateur est enregistrée dans son navigateur (sauvegarde/restauration depuis les réglages).
