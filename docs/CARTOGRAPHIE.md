# Cartographie (Yowyob Location & Maps, par le Core)

Décision D-226 du Core (2026-12-21) ; ce front ne contacte **jamais** MAAS ni un serveur de cartes public (plus de CARTO ni d'OSRM).
Tout passe par le Core (`/api/v1/gofp/maps/**`, via `/api/core-gateway`) avec **le jeton de la personne connectée**.

| Besoin | Fichier | Appel Core |
|---|---|---|
| Carte (fond vectoriel, repères, trajet) | `components/MapView.tsx` (MapLibre GL) | `GET /maps/style`, `GET /maps/tiles/{jeu}/{z}/{x}/{y}` |
| Fonctions pures de la carte | `lib/mapGeometry.ts` | — |
| Appels typés | `services/maps.ts` | `autocomplete`, `geocode`, `reverse`, `route`, `relay-point-profiles/nearby` |
| Itinéraire (forme OSRM conservée pour les écrans) | `services/routing.ts` | `POST /maps/route` |
| Saisie d'adresse | `components/send/StreetSearch.tsx` | `GET /api/addresses/search` **et** `GET /maps/autocomplete`, fusionnés (`lib/addressSearch.ts`) |
| Relais du plus proche au plus éloigné | `components/client/RelayDestinationPicker.tsx` | `GET /relay-point-profiles/nearby` (repli : `active-approved`) |

Points à connaître
- Les tuiles du style sont rendues absolues (`absolutizeStyle`) et passent par la passerelle ; `transformRequest` y ajoute l'en-tête `Authorization`.
- Fond indisponible (jeton refusé, MAAS en panne) : message discret, repères et trajet restent affichés sur un fond neutre.
- **La distance du prix est décidée par le Core** (D-227) : ce que le navigateur envoie n'est plus qu'un secours. L'estimation affichée à l'envoi vient de la même route.
- Vérifié par des tests unitaires et un build ; **non vérifié** avec un vrai jeton contre `map.yowyob.com` ni visuellement dans un navigateur.
- Couverture de MAAS hors Cameroun (Côte d'Ivoire) : à confirmer auprès de Savio.
