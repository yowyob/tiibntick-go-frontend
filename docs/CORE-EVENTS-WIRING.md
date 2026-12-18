# Branchement du frontend sur les événements du Core (Kafka)

Établi le 2026-12-14 d'après `tiibntick-core/docs/kafka/guide-kafka-tiibntick.html` (généré le 2026-11-27) et le code
du Core à `5c301cae`.

## Principe

Le navigateur ne lit **pas** Kafka. Le Core consomme les topics et relaie vers le frontend par trois canaux, tous
passés par la passerelle same-origin `/api/core-gateway/…` (qui diffuse le corps de la réponse tel quel, donc les flux
SSE) :

| Canal | Route Core | Alimenté par (topic → consommateur) | Côté frontend |
|---|---|---|---|
| Suivi d'un colis par code | `GET /api/v1/realtime/sse/tracking/{code}` | `tnt.parcel.events` → `MissionStatusEventConsumer` (groupe `tnt-realtime-core`) | `lib/liveTracking.ts`, page `/delivery/[id]/tracking` |
| Offres pour un livreur | `GET /api/notifications/stream/{profilId}` (même flux que `GET /api/v1/realtime/sse/notifications`) | `gofp.matching.notifications` → `MatchingNotificationConsumer` | `app/freelancer/page.tsx` |
| Boîte de notifications | `GET /api/v1/gofp/notifications/mine` (+ `read`, `read-all`) | `tnt.delivery.events` → `CoreMissionStatusConsumer` (groupe `tnt-gofp-delivery-projection`) et `CoreDeliveryAlertConsumer` (`tnt-gofp-delivery-alerts`) | `components/notifications/NotificationBell.tsx` |

Un statut de livraison (`PICKED_UP`, `IN_TRANSIT`, `AT_RELAY_HUB`, `DELIVERED`, `FAILED`, `CANCELLED`,
`PAUSED_BY_INCIDENT`) produit une notification dans la boîte, dans la langue du compte. Les codes de remise ne
voyagent plus par notification : le propriétaire du besoin les lit (`/api/delivery-needs/{id}/handover-codes`).

## Écarts trouvés et corrigés

1. **États du colis ignorés** — le flux de suivi par code est alimenté par `tnt.parcel.events` (décision D-137) : il
   publie les états du **colis** (`DELIVERY_FAILED`, `UNDER_DISPUTE`, `RETURN_REQUESTED`, `RETURN_IN_TRANSIT`,
   `RETURNED`, `LOST`, `DAMAGED`) en plus de ceux de la livraison. Le frontend les rejetait. Ils sont maintenant lus
   (`lib/deliveryStatus.ts`, `lib/liveTracking.ts`) et affichés ; `RETURNED` et `LOST` sont finaux.
2. **Boîte lue seulement à l'ouverture / à la minute** — quand la cloche découvre une notification nouvelle, elle
   émet `tnt:inbox-new` (`lib/inboxEvents.ts`) ; les listes du livreur, du client et des annonces se rechargent.
3. **Boîte sur l'ancienne route** — la cloche lisait `/api/v1/notifications/recipient/{id}` (journal d'envoi du
   tenant) ; elle lit `/api/v1/gofp/notifications/mine`.

## Ce qui n'est pas poussé en temps réel

- La **boîte** n'a pas de flux SSE : le Core ne diffuse sur le flux utilisateur que les événements de mise en relation.
  Elle est donc relevée toutes les minutes (délai doublé en cas d'échec, plafonné à 10 min, arrêt onglet caché).
- Le flux de suivi **par livraison** (`/realtime/sse/mission/{id}`, charge `MissionStatusPayload` avec le livreur et
  l'agence) est réservé aux vues agence/dispatch ; Go-Freelancer n'en a pas l'usage.
- Hors du frontend : un nouveau lecteur Kafka démarre à `earliest` sur 30 jours de rétention ; les consommateurs du
  Core dédoublonnent par `eventId` et ignorent les versions d'agrégat déjà vues.

## Vérifié / non vérifié

- 🟢 Routes déployées sur le Core en ligne : `/actuator/health` 200 ; `tracking/{code}`, `notifications/stream/{id}`,
  `sse/mission/{id}` et `sse/notifications` répondent 401 sans jeton (la route existe, l'accès est refusé).
- ⚪ Les groupes de consommateurs du Core ne sont pas observables de l'extérieur (`/actuator/health` sans détail) :
  il faut le tableau de bord Kafka ou les journaux du Core pour confirmer qu'ils sont assignés.
- ⚪ Aucun événement réel reçu : il faut un compte, un jeton et une livraison (smoke test, à faire).
- Les variables `TNT_NOTIFY_KERNEL_DEFAULT_*` sont posées sur le serveur et l'envoi par le canal e-mail fonctionne
  (confirmé par le mainteneur le 2026-12-14). Cela ne prouve pas encore que la **boîte dans l'application**
  (`/api/v1/gofp/notifications/mine`) se remplit : à contrôler pendant le smoke test.
