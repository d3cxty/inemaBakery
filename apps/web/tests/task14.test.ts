import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import manifest from "../src/app/manifest";

const webRoot = resolve(__dirname, "..");

function pngDimensions(filePath: string): { width: number; height: number } {
  const bytes = readFileSync(filePath);
  expect(bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))).toBe(true);
  return {
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20)
  };
}

describe("Task 14 PWA and page metadata", () => {
  it("defines the INEMA PWA manifest with maskable 192px and 512px PNG icons", () => {
    const value = manifest();

    expect(value.name).toBe("INEMA BAKERY");
    expect(value.short_name).toBe("INEMA");

    const icons = value.icons ?? [];
    expect(icons).toEqual(expect.arrayContaining([
      expect.objectContaining({ src: "/brand/icon-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" }),
      expect.objectContaining({ src: "/brand/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" })
    ]));

    expect(pngDimensions(resolve(webRoot, "public/brand/icon-192.png"))).toEqual({ width: 192, height: 192 });
    expect(pngDimensions(resolve(webRoot, "public/brand/icon-512.png"))).toEqual({ width: 512, height: 512 });
  });

  it("adds metadata and registers an app-shell-only service worker", () => {
    const layout = readFileSync(resolve(webRoot, "src/app/layout.tsx"), "utf8");
    const providers = readFileSync(resolve(webRoot, "src/app/providers.tsx"), "utf8");
    const workerPath = resolve(webRoot, "public/sw.js");

    expect(layout).toContain("INEMA BAKERY");
    expect(layout).toContain("icon-192.png");
    expect(layout).toContain("apple-touch-icon");
    expect(layout).toContain("favicon.ico");

    expect(providers).toContain("navigator.serviceWorker.register");
    expect(providers).toContain("/sw.js");
    expect(existsSync(workerPath)).toBe(true);

    const worker = readFileSync(workerPath, "utf8");
    expect(worker).toContain("APP_SHELL");
    expect(worker).toContain("cache.addAll");
    expect(worker).toContain("fetch(request)");
    expect(worker).toContain("inema-app-shell-v2");
    expect(worker).toContain('startsWith("/api/")');
    expect(worker).toContain('startsWith("/_next/static/")');
    expect(worker).toContain('startsWith("/brand/")');
    expect(worker).toContain("caches.match(request)");
    expect(worker).toContain("cache.put(request");
    expect(worker.slice(0, worker.indexOf("];"))).toContain('"/favicon.ico"');
  });
});
