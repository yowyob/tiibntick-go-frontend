# Connexion unifiée Yowyob (SSO) — TiiBnTick Go

Contrat : `SSO-CONTRAT.md` (racine du monorepo) et guide public <https://auth-dev.yowyob.com/docs/sso>.
Standard OAuth 2.0 « code d'autorisation + PKCE » (RFC 6749 §4.1, RFC 7636, RFC 9700).

Ce front n'a plus à gérer lui-même le mot de passe, le code MFA, la vérification de l'e-mail ni le choix de l'espace :
les boutons **Se connecter avec Yowyob** et **Créer un compte** envoient la personne sur Yowyob One ID, qui la renvoie
ici, connectée.

## Ce qui a été ajouté

| Rôle | Fichier |
|---|---|
| Module du contrat (copie de `yowauth-sso.ts`, Node, sans dépendance) | `lib/server/sso/yowauth-sso.ts` |
| Configuration lue dans l'environnement, cookie du parcours, `next` sûr | `lib/server/sso/config.ts` |
| Appels serveur au Kernel (profil, rafraîchissement, révocation) | `lib/server/sso/kernel.ts` |
| Jetons + profil Kernel → session de l'interface | `lib/server/sso/session.ts` |
| Départ vers One ID (`GET`, simple lien `<a>`) | `app/api/auth/sso/start/route.ts` |
| Échange du code (`POST { code, state }`) | `app/api/auth/sso/callback/route.ts` |
| « Le SSO est-il configuré ? » (aucune valeur secrète) | `app/api/auth/sso/status/route.ts` |
| Adresse de retour = `YOWAUTH_REDIRECT_URI` | `app/auth/callback/page.tsx` |
| Écran de connexion | `components/auth/SsoLoginCard.tsx` (affiché par `/login`) |
| Création de compte | `/register` (lien `?prompt=create&role=…`) |
| Rafraîchissement / déconnexion d'une session SSO | `app/api/auth/refresh`, `app/api/auth/logout` (champ `via: 'sso'`) |

Tests : `tests/sso.test.ts` (parcours complet contre un faux Kernel et un faux Core : PKCE, state, cookie, échange du code,
session, rafraîchissement, déconnexion).

## Déroulé

1. `/login` (ou `/register`) → lien `GET /api/auth/sso/start[?prompt=create&role=client|freelancer&next=/chemin]`.
2. Le serveur fabrique `state` + vérificateur PKCE, les garde dans un cookie **HttpOnly, SameSite=Lax, 10 min** (Lax est
   nécessaire : le retour est une navigation venant d'un autre site) et redirige vers `YOWAUTH_URL/authorize`.
3. One ID gère mot de passe, MFA, vérification de l'e-mail, choix de l'espace et de l'organisation, puis renvoie sur
   `YOWAUTH_REDIRECT_URI?code=…&state=…`.
4. La page `/auth/callback` envoie `{code, state}` à `POST /api/auth/sso/callback`, qui échange le code au Kernel
   (`/oauth2/token`, `client_secret_post`) et rattache le profil métier (client / livreur) comme après l'ancienne connexion.
5. La session de l'interface est ouverte exactement comme avant (même stockage, mêmes en-têtes), avec `via: 'sso'`.

**Rôle voulu à l'inscription** : `/register` transmet `role` ; il voyage dans le cookie du parcours (jamais dans l'URL du
portail) et le profil métier est créé au retour. Sans rôle (simple connexion), la porte « Finaliser votre profil » propose le choix.

## Particularité : le jeton appartient à l'application cliente

Un jeton obtenu par SSO appartient à `KERNEL_CLIENT_ID` : **seule cette application** peut le rafraîchir
(`POST {KERNEL}/api/auth/refresh`) ou le révoquer (`POST {KERNEL}/api/auth/logout`). Ces appels ne passent donc pas par la
passerelle du Core (client « plateforme » `go_freelancer-…`), que le Kernel refuse pour ces jetons. Le navigateur envoie
`via: 'sso'` à `/api/auth/refresh` et `/api/auth/logout` pour router vers le Kernel.

Les appels métier au Core ne changent pas : `Authorization: Bearer <jeton>`.

## Changer de compte (2026-12-21)

Bouton « Changer de compte » à côté de « Déconnexion » (menu latéral du `AppShell` et carte profil), visible pour une session
ouverte par SSO seulement.

1. `AuthContext.switchAccount()` révoque la session de ce compte au Kernel (meilleur effort, 3 s au plus) et efface la session locale ;
2. puis le navigateur va sur `/api/auth/sso/start?prompt=login` : un parcours neuf (PKCE, `state`) dont le portail redemande la
   connexion et **propose les comptes déjà utilisés sur l'appareil** ;
3. contrairement à « Déconnexion », la session du portail n'est **pas** fermée : c'est ce qui permet de retrouver ses autres comptes.

Aucune adresse n'est écrite dans le dépôt : le portail vient de `YOWAUTH_URL` (même configuration que la connexion). Hors SSO
(ancien formulaire), le bouton n'apparaît pas.

## Variables d'environnement (serveur uniquement, jamais `NEXT_PUBLIC_*`)

| Variable | Rôle |
|---|---|
| `YOWAUTH_URL` | Portail Yowyob One ID |
| `KERNEL_BASE_URL` | Kernel, lu côté serveur |
| `KERNEL_CLIENT_ID` / `KERNEL_CLIENT_API_KEY` | Application cliente **du Kernel** (pas le client « plateforme » du Core) |
| `YOWAUTH_REDIRECT_URI` | Adresse de retour, déclarée au Kernel, à l'identique |

Les cinq remplies : le SSO est actif et le formulaire de mot de passe est fermé. Une seule vide : l'ancien formulaire est
conservé (un avertissement est journalisé).

Valeurs :

| Environnement | `YOWAUTH_REDIRECT_URI` | Fichier |
|---|---|---|
| Local | `http://localhost:3020/auth/callback` (`npm run dev` écoute sur le port 3020) | `.env.local` (non versionné) |
| Production | `https://tiigo-dev.yowyob.com/auth/callback` | `secrets-plateformes/env-serveur-tiibntick-go-freelance-frontend.env` (à transmettre au devops) |

Portail et Kernel de **développement** (`auth-dev`, `kernel-core-dev`) : le Core en ligne vérifie les jetons de ce Kernel.

## À faire avant de livrer (administrateur plateforme)

Le Kernel ne dépose le code que sur une adresse **déclarée** pour l'application cliente. Sans cela, One ID affiche
« Cette application n'est pas correctement déclarée ».

```http
PUT https://kernel-core-dev.yowyob.com/api/client-applications/{clientApplicationId}/redirect-uris
Authorization: Bearer <jeton d'un administrateur plateforme>
X-Client-Id / X-Api-Key : ceux du portail d'administration
Content-Type: application/json

{ "redirectUris": [ <adresses déjà déclarées pour ce client>, "https://tiigo-dev.yowyob.com/auth/callback" ] }
```

- **`PUT` remplace la liste entière** : relire la liste actuelle du client avant d'ajouter la nouvelle, sinon les adresses
  des autres fronts qui partagent ce client (site vitrine, console d'administration) sont perdues.
- Une adresse par environnement : `https://tiigo-dev.yowyob.com/auth/callback` (production) et
  `http://localhost:3020/auth/callback` (local, `http` toléré pour `localhost`).
- Le client de production (`tibntick-backend`) et celui du développement local (`prod-platform-backend`) sont deux clients
  distincts : déclarer l'adresse correspondante sur chacun.

Ordre de mise en service : adresse déclarée → variables posées → déploiement du front. Ne pas livrer si One ID n'est pas joignable.

## Limites connues

- **Reprise de session en fenêtre réduite** (étape 10 du guide) : non mise en place. Le guide la réserve aux applications qui
  affichent un écran « session expirée » au-dessus du travail en cours ; ici, une session perdue renvoie vers `/login`.
- **Ancien portail** (`/auth/yowauth/callback`, `lib/yowauth.ts`) : conservé uniquement comme repli tant que le SSO n'est pas
  configuré. À supprimer une fois le SSO déployé et validé.
- Les pages `/forgot-password` et `/reset-password` ne sont plus proposées avec le SSO (One ID s'en charge).
- Les clients Kernel `tibntick-backend` / `prod-platform-backend` sont ceux du Core, déjà utilisés par la console
  d'administration : Go n'a pas encore de client Kernel dédié. Si l'équipe Kernel en crée un, remplacer `KERNEL_CLIENT_ID` /
  `KERNEL_CLIENT_API_KEY` et déclarer l'adresse sur ce client.

## Tester avant de livrer

| Scénario | Attendu |
|---|---|
| « Se connecter avec Yowyob », pas de session One ID | One ID affiche la connexion ; après MFA, retour sur Go, connecté |
| Déjà connecté sur une autre application Yowyob | Retour immédiat, connecté |
| « Créer un compte » avec un rôle choisi | Inscription sur One ID ; retour connecté, profil du rôle créé |
| Compte avec plusieurs organisations | Choix sur One ID ; la session porte l'organisation choisie |
| Actualiser `/auth/callback` après connexion | Message d'erreur propre (code déjà utilisé) |
| Déconnexion puis « Se connecter » | One ID redemande la connexion |
| Attendre l'expiration du jeton d'accès | Rafraîchissement transparent (par le Kernel) |
