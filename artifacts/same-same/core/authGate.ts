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