/** Sidebar (320) + the desktop's minimum conversation width (480) + margins: below this, the phone layout. */
export const WIDE_MIN = 900;

/** Whether a window this wide gets the desktop-like layout (sidebar + card). Width only, so it follows rotation. */
export function isWideWidth(width: number): boolean {
  return width >= WIDE_MIN;
}

interface Size {
  width: number;
  height: number;
}

/** Whether the app runs in a window smaller than the screen (iPadOS windows, Split View), where window controls sit top-left. */
export function isWindowed(window: Size, screen: Size): boolean {
  return screen.width - window.width >= 1 || screen.height - window.height >= 1;
}
