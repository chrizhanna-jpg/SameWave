import { signedInGatePath } from "@/core/authGate";
import type { CountryStatus } from "@/state/AppState";
import type { SessionStatus } from "@/state/session";

/** Wait for Clerk `setActive` to flip session before hitting Stack.Protected gates. */
export async function waitForClerkSignedIn(
  readStatus: () => SessionStatus,
  timeoutMs = 15_000,
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const status = readStatus();
    if (status === "signedIn") return true;
    if (status === "unavailable") return false;
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 32);
    });
  }
  return readStatus() === "signedIn";
}

export async function navigateToSignedInGate(input: {
  router: { replace: (href: string) => void };
  readStatus: () => SessionStatus;
  ready: boolean;
  country: CountryStatus;
}): Promise<boolean> {
  const signedIn = await waitForClerkSignedIn(input.readStatus);
  if (!signedIn) return false;
  input.router.replace(signedInGatePath({ ready: input.ready, country: input.country }));
  return true;
}