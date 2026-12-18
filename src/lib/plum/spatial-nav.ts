// Arrow-key focus movement for Android TV remotes and keyboards.
type Dir = "ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select, textarea, [tabindex]:not([tabindex="-1"]), [role="slider"]';

function visible(el: HTMLElement) {
  const r = el.getBoundingClientRect();
  if (r.width === 0 || r.height === 0) return false;
  const style = window.getComputedStyle(el);
  return style.visibility !== "hidden" && style.display !== "none";
}

export function moveFocus(dir: Dir): boolean {
  const current = document.activeElement as HTMLElement | null;
  const scope: ParentNode = current?.closest("[data-nav-scope]") ?? document;
  const items = Array.from(scope.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => el !== current && visible(el) && !el.closest("[inert]"),
  );
  if (!current || current === document.body) {
    const first = items.find((el) => el.getBoundingClientRect().top >= 0);
    first?.focus();
    return !!first;
  }
  const c = current.getBoundingClientRect();
  const cx = c.left + c.width / 2;
  const cy = c.top + c.height / 2;
  let best: HTMLElement | null = null;
  let bestScore = Infinity;
  for (const el of items) {
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const dx = x - cx;
    const dy = y - cy;
    let primary: number;
    let secondary: number;
    if (dir === "ArrowRight") { if (r.left < c.right - 4 && dx <= 4) continue; primary = dx; secondary = Math.abs(dy); }
    else if (dir === "ArrowLeft") { if (r.right > c.left + 4 && dx >= -4) continue; primary = -dx; secondary = Math.abs(dy); }
    else if (dir === "ArrowDown") { if (r.top < c.bottom - 4 && dy <= 4) continue; primary = dy; secondary = Math.abs(dx); }
    else { if (r.bottom > c.top + 4 && dy >= -4) continue; primary = -dy; secondary = Math.abs(dx); }
    if (primary <= 0) continue;
    const score = primary + secondary * 2.5;
    if (score < bestScore) { bestScore = score; best = el; }
  }
  if (best) {
    best.focus({ preventScroll: true });
    best.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
    return true;
  }
  return false;
}

export function installSpatialNav() {
  const onKey = (e: KeyboardEvent) => {
    if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) return;
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    const t = e.target as HTMLElement | null;
    if (t) {
      const tag = t.tagName;
      if (tag === "TEXTAREA" || tag === "SELECT") return;
      if (tag === "INPUT" && (e.key === "ArrowLeft" || e.key === "ArrowRight")) return;
      if (t.getAttribute("role") === "slider" && (e.key === "ArrowLeft" || e.key === "ArrowRight")) return;
      if (t.closest("[data-own-arrows]")) return;
      if (t.closest('[role="menu"],[role="listbox"],[role="dialog"]')) return;
    }
    if (moveFocus(e.key as Dir)) e.preventDefault();
  };
  window.addEventListener("keydown", onKey);
  return () => window.removeEventListener("keydown", onKey);
}