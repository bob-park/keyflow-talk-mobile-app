/** Sidebar (320) + the desktop's minimum conversation width (480) + margins: below this, the phone layout. */
export const WIDE_MIN = 900;

/** Whether a window this wide gets the desktop-like layout (sidebar + card). Width only, so it follows rotation. */
export function isWideWidth(width: number): boolean {
  return width >= WIDE_MIN;
}
