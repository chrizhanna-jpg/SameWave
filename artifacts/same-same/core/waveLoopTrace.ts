/**
 * Preview-only tracing for Chris's top-three Expo Go bugs:
 *   (a) Wave top photo pop-in
 *   (b) Waves-caught row vanishing after make
 *   (c) Map not drawing
 *
 * Enabled with the same gates as wave-photo-trace (preview / __DEV__).
 * Production store builds no-op.
 */
import {
  traceWavePhoto,
  wavePhotoTraceEnabled,
} from "@/core/wavePhotoTrace";

export function waveLoopTraceEnabled(): boolean {
  return wavePhotoTraceEnabled();
}

/** Re-export photo tracer under the shared gate. */
export { traceWavePhoto };

/**
 * Waves list / merge decisions — Metro tag `[wave-list-trace]`.
 */
export function traceWaveList(
  source: string,
  fields: {
    waveId?: string | null;
    detail?: string;
    rejected?: boolean;
    localIds?: readonly string[];
    remoteIds?: readonly string[];
    mergedIds?: readonly string[];
    protectIds?: readonly string[];
    rememberedAt?: Record<string, number>;
    focus?: boolean;
  } = {},
): void {
  if (!wavePhotoTraceEnabled()) return;
  const {
    localIds,
    remoteIds,
    mergedIds,
    protectIds,
    rememberedAt,
    focus,
    waveId,
    detail,
    rejected,
  } = fields;
  const summary = {
    waveId: waveId ?? null,
    localN: localIds?.length ?? null,
    remoteN: remoteIds?.length ?? null,
    mergedN: mergedIds?.length ?? null,
    localIds: localIds?.slice(0, 12) ?? null,
    remoteIds: remoteIds?.slice(0, 12) ?? null,
    mergedIds: mergedIds?.slice(0, 12) ?? null,
    protectIds: protectIds?.slice(0, 12) ?? null,
    rememberedAt: rememberedAt ?? null,
    focus: focus ?? null,
    detail: detail ?? null,
  };
  console.info(
    "[wave-list-trace]",
    source,
    rejected ? "DROP" : "ok",
    summary,
  );
  // Also mirror into the photo ring buffer so the overlay can show list events.
  traceWavePhoto(`list:${source}`, {
    waveId,
    detail:
      detail ??
      `local=${summary.localN} remote=${summary.remoteN} merged=${summary.mergedN}`,
    rejected,
  });
}

/**
 * Map layout / mount / data — Metro tag `[wave-map-trace]`.
 */
export function traceWaveMap(
  source: string,
  fields: {
    width?: number | null;
    height?: number | null;
    waveCount?: number | null;
    waveIds?: readonly string[];
    region?: string | null;
    mounted?: boolean;
    detail?: string;
    rejected?: boolean;
  } = {},
): void {
  if (!wavePhotoTraceEnabled()) return;
  const summary = {
    width: fields.width ?? null,
    height: fields.height ?? null,
    waveCount: fields.waveCount ?? null,
    waveIds: fields.waveIds?.slice(0, 12) ?? null,
    region: fields.region ?? null,
    mounted: fields.mounted ?? null,
    detail: fields.detail ?? null,
  };
  console.info(
    "[wave-map-trace]",
    source,
    fields.rejected ? "FAIL" : "ok",
    summary,
  );
  traceWavePhoto(`map:${source}`, {
    detail:
      fields.detail ??
      `box=${summary.width}x${summary.height} waves=${summary.waveCount} region=${summary.region}`,
    rejected: fields.rejected,
  });
}
