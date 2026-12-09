// The standalone HTML supplies the same assets as embedded data URLs.
export function assetUrl(path) {
  return globalThis.PODVES_ASSETS?.[path] ?? new URL(path,import.meta.url).href;
}
