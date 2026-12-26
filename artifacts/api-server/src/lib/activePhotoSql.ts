/**
 * Shared photo-hygiene predicates used by public/authenticated listing
 * routes. Matches candidate, atlas, and image serving: active, not
 * over-reported, and not expired.
 */
export const REPORT_HIDE_THRESHOLD = 3;

export function activePhotoSql(alias: string): string {
  return (
    `${alias}.status = 'active'` +
    ` AND ${alias}.report_count < ${REPORT_HIDE_THRESHOLD}` +
    ` AND (${alias}.expires_at IS NULL OR ${alias}.expires_at > now())`
  );
}
