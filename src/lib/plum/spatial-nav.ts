/** Small keyboard focus helper for TV remotes and external keyboards. */
export function installSpatialNav(): () => void {
  const selector = 'a[href],button:not([disabled]),input:not([disabled]),[tabindex]:not([tabindex="-1"])';
  const onKeyDown = (event: KeyboardEvent) => {
    if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) return;
    const active = document.activeElement;
    if (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) return;
    const items = Array.from(document.querySelectorAll<HTMLElement>(selector)).filter((item) => {
      const rect = item.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && getComputedStyle(item).visibility !== "hidden";
    });
    if (!items.length) return;
    const current = items.indexOf(active as HTMLElement);
    const currentItem = current >= 0 ? items[current] : undefined; const origin = currentItem?.getBoundingClientRect() ?? null;
    const candidates = items.filter((item) => item !== active).map((item) => {
      const rect = item.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const ox = origin ? origin.left + origin.width / 2 : window.innerWidth / 2;
      const oy = origin ? origin.top + origin.height / 2 : window.innerHeight / 2;
      const dx = x - ox, dy = y - oy;
      const primary = event.key === "ArrowLeft" ? -dx : event.key === "ArrowRight" ? dx : event.key === "ArrowUp" ? -dy : dy;
      const cross = event.key === "ArrowLeft" || event.key === "ArrowRight" ? Math.abs(dy) : Math.abs(dx);
      return { item, primary, score: Math.hypot(dx, dy) + cross * 1.5 };
    }).filter((candidate) => candidate.primary > 0).sort((a, b) => a.score - b.score);
    if (candidates[0]) {
      event.preventDefault();
      candidates[0].item.focus();
    }
  };
  document.addEventListener("keydown", onKeyDown);
  return () => document.removeEventListener("keydown", onKeyDown);
}
