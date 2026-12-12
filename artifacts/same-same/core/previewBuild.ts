/**
 * Expo preview / EAS Update builds — diagnostics and escape hatches that must
 * never ship in store production binaries.
 */
export function previewDiagEnabled(): boolean {
  return (process.env.EXPO_PUBLIC_PREVIEW_DIAG ?? "").trim() === "1";
}

/** Short git sha baked into preview updates for on-screen confirmation. */
export function previewBundleCommitLabel(): string {
  const fromEnv = (process.env.EXPO_PUBLIC_GIT_COMMIT ?? "").trim();
  if (fromEnv) return fromEnv.slice(0, 7);
  return "dev";
}