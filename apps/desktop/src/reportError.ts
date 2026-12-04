/** Sends a renderer error to the persistent main-process log. Never throws. */
export function reportRendererError(source: string, error: unknown, extra?: string): void {
  try {
    const text = error instanceof Error ? `${error.message}\n${error.stack ?? ''}` : String(error);
    (window as any).vyapara?.logRendererError?.(`${source}: ${text}${extra ? `\n${extra}` : ''}`);
  } catch { /* logging must never break the UI */ }
}
