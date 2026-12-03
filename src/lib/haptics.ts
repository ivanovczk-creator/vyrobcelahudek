/** Jemná vibrace pro mobily (tiše se ignoruje tam, kde není podporovaná). */
export function haptic(ms = 15) {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* nic */
  }
}
