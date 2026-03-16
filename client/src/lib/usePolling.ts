import { useEffect, useRef, useCallback } from "react";

/**
 * Custom hook that polls a function at a given interval with cleanup.
 * On mount, calls fn immediately (with showLoading=true) then sets up a repeating interval.
 *
 * @param fn     The async fetcher function. Receives `showLoading` boolean:
 *               true on initial load, false on background refreshes.
 * @param deps   Dependencies array — polling restarts when any dep changes.
 * @param intervalMs  Polling interval in milliseconds (default 5000).
 */
export function usePolling(
  fn: (showLoading: boolean) => Promise<void>,
  deps: unknown[],
  intervalMs = 5000,
) {
  const fnRef = useRef(fn);
  fnRef.current = fn;

  const stableFn = useCallback(
    (showLoading: boolean) => fnRef.current(showLoading),
    [],
  );

  useEffect(() => {
    stableFn(true);
    const id = setInterval(() => stableFn(false), intervalMs);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stableFn, intervalMs, ...deps]);
}
