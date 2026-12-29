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

export function dockSlotGeometry(index: number, iconWidth: number, labelWidth: number, allocation: readonly number[]) {
  'worklet';
  let leading = 0;
  for (let slot = 0; slot < index; slot += 1) leading += allocation[slot];
  return {
    left: TRACK_PADDING + index * iconWidth + labelWidth * leading,
    width: iconWidth + labelWidth * allocation[index],
  };
}
