export const ADD_BUTTON_SIZE = 56;
export const DOCK_GAP = 10;
export const TRACK_PADDING = 4;
export const ACTIVE_LABEL_SPACE = 74;
export const DOCK_HEIGHT = 64;
export const DOCK_TAB_COUNT = 5;

export function shouldStackDock(contentWidth: number, fontScale: number, tabCount: number) {
  const tabSpace = contentWidth - ADD_BUTTON_SIZE - DOCK_GAP - 2 * TRACK_PADDING;
  return tabSpace < 44 * tabCount + ACTIVE_LABEL_SPACE * Math.max(fontScale, 1);
}
