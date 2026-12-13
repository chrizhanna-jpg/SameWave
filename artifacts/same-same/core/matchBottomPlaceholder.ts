import { MATCH_PASS_BLUR_RADIUS } from "@/core/matchPassTransition";

/** Bottom slot paint while the candidate deck is still loading or the deck is empty. */
export type MatchBottomPlaceholderSide = {
  uri: string | null;
  localSource?: number | { uri: string } | null;
  ownPhotoId?: string;
  blurRadius: number;
  blurIn: false;
  blurPreview: boolean;
  quiet: true;
  canvas: "dark";
  accessibilityLabel: string;
};

/**
 * Calm blurred mirror of the user's top photo — no black canvas while candidates fetch.
 * When only `myPhotoId` is known, Photo still loads via ownPhotoId with blurPreview.
 */
export function matchAwaitingDeckBottomSide(input: {
  myUri: string | null;
  myBundled: number | { uri: string } | null;
  myPhotoId: string;
}): MatchBottomPlaceholderSide {
  const hasLocal =
    input.myBundled != null ||
    (input.myUri != null && /^(file|content|data|blob):/i.test(input.myUri));
  const blurPreview = Boolean(input.myUri || input.myPhotoId);
  return {
    uri: input.myUri,
    localSource: input.myUri ? null : input.myBundled,
    ownPhotoId: !input.myUri && !hasLocal && input.myPhotoId ? input.myPhotoId : undefined,
    blurRadius: MATCH_PASS_BLUR_RADIUS,
    blurIn: false,
    blurPreview,
    quiet: true,
    canvas: "dark",
    accessibilityLabel: "Waiting for photos to match",
  };
}

export function shouldPaintMatchBottomPlaceholder(input: {
  inboxDecision: boolean;
  candidate: unknown;
  deckLoading: boolean;
  deckEmpty: boolean;
  passOutgoing: unknown;
  load: string;
}): boolean {
  if (input.inboxDecision) return false;
  if (input.candidate) return false;
  if (input.passOutgoing) return false;
  if (input.deckLoading && input.deckEmpty) return true;
  if (input.load === "empty") return true;
  return false;
}