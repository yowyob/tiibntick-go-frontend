import { beforeEach, describe, expect, it } from "vitest";
import { clearQueryCache, fetchQuery, invalidateQueries, queryCacheStats, readQuery, resetQueryCacheStats, setCacheScope, subscribeQuery, writeQuery } from "@/lib/client/query-cache";

beforeEach(() => { setCacheScope("u1"); clearQueryCache(); resetQueryCacheStats(); });

describe("cache des lectures", () => {
  it("garde une valeur fraîche, la dit périmée passé le délai, et compte les succès et les ratés", () => {
    expect(readQuery("a", 1000)).toBeNull();
    writeQuery("a", 41, 1_000);
    expect(readQuery<number>("a", 1000, 1_500)).toEqual({ data: 41, fresh: true });
    expect(readQuery<number>("a", 1000, 2_500)).toEqual({ data: 41, fresh: false });
    const s = queryCacheStats();
    expect(s.hits).toBe(2); expect(s.misses).toBe(1);
    expect(s.hitRate).toBeCloseTo(2 / 3);
  });

  it("déduplique deux lectures simultanées de la même clé en une seule requête", async () => {
    let calls = 0;
    const slow = () => new Promise<string>((r) => setTimeout(() => { calls++; r("x"); }, 20));
    const [a, b] = await Promise.all([fetchQuery("k", slow), fetchQuery("k", slow)]);
    expect([a, b, calls]).toEqual(["x", "x", 1]);
    expect(queryCacheStats().deduped).toBe(1);
    expect(readQuery("k", 1000)?.data).toBe("x");
  });

  it("un échec n'écrase pas la valeur gardée et n'est pas mémorisé", async () => {
    writeQuery("k", "ancien");
    await expect(fetchQuery("k", () => Promise.reject(new Error("panne")))).rejects.toThrow("panne");
    expect(readQuery("k", 1000)?.data).toBe("ancien");
    await expect(fetchQuery("k", async () => "nouveau")).resolves.toBe("nouveau");
  });

  it("invalide par préfixe et prévient les écrans abonnés", () => {
    writeQuery("parcels:p1", [1]); writeQuery("parcels:p2", [2]); writeQuery("team:p1", [3]);
    let pinged = 0;
    const off = subscribeQuery("parcels:p1", () => pinged++);
    expect(invalidateQueries("parcels:")).toBe(2);
    expect(readQuery("parcels:p1", 1000)).toBeNull();
    expect(readQuery("team:p1", 1000)?.data).toEqual([3]);
    expect(pinged).toBe(1);
    off();
  });

  it("isole les personnes : changer de session vide tout, une réponse tardive n'est pas rangée", async () => {
    writeQuery("me", "alice");
    setCacheScope("u2");
    expect(readQuery("me", 1000)).toBeNull();
    let release!: (v: string) => void;
    const late = fetchQuery("me", () => new Promise<string>((r) => { release = r; }));
    setCacheScope("u3"); // la personne change pendant la requête
    release("donnée d'u2");
    await late;
    expect(readQuery("me", 1000)).toBeNull();
  });

  it("la déconnexion purge", () => {
    writeQuery("x", 1);
    clearQueryCache();
    expect(readQuery("x", 1000)).toBeNull();
    expect(queryCacheStats().size).toBe(0);
  });
});
