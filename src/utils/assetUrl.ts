/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Resolves root-relative public asset paths (e.g. `/assets/aistudio/goldia.vrm`)
 * against Vite's configured `BASE_URL` so production builds with `base: './'`
 * work seamlessly at domain roots, subpath deployments (GitHub Pages), and
 * local offline HTTP launchers while keeping canonical `/assets/...` constants
 * intact for Node unit tests.
 */

export function resolveRuntimeAssetUrl(
  assetPath: string,
  baseUrlOverride?: string,
): string {
  if (!assetPath) return assetPath;
  if (
    assetPath.startsWith("blob:") ||
    assetPath.startsWith("data:") ||
    assetPath.startsWith("http://") ||
    assetPath.startsWith("https://") ||
    assetPath.startsWith("./") ||
    assetPath.startsWith("../")
  ) {
    return assetPath;
  }

  const rawBase =
    baseUrlOverride !== undefined
      ? baseUrlOverride
      : ((import.meta as unknown as { env?: { BASE_URL?: string } })?.env
          ?.BASE_URL ?? "/");

  if (!assetPath.startsWith("/")) {
    return assetPath;
  }

  const normalizedBase = rawBase.endsWith("/") ? rawBase : `${rawBase}/`;
  if (normalizedBase === "/") {
    return assetPath;
  }

  return `${normalizedBase}${assetPath.slice(1)}`;
}
