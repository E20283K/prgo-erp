"use client";

import { forwardRef, useCallback, useState } from "react";
import {
  DataEditor,
  type DataEditorProps,
  type DataEditorRef,
  type GridMouseEventArgs,
  type Theme,
} from "@glideapps/glide-data-grid";
import { useWorkspaceStore } from "@/store/workspaceStore";

const HOVER_BG_LIGHT = "#f1f5f9";
const HOVER_BG_DARK = "#232329";

/**
 * DataEditor with a row hover highlight. Drop-in replacement: a caller's own
 * onItemHovered still fires, and its getRowThemeOverride is kept for rows
 * that are not hovered.
 */
export const GridEditor = forwardRef<DataEditorRef, DataEditorProps>(function GridEditor(
  { onItemHovered, getRowThemeOverride, ...props },
  ref
) {
  const isDark = useWorkspaceStore((s) => s.theme === "dark");
  const [hoverRow, setHoverRow] = useState<number | undefined>(undefined);

  const handleItemHovered = useCallback(
    (args: GridMouseEventArgs) => {
      const row = args.location[1];
      setHoverRow(args.kind === "cell" && row >= 0 ? row : undefined);
      onItemHovered?.(args);
    },
    [onItemHovered]
  );

  const rowThemeOverride = useCallback(
    (row: number): Partial<Theme> | undefined => {
      const base = getRowThemeOverride?.(row);
      if (row !== hoverRow) return base;
      const bg = isDark ? HOVER_BG_DARK : HOVER_BG_LIGHT;
      return { ...base, bgCell: bg, bgCellMedium: bg };
    },
    [getRowThemeOverride, hoverRow, isDark]
  );

  return (
    <DataEditor
      ref={ref}
      {...props}
      onItemHovered={handleItemHovered}
      getRowThemeOverride={rowThemeOverride}
    />
  );
});
