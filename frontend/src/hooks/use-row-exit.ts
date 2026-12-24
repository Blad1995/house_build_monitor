"use client";

import * as React from "react";

export const ROW_EXIT_MS = 180;

export function useRowExit() {
  const [exitingIds, setExitingIds] = React.useState<ReadonlySet<number>>(
    () => new Set(),
  );

  const exitThenRemove = React.useCallback(
    async (id: number, remove: () => void) => {
      setExitingIds((current) => {
        const next = new Set(current);
        next.add(id);
        return next;
      });
      await new Promise<void>((resolve) => {
        window.setTimeout(resolve, ROW_EXIT_MS);
      });
      remove();
      setExitingIds((current) => {
        const next = new Set(current);
        next.delete(id);
        return next;
      });
    },
    [],
  );

  const isExiting = React.useCallback(
    (id: number) => exitingIds.has(id),
    [exitingIds],
  );

  return { exitThenRemove, isExiting };
}
