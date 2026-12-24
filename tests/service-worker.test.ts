import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "..");
const read = (p: string) => readFileSync(path.join(root, p), "utf8");

describe("service worker (fichiers statiques et page de repli)", () => {
  const sw = read("public/sw.js");

  it("ne met jamais en cache l'API, ni autre chose qu'un GET du même site", () => {
    expect(sw).toMatch(/startsWith\("\/api\/"\)\) return/);
    expect(sw).toMatch(/request\.method !== "GET"\) return/);
    expect(sw).toMatch(/url\.origin !== self\.location\.origin\) return/);
  });

  it("ne garde que des fichiers statiques et la page de repli", () => {
    for (const p of ["/brand/", "/images/", "/icons/", "/_next/static/", "/offline.html"]) expect(sw).toContain(p);
  });

  it("la page de repli existe et son logo aussi", () => {
    const html = read("public/offline.html");
    const logo = html.match(/\/brand\/[A-Za-z0-9._-]+\.png/)?.[0];
    expect(logo).toBeTruthy();
    expect(existsSync(path.join(root, "public", logo!))).toBe(true);
  });
});
