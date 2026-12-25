import type { LegacyAnimationControls } from "motion/react";

export function bindPlayback(
  icon: HTMLElement,
  controls: Pick<LegacyAnimationControls, "start">,
  play: boolean,
) {
  const target = icon.closest<HTMLElement>('button, a, [role="button"], [role="link"]') ?? icon;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

  function run() {
    if (!reduced.matches) void controls.start("play");
  }

  function interact() {
    if (!target.matches(':disabled, [aria-disabled="true"]')) run();
  }

  function hover(event: PointerEvent) {
    if (event.pointerType === "mouse") interact();
  }

  function press(event: PointerEvent) {
    if (event.button === 0) interact();
  }

  function click(event: MouseEvent) {
    // Keyboard and assistive clicks have no preceding pointer press.
    if (event.detail === 0) interact();
  }

  function reset() {
    // Interrupt the entire variant tree, including delayed strokes.
    if (reduced.matches) void controls.start("rest", { type: false });
  }

  target.addEventListener("pointerenter", hover);
  target.addEventListener("pointerdown", press);
  target.addEventListener("click", click);
  reduced.addEventListener("change", reset);
  if (play) run();

  return () => {
    target.removeEventListener("pointerenter", hover);
    target.removeEventListener("pointerdown", press);
    target.removeEventListener("click", click);
    reduced.removeEventListener("change", reset);
  };
}
