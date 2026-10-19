export interface ClickSuppressor {
  /** Marks the next click as one to swallow, for at most the time-to-live. */
  arm: () => void;
  /** True when a recently armed click should be swallowed; clears the mark either way. */
  consume: () => boolean;
}

/**
 * A one-shot "swallow the next click" flag that expires. A flag armed for a
 * click that never arrives (a drag-drop fires no click; a mouse-down that
 * is released elsewhere fires none either) must not eat a later, real click.
 */
export function createClickSuppressor(ttlMs: number, now: () => number = () => performance.now()): ClickSuppressor {
  let expiresAt = 0;
  return {
    arm: () => {
      expiresAt = now() + ttlMs;
    },
    consume: () => {
      const swallow = now() < expiresAt;
      expiresAt = 0;
      return swallow;
    },
  };
}
