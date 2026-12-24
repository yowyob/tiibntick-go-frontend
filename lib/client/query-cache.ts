/**
 * Cache des lectures de l'interface : en mémoire, par personne, avec durée de fraîcheur, déduplication des requêtes
 * identiques en cours et invalidation précise. « Périmé pendant revalidation » : une valeur trop vieille est montrée
 * tout de suite pendant que la nouvelle est relue.
 *
 * Sécurité : rien n'est écrit sur disque ni partagé entre personnes ; `setCacheScope` vide tout quand la personne ou
 * l'espace change, et `clearQueryCache` vide tout à la déconnexion.
 */

type Entry<T = unknown> = { data: T; savedAt: number };

const store = new Map<string, Entry>();
const inflight = new Map<string, Promise<unknown>>();
const listeners = new Map<string, Set<() => void>>();
let scope = "";
let epoch = 0; // change à chaque purge : une réponse arrivée après une purge n'est pas rangée dans le cache
const stats = { hits: 0, misses: 0, revalidations: 0, deduped: 0, invalidations: 0 };

const full = (key: string) => `${scope}|${key}`;

/** Personne (et espace) courants. Un changement vide le cache : jamais de donnée d'une personne servie à une autre. */
export function setCacheScope(next: string | null | undefined): void {
  const value = next ?? "";
  if (value === scope) return;
  clearQueryCache();
  scope = value;
}

export function clearQueryCache(): void {
  store.clear();
  inflight.clear();
  epoch++;
  notifyAll();
}

function notify(prefixed: string) {
  listeners.get(prefixed)?.forEach((fn) => fn());
}
function notifyAll() {
  listeners.forEach((set) => set.forEach((fn) => fn()));
}

export function subscribeQuery(key: string, fn: () => void): () => void {
  const k = full(key);
  let set = listeners.get(k);
  if (!set) listeners.set(k, (set = new Set()));
  set.add(fn);
  return () => { set!.delete(fn); if (!set!.size) listeners.delete(k); };
}

export type CacheRead<T> = { data: T; fresh: boolean } | null;

export function readQuery<T>(key: string, staleMs: number, now = Date.now()): CacheRead<T> {
  const e = store.get(full(key));
  if (!e) { stats.misses++; return null; }
  stats.hits++;
  return { data: e.data as T, fresh: now - e.savedAt < staleMs };
}

export function writeQuery<T>(key: string, data: T, now = Date.now()): void {
  store.set(full(key), { data, savedAt: now });
  notify(full(key));
}

/**
 * Lit via le réseau en dédupliquant : deux écrans qui demandent la même clé en même temps partagent UNE requête.
 * Un échec n'écrase jamais la valeur gardée.
 */
export function fetchQuery<T>(key: string, fetcher: () => Promise<T>): Promise<T> {
  const k = full(key);
  const running = inflight.get(k);
  if (running) { stats.deduped++; return running as Promise<T>; }
  stats.revalidations++;
  const born = epoch;
  const p = fetcher()
    .then((data) => {
      if (born === epoch) writeQuery(key, data);
      return data;
    })
    .finally(() => { if (inflight.get(k) === p) inflight.delete(k); });
  inflight.set(k, p);
  return p;
}

/** Invalide (supprime) les clés qui commencent par `prefix` : à appeler après une écriture qui les rend fausses. */
export function invalidateQueries(prefix: string): number {
  const p = full(prefix);
  let n = 0;
  for (const k of [...store.keys()]) if (k.startsWith(p)) { store.delete(k); n++; }
  for (const k of [...inflight.keys()]) if (k.startsWith(p)) inflight.delete(k);
  if (n) { stats.invalidations += n; for (const [lk, set] of listeners) if (lk.startsWith(p)) set.forEach((fn) => fn()); }
  return n;
}

export function queryCacheStats() {
  const total = stats.hits + stats.misses;
  return { ...stats, size: store.size, hitRate: total ? stats.hits / total : 0 };
}

export function resetQueryCacheStats(): void {
  for (const k of Object.keys(stats) as (keyof typeof stats)[]) stats[k] = 0;
}
