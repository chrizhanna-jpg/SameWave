/**
 * Global bridge so device code can show PhotoLocationRationaleModal (root layout).
 */
type VisibleListener = (visible: boolean) => void;

let listeners: VisibleListener[] = [];
let pendingResolve: ((continued: boolean) => void) | null = null;

export function subscribePhotoLocationRationaleVisible(
  listener: VisibleListener,
): () => void {
  listeners.push(listener);
  return () => {
    listeners = listeners.filter((l) => l !== listener);
  };
}

export function presentPhotoLocationRationale(): Promise<boolean> {
  if (pendingResolve) {
    return Promise.resolve(false);
  }
  return new Promise((resolve) => {
    pendingResolve = resolve;
    for (const listener of listeners) listener(true);
  });
}

export function finishPhotoLocationRationale(continued: boolean): void {
  for (const listener of listeners) listener(false);
  pendingResolve?.(continued);
  pendingResolve = null;
}