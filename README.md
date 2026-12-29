# 🐺 Loup Garou — Résidence LEONE

Le jeu du Loup Garou en ligne, **sur le téléphone de chacun**, autour de la même table.

**Jouer :** https://jk-asfc.github.io/loup-garou/ · **Site de la résidence :** https://jk-asfc.github.io/portfolio/

## Comment ça marche

1. **Créer une partie** : l'hôte obtient un code de 4 lettres (à partager par lien, QR code ou à voix haute).
2. **Salle d'attente** : chat, réactions emoji sur les messages, émojis qui s'envolent sur tous les écrans.
3. **Réglages de l'hôte** : composition automatique selon le nombre de joueurs (ou à la main), narrateur, voix du conteur, rôles dévoilés à la mort, élection du maire, durées (nuit, débat, vote, élection du maire). Les joueurs lisent en dessous **les cartes de la partie**, avec leurs explications.
4. **Distribution** : chacun retourne sa carte en secret, lit l'explication de son rôle, puis valide.
5. **La nuit** : tout le monde ferme les yeux. Le téléphone **vibre** quand ton rôle est appelé (3 longues vibrations) ; le village qui s'endort / se réveille fait vibrer tous les téléphones. L'iPhone ne vibre pas depuis un site : son écran s'éclaire à la place. Pour les **amoureux** (et les joueurs charmés), tout le monde regarde son téléphone en même temps : chacun a le même écran fermé et pose le doigt dessus pour lire son secret.
6. **Le jour** : annonce des morts, débat, vote sur le téléphone (votes visibles ; la voix du maire compte une fois, et double seulement en cas d'égalité).

### Mode narrateur
Un joueur peut être **narrateur** : il ne joue pas, voit tous les rôles et toutes les actions de la nuit en direct, a le texte à lire à voix haute, et fait avancer la partie avec le bouton **Suivant**.
Sans narrateur, l'appli raconte toute seule (voix de synthèse sur le téléphone de l'hôte, ou sur tous).

Il peut aussi annuler la dernière étape, passer en **vue réduite** pour raconter debout, donner la parole, et consulter un journal privé des pouvoirs utilisés. Si un rôle n'a pas encore choisi, le jeu l'avertit avant de passer.

### Rôles
Loup-garou · Loup solitaire · Villageois · Voyante · Sorcière · Chasseur · Cupidon · Petite fille · Garde · Ancien · Idiot du village · Corbeau · Renard · Deux sœurs · Trois frères · Enfant sauvage · Montreur d'ours · Joueur de flûte · Ange, et jusqu'à **4 rôles inventés** par l'hôte (camp, pouvoir de nuit, pouvoir permanent).

### Si un téléphone lâche
- **L'hôte ferme sa page** : au bout d'une vingtaine de secondes, un autre téléphone reprend la partie là où elle en était (le narrateur en priorité). L'hôte peut aussi la **confier** à quelqu'un. S'il revient, il redevient simple joueur.
- **Un joueur disparaît** : le jeu agit à sa place pour ne pas bloquer. L'hôte ou le narrateur peut le remplacer par un spectateur ou le retirer.
- **Pas d'Internet** : « Un seul téléphone » se joue en se passant l'appareil. Il faut avoir ouvert le site une fois en ligne. Dans ce mode, il n'y a pas de petite fille, le vote se fait à main levée, et la sorcière décide sans savoir qui est attaqué.

### Réglages en plus (salle d'attente, « Pour aller plus loin »)
Partie courte · âge des joueurs et histoire (village, colo, château, bateau, station spatiale, école) · textes doux · textes personnels · second tour · vote secret · tour de parole · événements du village · métiers · ne pas redonner le même rôle · nuit silencieuse · même écran de nuit pour tous et fausse action · table ronde aux places réelles · rôles inventés · plusieurs villages (30 joueurs par village, 90 dans la salle).

Les histoires complètes existent en français et en anglais ; les autres langues gardent la narration du village.

### Écran commun et impression
- **Un PC présente et raconte** : « Présenter sur ce PC » crée la partie sur l'ordinateur, qui ne joue pas. Il affiche le code, puis les pseudos et les avatars, le rôle des joueurs éliminés ou révélés, et les votes en direct, enchaîne les étapes et raconte avec la voix automatique ; tout le monde joue sur son téléphone. Garder la page ouverte. Le même choix existe dans la salle d'attente (« Cet appareil présente et raconte »).
- **Écran de télé** : `?tv=CODE` montre le village sans aucun secret, avec le son si on le souhaite.
- **Imprimer** : cartes à découper, aide des rôles et feuille du narrateur.

### Liens depuis un autre site (LEONE)
| Paramètre | Effet |
|---|---|
| `joueurs=Ana,Bob` | prénoms de la soirée (encodés un par un, 20 caractères et 40 joueurs au plus), repris sur un seul téléphone ou affichés comme liste d'attente |
| `retour=leone` | bouton de retour vers la soirée LEONE |
| `soiree=ID` | soirée programmée : le code de la partie est calculé à partir de l'identifiant (lettres, chiffres, `-`, `_`) |
| `titre=…`, `heure=…` | nom de la soirée et heure ISO avec fuseau ; la partie s'ouvre à l'heure si la page de l'organisateur reste ouverte |

Les illustrations des cartes sont **originales** (SVG dessinés pour ce projet, dans `js/roles.js`).

### Langues
6 langues : français, anglais, espagnol, portugais, italien et allemand. Si la langue choisie sur le site LEONE en fait partie, elle est reprise automatiquement (sinon : langue du téléphone, puis français).

## Technique

- Site **statique** (GitHub Pages), HTML/CSS/JS sans framework ni dépendance.
- Temps réel : **Supabase Realtime** (projet « leone ») en WebSocket, sans SDK. Aucune table : la partie vit sur le téléphone de l'hôte, qui fait autorité et diffuse l'état.
- Les infos secrètes (rôle, actions de nuit, chat de la meute) sont **chiffrées de bout en bout** entre chaque joueur et l'hôte (ECDH P-256 + AES-GCM) : impossible de lire les rôles des autres en espionnant le réseau.
- Messages de l'hôte **signés** (ECDSA), actions anonymes de taille fixe et messages-leurres la nuit : voir [SECURITE.md](SECURITE.md).
- Sons et ambiances **synthétisés** en Web Audio (vent, grillons, chouette, hurlements, cloche, battements de cœur…) — aucun fichier audio.
- Vibrations : API Vibration (Android). Sur iPhone, Safari ne vibre pas : la voix du conteur appelle les rôles.
- L'écran reste allumé pendant la partie (Wake Lock). Recharger la page reconnecte automatiquement, y compris l'hôte (état sauvegardé).

| Fichier | Rôle |
|---|---|
| `js/engine.js` | Moteur de jeu (règles, étapes, votes, victoire) — testable avec Node |
| `js/session.js` | Hôte / joueur : synchronisation et actions |
| `js/net.js` | Client Realtime + chiffrement |
| `js/app.js` | Interface |
| `js/audio.js` | Sons, ambiances, voix, vibrations |
| `js/roles.js` | Illustrations des cartes |
| `js/i18n.js`, `js/texts.js`, `js/lang/*.js` | Traductions |
| `js/story.js` | Histoires et variantes du narrateur |
| `js/extra.js` | Panneaux : table ronde, carte des votes, carnet, aide, télé, réglages avancés |
| `js/local.js` | Partie sur un seul téléphone |
| `js/print.js` | Cartes et feuilles à imprimer |
| `sw.js` | Copie du site pour jouer hors connexion (changer `CACHE` à chaque nouveau fichier) |

### Tests

```bash
node test/simulate.js 500   # 500 parties aléatoires de 3 à 20 joueurs
node test/i18n-check.js     # toutes les clés de traduction présentes
node test/rules.js          # règles des rôles et des options
node test/security.js       # contrôles de sécurité du moteur
node test/vault.js          # partage et reprise de la clé de secours
node test/browser.js        # parties complètes dans Chromium (Playwright), faux serveur temps réel
```

Pour essayer à plusieurs sur un seul ordinateur, ouvre plusieurs onglets avec `?profil=a`, `?profil=b`… (un joueur différent par onglet).
