import { previewDiagEnabled } from "@/core/previewBuild";

export type PreviewApiDiag = {
  method: string;
  path: string;
  status: number;
  at: number;
};

let lastApi: PreviewApiDiag | null = null;

export function notePreviewApiResult(method: string, path: string, status: number): void {
  if (!previewDiagEnabled()) return;
  lastApi = { method, path, status, at: Date.now() };
}

export function peekPreviewApiDiag(): PreviewApiDiag | null {
  return lastApi;
}