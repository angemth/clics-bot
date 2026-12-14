# Clics GetMySocial dans Discord

Poste chaque jour dans un salon les visites de toute la team (un nom par ligne, classé, avec le total).
- "Visites" = gens arrivés sur le lien. "Av. clics" = visites où la personne a cliqué un bouton.

## Version simple (webhook, sans bot)
1. Dans Discord : paramètres du salon > Intégrations > Webhooks > Nouveau webhook > Copier l'URL.
2. `npm install`, copie `.env.example` en `.env`, remplis DISCORD_WEBHOOK_URL et GMS_TOKEN.
3. `npm run now` pour tester (poste tout de suite), puis `npm start` pour le récap automatique de 00h05.
Sur Railway : mêmes variables (DISCORD_WEBHOOK_URL, GMS_TOKEN, GMS_TEAM_ID).

## Version avec commande /clics (bot)
Remplis aussi DISCORD_TOKEN, CLIENT_ID, GUILD_ID, CHANNEL_ID, puis `npm run bot`.
