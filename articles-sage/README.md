# Articles Sage · Magiscom Tech

Site statique (Cloudflare Worker `magiscom-articles-sage`, assets seulement) : la bibliothèque des articles Sage du jour.

- Contenu : `public/index.html`, `public/data/index.json` (liste des jours), `public/data/AAAA-MM-JJ.json` (un article Sage par jour), `public/img/` (cover 1200×630 et carré 1080×1080).
- Déploiement : Workers Builds sur ce dépôt, dossier racine `articles-sage`, commande `npx wrangler deploy`, à chaque push sur la branche suivie.
- Chaque matin, la tâche planifiée écrit l'article dans l'artifact Claude puis copie les mêmes fichiers ici et pousse.
- Sage uniquement : aucun contenu sur un autre éditeur.
