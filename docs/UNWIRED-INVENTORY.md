# Recensement de ce qui n'est pas connecté — frontend TiiBnTick Go

> **2026-12-16 — L'écran `/admin` a été retiré de ce dépôt** : la plateforme d'administration de TiiBnTick vit désormais dans Entry. Les lignes ci-dessous qui parlent de l'écran admin Go (T14, I-05, C-03/C-04, F-09, F-11) sont conservées pour l'historique du Core, mais ne concernent plus ce frontend.

> **Mise à jour 2026-12-14** — ce recensement date du 2026-11. Depuis, le frontend a été aligné sur le Core
> (machine d'états de livraison, véhicule et capacité, choix payant avec séquestre, reversement des espèces, besoin Go
> et codes de remise, boîte de notifications, invitations, relais de destination, états du colis). Voir
> `docs/CORE-EVENTS-WIRING.md` et l'historique git de `feat/core-alignment-dec-2026`. Les sections ci-dessous
> ne sont pas réécrites.

Date : 2026-11-10 · Méthode : lecture du code de chaque page et service, croisée avec la spec OpenAPI du Core
(`all.json`, antérieure aux derniers commits Core : logout, `/api/v1/actors/me/identity`).
**Aucune vérification en direct** (pas de session Kernel/MFA) : tout ce qui est marqué « à vérifier » repose sur la lecture du code.

Légende — **État** : ✅ connecté · 🟡 partiel · ❌ non connecté (données fictives, local ou vide) · ⚠️ connecté mais mapping douteux.
**Qui agit** : **FE** = frontend seul · **Core** = nécessite une modification Core (approbation requise) · **Décision** = choix produit.

---

## 1. Espace LIVREUR (`/freelancer`)

| Page / onglet | État | Constat (fichier:ligne) | Qui agit |
|---|---|---|---|
| **Accueil** | ✅ | Compteurs annonces Go / devis / en cours alimentés par `getPublishedAnnouncements` et `getDeliveryPersonSubscriptions`. Aucun indicateur de gains ni de statistiques. | FE (gains : voir Wallet) |
| **Annonces** | ✅ | Liste, filtre Go/devis, « Je suis partant », offre de prix (`subscribeToAnnouncement`). Limites : pas de pagination ni de filtre zone/distance (`GET /api/announcements` renvoie tout, C-16) ; pas de retrait de candidature ; `subscribedIds` doublé dans `localStorage` (`freelancer_subscribed_ids`). | Core (filtres, retrait) |
| **Livraisons** | 🟡 | Affiche seulement les **annonces souscrites** (badge Souscrit/Assignée). Aucune action : pas de passage `PICKED_UP`/`IN_TRANSIT`/`DELIVERED`, pas de code de confirmation, pas de lien vers le suivi. `updateDeliveryStatus` (`announcementService.ts:~185`) **n'a aucun appelant**, alors que `PATCH /api/v1/deliveries/{id}/status` existe. **Le livreur ne peut donc pas faire avancer une livraison.** | **FE** (priorité 1) |
| **Missions** | ⚠️ | `getMissions` → `GET /api/v1/deliveries/freelancer/{id}` ✅. Mais : (1) le bouton « Accepter » est un **no-op** (`acceptMission` compare juste l'id) ; (2) les badges attendent `ASSIGNEE/EN_COURS/TERMINEE`, le Core renvoie `CREATED/PICKED_UP/IN_TRANSIT/AT_RELAY_POINT/DELIVERED/FAILED/CANCELLED` → affichage brut ; (3) `normalizeDelivery` met `pickupAddress`/`deliveryAddress`/`packet`/`description` à vide → fiche détail vide ; (4) doublon fonctionnel avec « Livraisons ». | **FE** (fusionner avec Livraisons) |
| **Historique** | ❌ | **100 % fictif** : tableau `allHistorique` de 8 courses codées en dur (`freelancer/page.tsx:118`), clients, adresses, notes et pourboires inventés. Sources Core disponibles : livraisons du livreur filtrées `DELIVERED`, `GET /api/v1/evaluations/person/{id}` (`getRatingsForPerson`, jamais appelé). Le « pourboire » n'existe pas côté Core. | FE (+ Core pour pourboire) |
| **Mon profil** | 🟡 | En-tête : note `4.8`, `156` livraisons, gains `245000` **inventés** (`freelancer/page.tsx:150-153`) ; « Membre depuis » lit `memberSince` qui n'est jamais renseigné. Édition → `updateDeliveryPerson` = `PUT /api/freelancers/{id}` (legacy, persistance non vérifiée ; e-mail et mot de passe appartiennent au Kernel : champ mot de passe factice `********`). Le nouveau `PUT /api/v1/actors/me/identity` n'est pas branché. Suppression : supprime le profil Core, pas le compte Kernel ni la session. | FE (note, stats, identité) · Décision (suppression compte) |
| **Politiques** | ✅ | Tarification complète (base, km, kg, m³, majorations fragile/périssable, frais d'attente) via `/api/freelancers/{id}/policies`, et disponibilités / colis acceptés / plage de poids via `/api/freelancers/{id}/eligibility` — tout est conservé par le Core et appliqué au matching (jour travaillé, type de colis, poids). `PoliciesPanel`. | — |
| **Modèles tarifaires** | ✅ | Catalogue, simulation de prix (moteur de facturation), application (politique en brouillon), modèles personnels, activation / archivage / suppression des politiques (`TemplatesPanel`). Les modèles que le Core refuse (422) sont signalés. | — |
| **Factures & revenus** | ✅ | Factures émises par le livreur (`/invoices/issued/mine`, détail, PDF) et rapport de revenus personnel (`/reports/freelancer-org/{id}` + majorations), `RevenuePanel` + `InvoicesPanel`. | — |
| **Support** | ✅⚠️ | Incidents, litiges, preuves, commentaires branchés (`/api/v1/incidents`, `/disputes`, `/media/evidence`). Suspects : depuis la fiche annonce, `missionId` = **id d'annonce** (pas de livraison) et `respondentId` = **`user.tenantId`** (`freelancer/page.tsx:~860-880`) alors que la partie adverse est le client. | FE (à vérifier en direct) |
| **Paramètres** | ✅ | `ProfileSwitchCard` : bascule et création de profil via `/api/v1/{clients,freelancers}`. | — |
| **En-tête** | ❌ | Cloche de notifications **sans action** (`freelancer/page.tsx:466,491`) ; badge **« En ligne » codé en dur** (`:530`), aucun interrupteur de disponibilité. `LocationTracker` (monté dans `layout.tsx`) envoie la position à `PATCH /api/freelancers/{id}/location` en continu, sans réglage ni lien avec une mission. | FE (cloche, interrupteur) |
| **Gains / Wallet** | ❌ | Masqué volontairement (C-01). | Core + Décision |

## 2. Espace CLIENT (`/user`)

| Page / onglet | État | Constat | Qui agit |
|---|---|---|---|
| **Accueil** | ✅ | Compteurs (en attente de choix, en cours, terminées) depuis `getAnnouncementByClientId`. | — |
| **Annonces** (onglet `missions`) | ✅ | Liste, publication, édition, suppression, carte + itinéraire. `NegotiationChat` : voir §3-T3. | — |
| **Réponses** | ⚠️ | `getSubscriptions` + `assignDeliveryPerson` ✅. `SubscriptionResponseDTO` Core n'a ni `message` ni `totalDeliveries` : le message laissé par le livreur à l'offre et son nombre de livraisons **ne remontent pas** (UI prête, champs toujours vides). | Core (champs) |
| **Livraisons** | ❌ | **État vide statique** « Aucune livraison » (`user/page.tsx:1423-1445`) : rien n'est chargé, aucun lien vers le suivi. | **FE** (priorité 1) |
| **Historique** | ✅⚠️ | Annonces filtrées sur `DELIVERED`/`COMPLETED` (valeurs de l'enum Core à vérifier). Pas d'accès à la notation. | FE |
| **Suivi** `/delivery/[id]/tracking` | ❌⚠️ | **Aucun point d'entrée** : aucune page ne mène à cette route. `getAnnouncementTracking` lit `freelancerLatitude`, `pickupLatitude`… alors que le schéma Core `TrackingResponse` est orienté **relais** (`hubId`, `hubName`, `missionStatus`…) → position du livreur probablement jamais affichée. Pas de temps réel : les flux `…/tracking/stream/…` ne sont pas utilisés, rafraîchissement manuel seulement. | FE + vérif. Core |
| **Notation** `/delivery/[id]/rating` | ❌⚠️ | `submitRating` → `POST /api/v1/evaluations` branché, mais **page inatteignable** hors du suivi ; ids `evaluatorId`/`clientId` non vérifiés. `POST /api/v1/freelancers/{actorId}/rate` inutilisé. | FE |
| **Adresses** | ❌ | `AddressBook` = **`localStorage`** par `clientId` : perdu au changement d'appareil. Le Core a `/api/addresses` (CRUD + `search`). | FE (schéma à valider) |
| **Contacts** | 🟡 | Liste/création/suppression via `/api/v1/contacts` ✅ ; `updateContact` sans écran de modification. | FE |
| **Profil** | 🟡 | Même constat que livreur : note `4.6`/`5.0` et « membre depuis = aujourd'hui » **fictifs** (`user/page.tsx:369,383,399,1538`) ; édition via `PUT /api/clients/{id}` legacy ; identité v1 non branchée. | FE |
| **Support** | ✅ | Mêmes services que le livreur. | — |
| **Paramètres** | ✅ | Idem livreur. | — |
| **Cloche** | ❌ | Sans action (`user/page.tsx:480`). | FE |

## 3. Transversal et pages hors espaces

| Réf. | Sujet | État | Constat | Qui agit |
|---|---|---|---|---|
| T1 | Notifications | ❌ | Core : `GET /api/v1/notifications/recipient/{id}` (+`/pending`), préférences `/preferences/{userId}` (enable/disable canal, langue). Rien n'est utilisé hormis le flux SSE livreur. | FE |
| T2 | **Widget de chat flottant** | ❌ | `FloatingChatWidget` : contacts, messages et **réponse automatique « D'accord, c'est noté. »** codés en dur (`FloatingChatWidget.tsx:73,116`) ; monté dans les deux espaces. | Décision : retirer ou Core messagerie |
| T3 | Chat de négociation | ❌ | `getChatMessages`/`sendChatMessage` → `localApi` → routes Next + **Prisma/SQLite** (`announcementService.ts:314,324`). Le Core n'expose aucun endpoint de messagerie (aucun chemin `chat`/`message`). Non partagé entre instances, perdu au redéploiement. | **Core** (messagerie) ou Décision |
| T4 | Statistiques de profil | ❌ | `ratingScore`, `ratingTotal`, `createdAt` existent dans les réponses `/me` mais ne sont pas mappés (`ProfileInfo` n'a pas de note) → repli inventé partout. | FE |
| T5 | Identité (nom, prénom, téléphone) | 🟡 | Endpoint Core mergé non branché ; lecture incomplète côté Kernel (`GET /actors/me` = acteur métier). Les noms saisis doivent rester en repli. | FE |
| T6 | Déconnexion serveur | ❌ | `POST /api/v1/auth/logout` mergé, non appelé (F-06). | FE |
| T7 | Code mort Prisma | ❌ | 25 routes `app/api/{announcements,clients,delivery-persons,missions,user}`, `lib/{db,supabase,local-api}.ts`, `prisma/` : seuls les 2 appels du chat (T3) sont encore vivants. Dont `delivery-persons/[id]/policies` qui **simule** « (simulation) ». (F-16) | FE |
| T8 | **Paiement** | ❌ | Les étapes Orange Money / MTN (`expedition/{go,user}/PaymentStepExpedition.tsx`) ne déclenchent **aucun paiement** : le choix part comme chaîne `paymentMethod`, puis `paymentSuccess` est affiché dès que `createAnnouncement` répond. Le Core n'a aucun chemin `payments` côté tenant. | Core + Décision |
| T9 | Création d'annonce | ⚠️ | Repli sur `clientId = 000…0` si aucun id (`PaymentStepExpedition.tsx:~180`) au lieu de bloquer ; « numéro de suivi » = **id de l'annonce** alors que `trackingCode` existe ; signature (`signatureUrl`) et photo du colis envoyées en base64 dans le JSON, sans passer par `/api/v1/media/upload`. | FE |
| T10 | Flux invité | ❌ | `/send-parcel/go` et `/send-parcel/user` sont accessibles depuis la landing sans compte ; `registration_prefill` est écrit dans `localStorage` (6 endroits) mais **jamais lu** depuis la délégation yowauth. Le flux invité n'aboutit pas. | Décision |
| T11 | Pages d'expédition dupliquées | ❌ | 3 copies (`/send-parcel`, `/send-parcel/go`, `/send-parcel/user`) + 3 `emit-package` + 3 `demo.tsx`. `/send-parcel` racine : aucun lien. | FE (nettoyage) |
| T12 | `/pre-expedition` | ❌ | Carnet de contacts = **`mockContacts`** (`pre-expedition/page.tsx:23`), pas les vrais contacts Core. | FE |
| T13 | `/subscriptions` | ❌ | Plans tarifaires statiques (`freelancerPlans`), aucun appel, aucun lien depuis l'app. Core : `GET /api/freelancers/{id}/subscription` en erreur 500 (C-05). | Core + Décision |
| T14 | **Admin** `/admin` | ❌ | **Totalement non connecté** : tous les `/api/admin/*` (stats, listes, validate/suspend/revoke/activate) n'existent pas (F-11). L'étape « valider un livreur » est de plus obsolète depuis l'activation automatique. Carte abonnements grisée. Aucun compte `TNT_ADMIN` de test (I-05). | Core (C-02, C-03, C-04) + Décision |
| T15 | Inscription | 🟡 | Délégation yowauth OK mais `client_id`/`redirect_uri` non enregistrés (I-09) : l'échange de `code` n'est pas possible, la connexion se fait manuellement après création. | Core/Kernel (I-09) |
| T16 | Pages auth | ✅ | Connexion + MFA, mot de passe oublié (3 temps), réinitialisation, refresh proactif. | — |
| T17 | Pages légales, landing | ✅ | Contenu statique, sans donnée métier. | — |

## 4. Mappings à vérifier en direct (F-18)

1. Suivi : champs réellement renvoyés par `GET /api/v1/deliveries/tracking/announcement/{id}`.
2. Statuts d'annonce : valeurs de `AnnouncementStatus` (`PUBLISHED`, `ASSIGNED`, `DELIVERED`/`COMPLETED`).
3. Support : `claimantId`, `respondentId`, `missionId` (annonce vs livraison vs profil vs acteur).
4. Évaluations : `evaluatorId`, `evaluatedId` (profil vs acteur).
5. Position GPS : `PATCH /api/freelancers/{id}/location` avec le paramètre `securityContext` désormais masqué.
6. Persistance réelle des éditions de profil legacy (`PUT /api/freelancers/{id}`, `PUT /api/clients/{id}`).

## 5. Synthèse et ordre proposé

| Rang | Chantier | Qui |
|---|---|---|
| 1 | Cycle de vie de la livraison côté livreur (statuts, code de confirmation) + fusion Missions/Livraisons | FE |
| 2 | Onglet client « Livraisons » réel + accès au suivi et à la notation | FE |
| 3 | Historique livreur réel + stats de profil réelles (supprimer toutes les valeurs inventées) | FE |
| 4 | Brancher identité v1 et logout ; masquer ou retirer le widget de chat factice | FE |
| 5 | Adresses vers `/api/addresses`, notifications (cloche), pré-expédition sur vrais contacts | FE |
| 6 | Nettoyage : code mort Prisma, pages d'expédition dupliquées | FE |
| 7 | Messagerie, paiement, disponibilités/colis acceptés, champs d'offre, admin, abonnements, wallet | Core / Décision |

---

## Mise à jour — branche `feat/connect-frontend-to-core`

État après la passe de connexion (vérifié : `tsc` propre, `next build` OK, 15 tests vitest contre un faux Core HTTP).
**Aucune vérification en direct n'a pu être faite** : le Core de production répond `503 DOWN` sur `/actuator/health` et rejette la clé plateforme à la connexion (`PLATFORM_UNAUTHORIZED`).

### Connecté dans cette passe

| Zone | Profil | Ce qui est maintenant réel |
|---|---|---|
| Profil (identité, note, nb de livraisons) | les deux | `GET /api/auth/profiles`, `PUT /api/v1/actors/me/identity`, stats de profil, rafraîchissement via `/me`, déconnexion serveur |
| Livraisons en cours | livreur | `GET /api/v1/deliveries/freelancer/{id}` + annonce liée ; `PATCH …/status` (code de retrait / de remise à 6 chiffres), incident et litige préremplis |
| Historique | livreur | livraisons terminées réelles + notes reçues (`/api/v1/evaluations/person/{id}`) — jeu de données fictif supprimé |
| Onglet « Missions » | livreur | supprimé (fusionné dans Livraisons) ; `missionService` supprimé |
| Livraisons / Historique | client | livraisons réelles, lien suivi `/delivery/{annonce}/tracking`, notation, paiement en 3 étapes (défi → code → confirmation) |
| Code de paiement | livreur | `POST …/payment/receive-code` (livraisons en cours et livrées non payées, avec état de l'encaissement : `DriverPaymentAction`) |
| Notifications (cloche) | les deux | `GET /api/v1/notifications/recipient/{id}` ; message explicite si le Core répond 403 |
| Portefeuille | les deux | `/billing/kernel-wallet/*` : solde, création, historique, recharge (Mobile Money `MYCOOLPAY` / carte `STRIPE`, choisis dans une liste, numéro validé), suivi automatique des recharges, envoi (code de réception → code de confirmation), réception (code temporaire), retrait Mobile Money (disponibilité → code de confirmation) |
| Administration | admin | liste/valide/suspend/révoque/restaure les livreurs via le Core ; compteurs calculés depuis les listes |
| Pré-expédition | client | vrais contacts (`/api/v1/contacts/user/{id}`) au lieu des 3 contacts de démo |
| Expédition (go/user/racine) | client | plus d'identifiant client factice `0000…` : publication refusée sans compte ; code de suivi Core affiché |
| Chat flottant | les deux | supprimé (conversations codées en dur) |
| Routes Prisma locales | — | supprimées sauf `/api/announcements/[id]/chat` |
| Politiques | livreur | tarification complète + disponibilités, colis acceptés et plage de poids stockés dans le Core (`/policies`, `/eligibility`) et appliqués au matching |
| Modèles tarifaires | livreur | catalogue, simulation, application en brouillon, modèles personnels, activation des politiques (`/api/v1/billing/templates`, `/policies`) |
| Factures | client / livreur | « Mes factures » (`/invoices/mine`) côté client ; « Factures & revenus » (`/invoices/issued/mine`, `/reports/freelancer-org/{id}`) côté livreur ; détail et PDF |
| Facturation (console) | admin | rapports (KPI, revenus, commissions, marges, usage des modèles, export CSV), recherche et gestion des factures (annulation, avoir, paiement), catalogue des modèles (activation, valeurs par défaut), règles DSL (CRUD, validation de syntaxe, évaluation) |

### Reste non connecté (nécessite le Core ou une décision)

1. **Connexion en production** : `PLATFORM_UNAUTHORIZED` + santé `DOWN` — à diagnostiquer côté Core (logs, table `platform_clients`, clé `go-prod-c5f4c971`).
2. **Rôles TNT absents du JWT (I-07)** : le Core accorde désormais `CLIENT` / `FREELANCER` dans le Kernel à la création du profil et le frontend redemande un jeton ensuite ; **non vérifié en direct** que le Kernel place ces rôles dans le jeton émis par le rafraîchissement. Symptômes d'origine : notifications (`CLIENT`/`FREELANCER`), et permissions `wallet`, `payment`, `gofp-admin` — probables 403 tant que non résolu. Pour les comptes dont le profil existait avant ce changement, le frontend rejoue une fois par session la création de profil (idempotente côté Core, qui redonne le rôle) ; le Core retombe alors sur l'attribution stockée en base pour résoudre les permissions.
3. **Administration clients** : `AdminClientController` et `/dashboard/stats` ne font que journaliser (200 sans effet). Les boutons client restent désactivés côté UI (`CLIENT_ADMIN_ACTIONS_AVAILABLE = false`).
4. ~~Disponibilités, colis acceptés, plage de poids, frais d'attente~~ : stockés par le Core (voir plus haut). Reste : les horaires d'un jour sont affichés mais seul le **jour** est appliqué au matching ; le type « volumineux » n'est pas un critère de matching.
5. **Messagerie / négociation** : aucune API Core ; `NegotiationChat` reste sur la base locale SQLite du serveur Next.
6. **Portefeuille** : opérateurs/méthodes proposés = les deux couples documentés dans le code du Core (`MYCOOLPAY`+`MOBILE_MONEY`, `STRIPE`+`CARD`) ; format du numéro payeur (9 chiffres locaux, ex. `670000000`) déduit des tests du Core, **non vérifié en direct** auprès de la passerelle ; retrait limité au Mobile Money ; aucun plafond/minimum connu (seul le montant entier > 0 et le solde sont contrôlés).
7. **Code de paiement livreur** : le client ne peut payer que si le livreur a généré un code valide ; le bouton « Payer » du client s'affiche donc dès que la livraison est non annulée et tarifée, avec la raison quand le paiement n'est pas encore ouvert. Le livreur peut régénérer un code expiré depuis l'historique tant que la course n'est pas payée.
8. **Page `/subscriptions`** : statique ; l'endpoint Core renvoie 500 (C-05).
9. **Signature / photo du colis** : encore stockées en data-URL dans l'annonce (upload `/api/v1/media/upload` non branché).
10. **Doublons d'expédition** (`app/send-parcel`, `/go`, `/user`) : toujours trois copies divergentes.
11. **Mode invité** : l'expédition sans compte est désormais bloquée (choix produit à confirmer).

### Facturation — limites connues (Core)

- Les modèles tarifaires de réseau, hub, volume et commission marketplace ne se chiffrent pas encore : le Core répond 422 et l'écran l'indique. Créneaux horaires, météo, fidélité et commission livreur s'appliquent sur la grille par défaut (500 + 50/km + 30/kg) ; la météo et l'historique client ne sont pas encore transmis aux devis réels, et les paramètres inondation/chaleur n'ont pas d'effet.
- Un paiement **en espèces** n'émet pas de facture ; les factures sont émises à la confirmation d'un paiement portefeuille.
- Les règles DSL et leur évaluation sont réservées à `billing:write` (le module DSL ne connaît pas le propriétaire d'une politique) ; un livreur passe par les modèles et sa grille.
- L'analyse des majorations (rapport) renvoie des totaux à 0 et aucune ventilation par majoration : les événements de facture ne détaillent pas encore les majorations. L'encart « Majorations perçues » de « Mes revenus » n'apparaît donc pas pour l'instant.
