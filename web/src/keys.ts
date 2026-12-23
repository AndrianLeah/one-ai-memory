/** The keyboard, for handlers that act on one key. */

interface KeyPress {
  key: string;
  keyCode: number;
  isComposing?: boolean;
  /** React's event wraps the browser's. */
  nativeEvent?: { isComposing: boolean };
}

/**
 * Whether a key was pressed for itself. While a word is being composed (Japanese, Chinese, Korean),
 * Enter confirms it, Escape gives it up and the arrows choose another: none of them is for the page.
 * Safari ends the composition before its Enter arrives, and only the key code 229 still tells.
 */
export function pressed(event: KeyPress, key: string): boolean {
  return event.key === key && event.keyCode !== 229 && !(event.nativeEvent ?? event).isComposing;
}
