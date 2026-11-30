import { useEffect, useRef } from "react";

/**
 * Runs `effect` `delayMs` after the last change of `deps`, and never for the initial mount unless
 * `runOnMount` is true. Rapid edits collapse into exactly one trailing run: each new dep change
 * clears the pending timer before it fires.
 */
export function useDebouncedEffect(effect: () => void, deps: unknown[], delayMs: number, runOnMount = false): void {
  const effectRef = useRef(effect);
  effectRef.current = effect;
  const mounted = useRef(false);

  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      if (!runOnMount) return;
    }
    const timer = setTimeout(() => {
      effectRef.current();
    }, delayMs);
    return () => clearTimeout(timer);
  }, [...deps, delayMs]);
}
