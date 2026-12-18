export interface AnchoredPopoverCoords {
  top: number;
  left: number;
  maxHeight: number;
  placement: "bottom-start" | "bottom-end" | "top-start" | "top-end";
}

/**
 * Computes viewport-clamped coordinates for a fixed anchored popover so it never clips off
 * left/right/bottom/top viewport edges even inside scrolled splitters or 390px viewports.
 */
export function computeAnchoredPopoverPosition(
  triggerRect: DOMRect,
  popoverWidth: number,
  estimatedHeight: number,
  margin = 12
): AnchoredPopoverCoords {
  if (typeof window === "undefined") {
    return { top: triggerRect.bottom + 6, left: triggerRect.left, maxHeight: 420, placement: "bottom-start" };
  }

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const clampedWidth = Math.min(popoverWidth, Math.max(240, vw - margin * 2));

  // Horizontal alignment: align right edge with trigger if closer to right side, then clamp strictly inside [margin, vw - clampedWidth - margin]
  const preferEnd = triggerRect.right + clampedWidth / 2 > vw;
  const rawLeft = preferEnd ? triggerRect.right - clampedWidth : triggerRect.left;
  const left = Math.max(margin, Math.min(vw - clampedWidth - margin, rawLeft));

  const spaceBelow = vh - triggerRect.bottom - margin - 8;
  const spaceAbove = triggerRect.top - margin - 8;

  const openUp = spaceBelow < Math.min(estimatedHeight, 260) && spaceAbove > spaceBelow;
  if (openUp) {
    const maxHeight = Math.max(180, Math.min(estimatedHeight, spaceAbove));
    const top = Math.max(margin, triggerRect.top - maxHeight - 8);
    return {
      top,
      left,
      maxHeight,
      placement: preferEnd ? "top-end" : "top-start",
    };
  }

  const maxHeight = Math.max(180, Math.min(estimatedHeight, spaceBelow));
  const top = Math.min(vh - maxHeight - margin, triggerRect.bottom + 8);
  return {
    top,
    left,
    maxHeight,
    placement: preferEnd ? "bottom-end" : "bottom-start",
  };
}
