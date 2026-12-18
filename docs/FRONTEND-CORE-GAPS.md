# Écarts Frontend TiiBnTick Go ↔ Core TiiBnTick

> **2026-12-16 — L'écran `/admin` a été retiré de ce dépôt** : la plateforme d'administration de TiiBnTick vit désormais dans Entry. Les lignes ci-dessous qui parlent de l'écran admin Go (T14, I-05, C-03/C-04, F-09, F-11) sont conservées pour l'historique du Core, mais ne concernent plus ce frontend.

> **Mise à jour 2026-12-14** — ce recensement date du 2026-11. Depuis, le frontend a été aligné sur le Core
> (machine d'états de livraison, véhicule et capacité, choix payant avec séquestre, reversement des espèces, besoin Go
> et codes de remise, boîte de notifications, invitations, relais de destination, états du colis). Voir
> `docs/CORE-EVENTS-WIRING.md` et l'historique git de `feat/core-alignment-dec-2026`. Les sections ci-dessous
> ne sont pas réécrites.

Recensement établi le 2026-11-09 pour terminer **la connexion et la création de compte**, puis le reste.
Source de vérité côté Core : spec OpenAPI `https://tiibntick-core.yowyob.com/v3/api-docs/00-all` (842 chemins)
et la référence Kernel `tiibntick-core/docs/kernel-api`. Le dossier `tiibntick-platforms` est volontairement ignoré.

**Niveaux de preuve** : 🟢 vérifié en réel (appel authentifié avec un compte Kernel de test) · 🔵 vérifié sur la spec OpenAPI · ⚪ lu dans le code seulement · ❓ non vérifié.
**Priorités** : P0 bloque la connexion/inscription · P1 important · P2 plus tard.

---

## 0. Où on en est (déjà corrigé dans le code, non commité)

**Mise à jour 2026-11-10 — décision : la création de compte est déléguée au portail yowauth** (voir §0 bis).

| Sujet | État |
|---|---|
| MFA à la connexion (`CONFIRM_MFA`) | ✅ route `/api/auth/mfa-confirm` + `MfaCodeForm`, affiché seulement si le Kernel l'exige. Testé en réel. |
| Résolution du profil via `/api/v1/{freelancers,clients}/me` | ✅ testé en réel ; si aucun profil, `/connexion` propose d'en créer un |
| Création du profil freelancer (espace partagé) | ✅ fait en réel sur le compte de test (profil `4e7b8976-…`) |
| Tenant = claim `tid` du JWT | ✅ |
| Id livreur = id du **profil** (pas l'`actorId`) | ✅ corrigé après le test, **non re-testé** |
| `refreshUser` n'écrase plus la session avec des `null` | ✅ |
| Mot de passe oublié branché (`forgot-password`/`reset-password`) | ✅ code écrit, **non testé de bout en bout** |
| Erreurs 400 de création de profil non masquées | ✅ |
| Connexion avec « Espace partagé » présélectionné | ✅ |

### 0 bis. Mise à jour du 2026-11-10 (sans modification du Core)

| Sujet | État |
|---|---|
| **Création de compte déléguée à yowauth** | ✅ `/inscription` = choix du rôle (client / livreur) + bouton qui ouvre `https://yowauth.yowyob.com/login?mode=signup` en pop-up (repli : nouvel onglet), puis lien « me connecter ». Le portail gère formulaire, captcha, règles de mot de passe/username, vérification d'email. Pages 200 OK, portail `?mode=signup` 200 ; **flux complet non testé** (nécessite un vrai compte neuf + email). |
| Profil créé à la première connexion | ✅ le rôle choisi est gardé (`localStorage tnt.pendingRole`) ; si le compte n'a pas de profil à la connexion, il est créé automatiquement avec ce rôle (sinon écran de choix). |
| Mode « application enregistrée » (optionnel) | ✅ si `NEXT_PUBLIC_YOWAUTH_CLIENT_ID` est défini : `client_id`/`redirect_uri`/`state` passés au portail, retour sur `/auth/yowauth/callback` (vérifie `state`, **ignore le `code`**, prévient la fenêtre principale par `BroadcastChannel`, ferme la pop-up). **Inactif et non testé** tant que l'app n'est pas enregistrée chez Yowyob. |
| Code d'inscription maison supprimé | ✅ routes `register` et `discover-sign-up-contexts`, `register()`/`discoverSignUpContexts()`, `buildUsername`, `mapDiscoverSignUpContexts`, `createDeliveryPerson`, variable `TNT_SIGNUP_ORGANIZATION_CODE`. |
| Mot de passe oublié en 3 temps (F-08) | ✅ `forgot-password` → `password-reset/issue` (enchaîné s'il n'y a qu'un compte ; choix du compte sinon, route `/api/auth/password-reset-issue`) → `reset-password`. Réponse neutre testée (compte inconnu → `sent:true`) ; **envoi réel de l'email non testé**. |
| Garde « compte sans profil » (F-19) | ✅ `withAuth` affiche `MissingProfileGate` (créer profil livreur/client) au lieu d'appeler le Core avec des ids vides. |
| Profil livreur en attente (F-03, partiel) | ✅ bannière « en attente de validation » si `status=INACTIVE` ou `kycStatus=PENDING`. Écran de complétion (nom, CNI, véhicule) **non fait**. |
| Notifications temps réel (F-13) | ✅ flux SSE du **Core** (`/api/notifications/stream/{id profil}`) via `fetch` + en-tête `Authorization` (plus de JWT dans l'URL), reconnexion progressive ; stub local supprimé. Endpoint joignable (401 sans jeton) ; **événements jamais reçus** (le format réel d'événement est supposé `{announcementId}`). |
| Refresh proactif (F-07) | ✅ renouvellement 60 s avant l'expiration du JWT ; le refresh ne fabrique plus de session « CLIENT » vide. |

Fichiers ajoutés/modifiés : `lib/yowauth.ts`, `app/inscription/page.tsx`, `app/auth/yowauth/callback/page.tsx`, `app/connexion/page.tsx`, `app/mot-de-passe-oublie/page.tsx`, `app/api/auth/{forgot-password,password-reset-issue}`, `components/auth/MissingProfileGate.tsx`, `components/hoc/withAuth.tsx`, `components/freelancer/FreelancerStatusBanner.tsx`, `lib/authedEventStream.ts`, `app/freelancer/page.tsx`, `context/AuthContext.tsx`, `.env.example`.

### 0 ter. Mise à jour du 2026-11-10 (restructuration Go / Freelancer, sans modification du Core)

| Sujet | État |
|---|---|
| Accueils par rôle | ✅ `ClientHome` / `DriverHome` : deux cartes de mode (Go = prix fixe, Freelancer = devis), à-suivre, bandeau « créer l'autre profil ». |
| Double profil | ✅ session avec `profiles`, bascule + création du profil manquant (onglet **Paramètres → Mes profils**), dernier profil rouvert à la connexion. |
| `/go` fusionné dans `/user` | ✅ `/go` supprimé (c'était un doublon client). Onglet « Missions » renommé **Mes annonces** (avec choix du mode à la publication), onglet **Adresses** porté (conservé dans le navigateur, aucun endpoint Core). Les liens `/go` pointent vers `/user`. |
| Landings `/TiiBnTick-Go-Frontend` et `/TiiBnTick-Freelancer-landing` | ✅ supprimées ; le pied de page de la landing principale pointe vers « Devenir livreur ». |
| Anciens onglets « Augmenter votre profil » | ✅ supprimés (leur lien d'inscription `?step=2` n'existe plus) ; remplacés par Mes profils. |
| **Wallet masqué** (F-12) | ✅ onglet, menus, état, dialogue de retrait et chiffres factices (245 000 FCFA, 156 livraisons) retirés du dashboard livreur ; mentions marketing retirées. `services/walletService.ts` et `components/wallet/WalletInterface.tsx` conservés, **non utilisés**, pour la reconnexion future : vérifier d'abord le wallet du Core face à celui du Kernel (`/api/payments/wallets`). |
| Mode sombre | ✅ `app/dark-overrides.css` (couleurs Tailwind claires codées en dur). |

**Restent bloqués ou à faire** : enregistrement de l'app chez Yowyob (client_id + redirect_uri) et contrat d'échange du `code` (I-09) ; wallet (F-12, attend C-01) ; admin (F-11, attend C-02/C-03) ; nom/prénom du profil (F-04, la passerelle Core n'expose pas `PUT /api/actors/me/identity`) ; logout serveur (F-06, C-11) ; vérification des mappings (F-18) ; code mort Prisma (F-16) ; tests (F-10).

Fichiers de la première passe : `lib/auth-mapper.ts`, `lib/server/profile.ts` (nouveau), `app/api/auth/{login,select-context,register,ensure-profile,mfa-confirm,forgot-password,reset-password}`, `app/connexion`, `app/inscription`, `app/mot-de-passe-oublie`, `app/reinitialiser-mot-de-passe`, `components/auth/MfaCodeForm.tsx`, `context/AuthContext.tsx`, `services/authService.ts`.

---

## 1. Informations à obtenir de l'équipe Core / Kernel (bloquantes pour finir)

| ID | Question | Pourquoi | Prio |
|---|---|---|---|
| I-01 | ~~Code organisation d'inscription~~ **Caduc** : l'inscription est déléguée au portail yowauth (sans code d'organisation). | — | — |
| I-09 | **Enregistrer TiiBnTick Go sur le portail** (`client_id`, `redirect_uri` prod + `http://localhost:3000/auth/yowauth/callback`) et documenter le **contrat d'échange du `code`**. | Sans enregistrement, le portail répond `redirect_uri_not_allowed` : l'inscription fonctionne mais le retour automatique non. | P1 |
| I-02 | ~~Vérification email / captcha obligatoires ?~~ **Réponse apportée par le portail yowauth (§6)** : le captcha est exigé à l'inscription et le compte doit être vérifié par email avant la première connexion. Reste à confirmer que la passerelle Core `/api/v1/auth/*` applique les mêmes règles. | Le frontend ne gère ni l'un ni l'autre. | **P0** |
| I-03 | Le MFA est-il obligatoire pour tous les comptes ? Peut-on renvoyer un code sans 429 ? | Un compte de test l'a ; il n'existe pas d'endpoint « renvoyer le code » et le Kernel répond 429 si on relance `select-context` trop vite (🟢). | P1 |
| I-04 | Format du **lien de l'email de réinitialisation** (URL cible, nom du paramètre jeton) | La page `/reset-password` lit `?token=` ou `?resetToken=` ; sinon saisie manuelle. | P1 |
| I-05 | Compte `TNT_ADMIN` de test | Seul moyen de tester l'écran admin (`authorities` doit contenir `TNT_ADMIN`). Le compte actuel n'a que `ROLE_OWNER` et `adm:false`. | P1 |
| I-06 | `TNT_DEFAULT_SERVICE_ZONE_IDS` : quelles zones par défaut pour un livreur ? | `serviceZoneIds` est obligatoire dans `CreateFreelancerRequest`. Le Core accepte `[]` (🟢) mais le livreur n'a alors aucune zone de service. Aucun endpoint ne liste les zones (C-14). | P1 |
| I-07 | Le Core attend-il un rôle `FREELANCER`/`CLIENT` dans le JWT ? | Après création du profil et refresh, le JWT ne contient toujours que `ROLE_OWNER` (🟢). Si certains endpoints exigent ces rôles, il faut re-login ou un correctif Core. | P1 |
| I-08 | Règle produit : un compte multi-espaces (« Mon espace » / « Espace partagé ») doit-il toujours entrer dans l'espace partagé ? | Aujourd'hui l'utilisateur choisit, espace partagé présélectionné. | P2 |

---

## 2. Écarts côté **Core** (à traiter par l'équipe Core)

| ID | Écart | Preuve | Prio | Action attendue |
|---|---|---|---|---|
| C-01 | **Wallet absent** : aucun chemin contenant `wallet` ou `balance` (le groupe billing n'a que factures, politiques, rapports). Le frontend appelle `/billing/wallet/{id}/balance`, `/transactions`, `/credit`. | 🔵 | P1 | Exposer des endpoints wallet (solde, transactions, crédit) ou indiquer l'équivalent. |
| C-02 | **Pas de liste de freelancers** (`GET /api/freelancers` absent ; `/api/v1/tenants/{tid}/delivery-persons` n'a que POST + `{id}`). L'admin ne peut pas lister les inscriptions en attente. | 🔵 | P1 | `GET` liste filtrable par statut (PENDING/ACTIVE/SUSPENDED/REVOKED). |
| C-03 | **Pas d'`activate` pour les freelancers** dans `/api/v1/admin/tnt-go-freelancer/` (existe pour `clients` et `relay-points`). Un livreur suspendu ne peut pas être restauré. | 🔵 | P1 | Ajouter `PUT …/freelancers/{id}/activate`. |
| C-04 | Réponse de `…/admin/tnt-go-freelancer/dashboard/stats` non documentée côté champs (le frontend attend `pendingCount`, `activeCount`, `suspendedCount`, `revokedCount`). | 🔵 ❓ | P1 | Documenter le schéma ; vérifier les noms. |
| C-05 | `GET /api/freelancers/{id}/subscription` → **HTTP 500** `bad SQL grammar` sur la table `subscriptions`. | 🟢 | P1 | Corriger la requête / migration. (Non appelé aujourd'hui par le frontend.) |
| C-06 | **Statut incohérent** : `GET /api/freelancers/{id}` → `status: APPROVED` alors que `GET /api/v1/freelancers/me` → `actorStatus: INACTIVE`, `kycStatus: PENDING` pour le même profil. | 🟢 | P1 | Unifier la source de vérité du statut. |
| C-07 | `GET /api/clients/{id}` renvoie **200 avec tous les champs `null` pour n'importe quel UUID** (même inexistant) au lieu de 404. | 🟢 | P1 | Renvoyer 404 quand le client n'existe pas. |
| C-08 | `GET /api/auth/me` renvoie un utilisateur factice (`email: user+<id>@gofp.provisioned`, noms vides, `role/userType/clientId/freelancerId: null`) sans lien avec le Kernel. | 🟢 | P1 | Renvoyer l'identité réelle ou documenter qu'il ne faut pas l'utiliser. |
| C-09 | Profil freelancer créé avec `identity: null` : **aucun nom/email/téléphone** repris du Kernel. Le frontend n'a que le `username` Kernel (ex. « braunnk »). | 🟢 | P1 | Alimenter `identity` depuis le Kernel à la création, ou fournir un endpoint pour récupérer l'identité. |
| C-10 | **Rôles TNT absents du JWT** après création du profil + refresh (`permissions` = `ROLE_OWNER` seulement). | 🟢 | P1 | Voir I-07. |
| C-11 | **Pas de déconnexion serveur** sur la passerelle (`/api/v1/auth/logout` absent ; le Kernel a `/api/auth/logout`). Le refresh token (14 j) reste valide après « Se déconnecter ». | 🔵 | P1 | Exposer `logout` sur `/api/v1/auth/*`. |
| C-12 | **Contrat d'auth non documenté** : les 5 routes `/api/v1/auth/*` ont un corps `JsonNode` et une réponse `ApiResponseObject` ; le **HTTP 202 + `nextStep: CONFIRM_MFA`** de `select-context` n'apparaît pas dans la spec. Les schémas utiles (`LoginRequest`, `PublicSignUpRequest`, `SelectLoginContextRequest`…) n'existent que dans la doc Kernel. | 🔵🟢 | P1 | Typer les DTO dans la spec Core, documenter les cas 202/429. |
| C-13 | Paramètres **`ctx` (10 opérations) et `securityContext` (4)** marqués obligatoires dans la spec, ex. `PATCH /api/v1/deliveries/{id}/status?ctx=` et `PATCH /api/freelancers/{id}/location?securityContext=`. Très probablement un artefact springdoc (contexte de sécurité exposé comme paramètre). | 🔵 ❓ | P2 | Masquer ces paramètres (`@Parameter(hidden=true)`) ; vérifier en réel qu'ils ne sont pas exigés. |
| C-14 | **Aucun endpoint pour lister les zones de service** (nécessaires à `serviceZoneIds`). | 🔵 | P1 | Exposer la liste des zones d'un tenant. |
| C-15 | Limitation de débit MFA (429) non documentée ; aucun endpoint de renvoi de code. | 🟢 | P2 | Documenter / exposer un renvoi. |
| C-16 | `GET /api/announcements` sans filtre ni pagination : renvoie « toutes » les annonces. Impossible de savoir (liste vide en test) si elle est cloisonnée par tenant/zone. | 🔵 ❓ | P2 | Vérifier le cloisonnement ; ajouter filtres/pagination. |
| C-17 | Réponses d'erreur hétérogènes : `ApiResponse{status,error,errorCode}` (passerelle auth), `problem+json` (`/me`), `{"message":{"code":…}}`, corps vide (404 sur `/api/freelancers/{id}`). | 🟢 | P2 | Uniformiser (le frontend extrait `message`/`errorCode`). |

---

## 3. Écarts côté **Frontend** (à traiter par nous)

### 3.1 Connexion / création de compte

| ID | Écart | Preuve | Prio | Action |
|---|---|---|---|---|
| F-01 | ✅ **Remplacé par la délégation à yowauth** (voir §0 bis) ; **à tester** avec un email neuf : portail → email → connexion → profil auto. ~~Inscription non testée de bout en bout (bloquée par I-01).~~ Chaîne : `discover-sign-up-contexts` → `sign-up` → login (→ MFA éventuel) → création du profil. | ⚪ | **P0** | Tester dès que I-01 est fourni, avec un email neuf. |
| F-02 | ✅ **Traité par le portail** (captcha + vérification email). ~~Captcha et vérification email non gérés~~ : le portail yowauth exige `captchaVerificationToken` à l'inscription (`POST /api/auth/captcha` puis `/captcha/verify`) et refuse la connexion d'un compte non vérifié (« Votre compte doit être vérifié avant la première connexion »). Aucune référence dans notre code : l'inscription échouerait ou créerait un compte inutilisable. | 🔵 (portail) ⚪ | **P0** | Ajouter captcha + écran « vérifiez votre email » (avec `email-verification/resend`), ou déléguer au portail (§6). |
| F-03 | **Profil incomplet après création** : un livreur créé est `INACTIVE` + `kycStatus: PENDING`, mais `app/freelancer/page.tsx` ne teste aucun statut et affiche l'interface complète. Aucun écran « profil en attente de validation ». | 🟢⚪ | P1 | Écran d'attente / complétion (nom, téléphone, CNI, véhicule via `PUT /api/freelancers/{id}`), à vérifier que le formulaire existe. |
| F-04 | **Nom affiché = `username` Kernel** (`firstName='braunnk'`, `lastName=''`) quand le profil n'a pas d'`identity` (C-09). | 🟢 | P1 | Demander nom/prénom à la création du profil (connexion sans profil) et les envoyer au Core. |
| F-05 | ✅ **Traité par le portail** (le formulaire maison n'existe plus). ~~Règles Kernel non respectées~~ (lues dans le portail) : mot de passe **≥ 10 caractères avec majuscule, minuscule, chiffre et symbole** (notre formulaire accepte 6 caractères) ; nom d'utilisateur **3–32 caractères `[a-z0-9._-]`**, sans espace ni `@` (notre `buildUsername` peut produire un nom invalide/déjà pris, sans réessai). | 🔵 (portail) | **P0** | Aligner la validation du formulaire ; gérer « nom d'utilisateur déjà pris » / « email déjà utilisé ». |
| F-06 | **Déconnexion locale seulement** : jetons dans `localStorage`, refresh token non révoqué (C-11). | ⚪🔵 | P1 | Appeler `logout` dès qu'il existe ; étudier un cookie httpOnly posé par les routes `/api/auth/*`. |
| F-07 | **Refresh uniquement réactif** (sur 401) : session de 15 min ; en l'absence de `user`, `refreshAccessToken` fabrique un utilisateur minimal en `CLIENT`. | ⚪ | P2 | Refresh proactif avant expiration ; ne pas inventer de session. |
| F-08 | ✅ **Corrigé le 2026-11-10** (voir §0 bis). ~~Mot de passe oublié incomplet~~ : le flux réel est en **3 temps** — `forgot-password {principal}` renvoie un `selectionToken` + `contexts`, puis `password-reset/issue {selectionToken, contextId}` envoie l'email, puis `reset-password {resetToken,newPassword}`. Notre route `/api/auth/forgot-password` n'appelle que le premier temps et suppose qu'un email part : **aucun email n'est envoyé**. | 🔵 (docs yowauth + portail) | **P0** | Ajouter `password-reset/issue` (avec choix du contexte s'il y en a plusieurs) ; puis tester. |
| F-09 | Le rôle `ADMIN` n'est donné que par l'authority `TNT_ADMIN` ; **jamais testé** (I-05). Par défaut un compte sans profil est `CLIENT`. | ⚪ | P1 | Tester avec un compte admin. |
| F-10 | Aucun test automatisé de l'auth (mapper, routes, MFA). | ⚪ | P2 | Tests unitaires de `parseSelectOutcome`, `applyProfile`, `mergeDefined`, routes avec `fetch` mocké. |

### 3.2 Appels métier

| ID | Écart | Preuve | Prio | Action |
|---|---|---|---|---|
| F-11 | **Écran admin** : tous les appels `/api/admin/*` sont inexistants (dashboard-stats, delivery-persons, clients, validate/suspend/revoke/activate). Correspondances Core : `…/admin/tnt-go-freelancer/dashboard/stats`, `…/freelancers/{id}/validate?approved=&reason=&loginUrl=` (paramètres de requête, **pas de corps**), `…/{clients\|freelancers}/{id}/suspend`, `…/revoke`, `…/clients/{id}/activate`. | 🔵 | P1 | Réécrire sur ces endpoints ; fonctions manquantes tant que C-02/C-03 ne sont pas faits. |
| F-12 | **Wallet** : `services/walletService.ts` cible `/billing/wallet/*` inexistant (C-01). | 🔵 | P1 | Désactiver/masquer l'écran jusqu'à C-01. |
| F-13 | ✅ **Corrigé** (voir §0 bis). ~~Notifications temps réel cassées~~ : `app/freelancer/page.tsx` ouvre un `EventSource` sur la route **locale** `/api/notifications/stream/{userId}`, un stub qui se ferme aussitôt → aucune notification « Nouvelle course ». Le Core a `GET /api/notifications/stream/{freelancerId}`. De plus le **JWT est passé dans l'URL** (`?token=`), donc visible dans les logs. L'id utilisé est `user.id` (id Kernel) au lieu de l'id profil. | ⚪🔵 | P1 | Pointer sur le Core (via `/api/core-gateway`) avec l'id profil ; trouver un mode d'auth sans jeton dans l'URL (cookie ou fetch-stream). À vérifier : le Core accepte-t-il `?token=` ? |
| F-14 | **Statuts de livraison** : `updateDeliveryStatus` accepte `PENDING`, absent de l'enum Core (`CREATED, PICKED_UP, IN_TRANSIT, AT_RELAY_POINT, DELIVERED, FAILED, CANCELLED`) ; `AT_RELAY_POINT` et `FAILED` non gérés. La fonction n'a aucun appelant. | 🔵 | P2 | Aligner le type ; vérifier si `?ctx=` est réellement requis (C-13). |
| F-15 | ✅ **Supprimé.** ~~`createDeliveryPerson`~~ envoie `firstName/email/password/…` à `POST /api/v1/freelancers`, alors que le Core n'attend que `serviceZoneIds/availabilitySlots/pricingPolicyId`. Probablement du code mort. | 🔵 | P2 | Supprimer. |
| F-16 | **Code mort hérité du prototype Prisma/SQLite** : 25 routes `app/api/{announcements,clients,delivery-persons,missions,user}`, `lib/db.ts`, `lib/supabase.ts`, `lib/local-api.ts`, `prisma/`, `db/custom.db`, `mini-services/` (vide). Dans le navigateur, axios passe par `/api/core-gateway`, donc ces routes ne sont pas appelées. Exceptions à vérifier avant suppression : `/api/route` (OSRM) et `/api/notifications/stream`. | ⚪ | P2 | Supprimer après vérification des deux exceptions. |
| F-17 | En-tête `X-Tenant-Id` envoyé par axios mais **ignoré par le Core** (le tenant vient du `tid`). | 🟢 | P2 | Retirer l'en-tête (ou le garder pour information). |
| F-18 | **Mappings non vérifiés champ par champ** : seules les réponses `AnnouncementResponseDTO` et `SubscriptionResponseDTO` ont été comparées au schéma. Livraisons, tracking, évaluations, incidents, litiges, contacts, médias : chemins et méthodes OK, **formes de réponse/requête non confrontées**. | 🔵 ❓ | P1 | Passe de vérification dédiée avec un compte ayant des données. |
| F-19 | ✅ **Corrigé** (`MissingProfileGate`). Les pages `go`/`freelancer`/`user` utilisent `user.clientId`/`deliveryPersonId` ~75 fois ; sans profil ces ids sont `undefined` (plus de repli sur l'id Kernel). Aucun garde-fou global. | ⚪ | P1 | Garde de route : rediriger vers l'étape « créer un profil » si l'id manque. |

### 3.3 Hygiène (hors connexion, pour mémoire)

`next.config.mjs` : `ignoreBuildErrors: true` · ESLint non installé (`npm run lint` inutilisable) · `README.md` vide · `run-dev.sh`/`start*.sh` pointent vers `/home/z/my-project` · ~60 captures PNG et fichiers `*.backup`/`*_client.txt` à la racine · `bun.lock` et `package-lock.json` coexistent.

---

## 4. Ordre de traitement proposé

1. **Débloquer l'inscription** : obtenir I-01 (+ réponse I-02) → tester F-01 avec un email neuf → ajouter F-02 si nécessaire.
2. **Fiabiliser le compte créé** : F-19 (garde de route), F-03/F-04 (complétion du profil), C-09 en parallèle côté Core.
3. **Sécurité de session** : F-06 + C-11, F-13 (jeton hors de l'URL).
4. **Mot de passe oublié** : I-04 → F-08.
5. **Notifications** : F-13 (Core `/api/notifications/stream`).
6. **Admin** : I-05, puis F-11 une fois C-02/C-03 livrés.
7. **Wallet** : après C-01.
8. **Passe de vérification des mappings** (F-18) puis nettoyage (F-14 à F-17, F-10, hygiène).

## 5. Comment reproduire les vérifications 🟢

Compte Kernel de test avec MFA par email (le code arrive par mail, valable 300 s ; le Kernel limite les envois) :
`POST /api/v1/auth/discover-contexts` → `select-context` (→ 202 `CONFIRM_MFA`) → `login/mfa/confirm` → appels avec `Authorization: Bearer`, en-têtes `X-Client-Id`/`X-Api-Key` pour la passerelle auth uniquement. Aucun identifiant ni code n'est stocké dans le dépôt.

---

## 6. Analyse du portail `yowauth.yowyob.com` (connexion / inscription en pop-up)

**Ce que c'est** (lu sur le site public, sans connexion) : « Yowyob — Portail unique », marqué **POC**. Application Next.js qui sert d'interface de connexion/inscription et de **BFF same-origin** vers le Kernel (`/api/proxy`, `/api/auth/*`). Elle détient elle-même `X-Client-Id`/`X-Api-Key` : les sites clients ne voient jamais ces secrets. Pages : `/login`, `/docs` (guide API), `/demo` (exécution du flux), `/legal/conditions-utilisation`. Aucun code du dépôt ne l'utilise (seul `Market-Frontend` a un `TODO: POST to YowAuth0 register`).

**Mécanique « pop-up »** (côté portail) : `/login?client_id=<id>&redirect_uri=<url https>&state=<csrf>`.
1. L'utilisateur s'identifie (`identify` → mot de passe → choix du contexte/organisation → MFA éventuel) ou s'inscrit (captcha + vérification email).
2. Le portail appelle `POST /api/handoff {clientId, redirectUri, session}` → `{code}`. Il refuse si le couple est inconnu : `client_id_required`, **`redirect_uri_not_allowed`** (🟢 testé avec des valeurs bidon). **Chaque application doit donc être enregistrée sur le portail** (client_id + redirect_uri autorisées).
3. Le portail fait `window.location.assign(redirect_uri?code=…&state=…)`. `redirect_uri` doit être en `https` (ou `http://localhost`), sans identifiants ni `#fragment`.
4. Le site d'origine récupère le résultat à ce retour. **Le portail n'utilise ni `postMessage` ni `window.opener`** : la fenêtre pop-up est une simple fenêtre qui revient sur le site d'origine avec un `code`. La manière dont la page de retour prévient la fenêtre principale (et l'**échange du `code`** contre une session) se fait côté site client / backend et **n'est pas documentée** dans le portail.

**Contraintes techniques observées** : `X-Frame-Options: DENY` et `frame-ancestors 'none'` → **pas d'iframe**, uniquement pop-up ou redirection plein écran. `Cross-Origin-Opener-Policy: same-origin-allow-popups` → *inférence non vérifiée* : après l'aller-retour, `window.opener` est probablement coupé ; il faudrait un `BroadcastChannel` ou un événement `storage` (même origine) pour prévenir la fenêtre principale, ou une redirection plein écran.

**Différences avec ce que fait notre frontend**

| Sujet | Portail yowauth | Notre frontend |
|---|---|---|
| Inscription | `sign-up` **sans code organisation** : `{tenantId (défaut du portail), username, email, password, firstName, lastName, captchaVerificationToken}` | `discover-sign-up-contexts` avec code organisation obligatoire (→ I-01) |
| Captcha | oui (`/api/auth/captcha` + `verify`) | non |
| Vérification email | obligatoire avant la 1re connexion ; renvoie aussi `yowyobEmail` (adresse `@yowyob.com`) | non géré |
| Règles | mot de passe ≥ 10 + 4 classes ; username `[a-z0-9._-]` 3–32 | 6 caractères min. |
| Connexion | `identify` → `discover-contexts` → **`login` avec `X-Tenant-Id` et `X-Organization-Id`** → MFA (`nextStep: CONFIRM_MFA` aussi sur `login`) | `discover-contexts` → `select-context` → MFA |
| Mot de passe oublié | 3 temps (`forgot-password` → `password-reset/issue` → `reset-password`) | 1 seul temps (incomplet) |
| Session | `accessToken` (900 s), `refreshToken`, **`sharedSession.token` (SSO, 8 h)** ; échange vers un jeton de service via `POST /oauth2/token` (token-exchange RFC 8693, `context_id`, `service_code`) | `accessToken` + `refreshToken` seulement |
| Déconnexion | `POST /api/auth/logout` | locale seulement |

**Le Kernel n'a pas d'`authorization_endpoint`** (🟢 `/.well-known/openid-configuration` : seul grant `token-exchange`). Le portail est donc la *seule* interface d'autorisation ; ce n'est pas du OIDC « code + PKCE » standard.

**Le portail liste TiiBnTick** parmi les applications Yowyob, avec l'URL `https://tiibntick.yowyob.com` et la description « Billetterie & ticketing » (à corriger côté portail : TiiBnTick est une plateforme logistique).

### Deux voies possibles

| | A. Rester sur notre UI (passerelle Core) | B. Déléguer au portail (pop-up/redirection) |
|---|---|---|
| Effort | Réimplémenter captcha, vérification email, règles de mot de passe, `identify`, reset en 3 temps, `logout`. | Enregistrer le client, écrire la page de retour + l'échange du `code`. Captcha, vérification, MFA, contextes, reset sont gérés par le portail. |
| Dépendances | Core + Kernel (déjà utilisés) | **Portail en POC**, enregistrement `client_id`/`redirect_uri`, contrat d'échange du `code` inconnu |
| SSO entre apps Yowyob | Non | Oui (`sharedSession`) |
| Code sûr à faire maintenant | Oui | Non : contrat incomplet |

### Questions à poser à l'équipe Yowyob (nouvelles)
1. **Enregistrer** TiiBnTick Go : `client_id` et `redirect_uri` (prod + `http://localhost:3000`).
2. **Contrat d'échange du `code`** : quel endpoint, quels paramètres, quelle réponse (session complète ? jeton de service ?), durée de vie du `code`.
3. Le portail est-il **supporté en production** (la page indique « POC ») ?
4. La passerelle Core `/api/v1/auth/sign-up` accepte-t-elle une inscription **sans** code organisation (comme le portail), avec quel `tenantId` ?
5. Le tenant des comptes créés via le portail (`11111111-…`, service `SALES`) est-il celui où TiiBnTick doit créer les profils ? Notre compte de test vit dans `af1f5fb6-…` (espace partagé).
6. Un `selectionToken`/`contextId` est-il nécessaire pour `login` direct (en-têtes `X-Tenant-Id`/`X-Organization-Id`) ou `select-context` reste-t-il la voie recommandée avec la passerelle Core ?
