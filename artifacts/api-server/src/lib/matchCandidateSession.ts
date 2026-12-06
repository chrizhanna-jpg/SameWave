/**
 * Passed / seen photos hide only for the viewer's current upload session.
 * `seen_photos` is cleared on new upload; "different" votes are scoped by
 * voter photo id and that upload's created_at (see /photos/candidates SQL).
 */
export const MATCH_CANDIDATE_SESSION_DOC =
  "per-upload session (voter_photo_id / upload created_at)" as const;