import type { CountryStatus } from "@/state/AppState";

/** Expo Router path for the signed-in gate that matches session + app boot state. */
export function signedInGatePath(input: {
  ready: boolean;
  country: CountryStatus;
}): "/starting" | "/country" | "/home" {
  if (!input.ready || input.country === "checking") return "/starting";
  if (input.country === "needed") return "/country";
  return "/home";
}

/** Segment leaf for {@link signedInGatePath} (expo-router file name). */
export function signedInGateLeaf(input: {
  ready: boolean;
  country: CountryStatus;
}): "starting" | "country" | "home" {
  const path = signedInGatePath(input);
  return path === "/home" ? "home" : (path.slice(1) as "starting" | "country");
}

/** True when the focused route matches the active signed-in gate (Stack.Protected guard). */
export function signedInOnCorrectGate(input: {
  ready: boolean;
  country: CountryStatus;
  pathname: string;
  leaf: string | null | undefined;
}): boolean {
  const target = signedInGatePath(input);
  const targetLeaf = signedInGateLeaf(input);
  const leaf = input.leaf ?? null;
  if (input.pathname === target) return true;
  if (target === "/home" && input.pathname === "/") return true;
  return leaf === targetLeaf;
}