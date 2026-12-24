// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearQueryCache, queryCacheStats, resetQueryCacheStats, setCacheScope, writeQuery } from "@/lib/client/query-cache";
import { useQuery } from "@/lib/client/use-query";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
afterEach(() => cleanup());
beforeEach(() => { setCacheScope("u1"); clearQueryCache(); resetQueryCacheStats(); });

describe("useQuery avec cache", () => {
  it("sans clé : relit à chaque montage, comme avant", async () => {
    const f = vi.fn(async () => "v");
    const a = renderHook(() => useQuery(f, []));
    await waitFor(() => expect(a.result.current.data).toBe("v"));
    a.unmount();
    renderHook(() => useQuery(f, []));
    await waitFor(() => expect(f).toHaveBeenCalledTimes(2));
  });

  it("avec clé : une valeur fraîche est montrée tout de suite, sans relire", async () => {
    writeQuery("k", "gardé");
    const f = vi.fn(async () => "réseau");
    const { result } = renderHook(() => useQuery(f, [], { key: "k", staleMs: 60_000 }));
    await waitFor(() => expect(result.current.data).toBe("gardé"));
    expect(result.current.loading).toBe(false);
    expect(f).not.toHaveBeenCalled();
    expect(queryCacheStats().hits).toBeGreaterThan(0);
  });

  it("valeur périmée : montrée tout de suite puis remplacée par la relecture", async () => {
    writeQuery("k", "vieux", Date.now() - 120_000);
    const f = vi.fn(async () => "neuf");
    const { result } = renderHook(() => useQuery(f, [], { key: "k", staleMs: 1000 }));
    await waitFor(() => expect(result.current.data).toBe("vieux"));
    expect(result.current.loading).toBe(false);
    await waitFor(() => expect(result.current.data).toBe("neuf"));
    expect(result.current.revalidating).toBe(false);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("deux écrans de même clé partagent une seule requête", async () => {
    const f = vi.fn(() => new Promise<string>((r) => setTimeout(() => r("x"), 20)));
    const a = renderHook(() => useQuery(f, [], { key: "shared" }));
    const b = renderHook(() => useQuery(f, [], { key: "shared" }));
    await waitFor(() => expect(a.result.current.data).toBe("x"));
    await waitFor(() => expect(b.result.current.data).toBe("x"));
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("un compteur d'écriture (deps qui change, clé identique) force la relecture", async () => {
    let n = 0;
    const f = vi.fn(async () => ++n);
    const { result, rerender } = renderHook(({ epoch }) => useQuery(f, [epoch], { key: "e", staleMs: 60_000 }), { initialProps: { epoch: 0 } });
    await waitFor(() => expect(result.current.data).toBe(1));
    rerender({ epoch: 1 });
    await waitFor(() => expect(result.current.data).toBe(2));
  });

  it("changer de clé sert l'autre entrée du cache sans relire quand elle est fraîche", async () => {
    writeQuery("p:2", "deux");
    const f = vi.fn(async () => "un");
    const { result, rerender } = renderHook(({ id }) => useQuery(f, [id], { key: `p:${id}`, staleMs: 60_000 }), { initialProps: { id: 1 } });
    await waitFor(() => expect(result.current.data).toBe("un"));
    rerender({ id: 2 });
    await waitFor(() => expect(result.current.data).toBe("deux"));
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("une erreur est montrée, et reload relit", async () => {
    let fail = true;
    const f = vi.fn(async () => { if (fail) throw new Error("boom"); return "ok"; });
    const { result } = renderHook(() => useQuery(f, [], { key: "err" }));
    await waitFor(() => expect(result.current.error).toBeInstanceOf(Error));
    fail = false;
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.data).toBe("ok"));
    expect(result.current.error).toBeUndefined();
  });
});
