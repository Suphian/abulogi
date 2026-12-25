import type { Variants } from "motion/react";
import { Children, createElement, isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { Icon, iconNames, type IconName, type IconProps } from "@/ui/icons";
import { drawings, fallbackMotion } from "./drawings";
import { bindPlayback } from "./playback";

function render(name: IconName, props?: Omit<IconProps, "name">) {
  return renderToStaticMarkup(createElement(Icon, { name, ...props }));
}

it.each(iconNames)("renders %s as one decorative, token-sized SVG", name => {
  const html = render(name);
  expect(html.match(/<svg\b/g)).toHaveLength(1);
  expect(html).toMatch(/<(path|circle|rect)\b/);
  expect(html).toContain('aria-hidden="true"');
  expect(html).toContain('stroke="currentColor"');
  expect(html).toContain("width:var(--icon-size)");
  expect(html).not.toMatch(/NaN|Infinity|undefined/);
});

it.each(["parcel", "truck", "checkpoint"] as const)("supports labels and explicit sizes on %s", name => {
  const html = render(name, { label: "Test", size: 28 });
  expect(html).toContain('role="img"');
  expect(html).toContain('aria-label="Test"');
  expect(html).not.toContain("aria-hidden");
  expect(html).toContain("width:28px;height:28px");
  expect(render(name, { size: "small" })).toContain("calc(var(--icon-size) * 0.8)");
});

it("mirrors directional drawings only", () => {
  for (const name of ["route", "undo", "back", "forward", "send", "truck"] as const) {
    expect(render(name)).toContain("ui-back");
  }
  for (const name of ["check", "confirmed", "parcelDelivered", "clock", "call"] as const) {
    expect(render(name)).not.toContain("ui-back");
  }
});

function animations(node: ReactNode): Variants[] {
  const result: Variants[] = [];
  Children.forEach(node, child => {
    if (!isValidElement<{ variants?: Variants; children?: ReactNode }>(child)) return;
    if (child.props.variants) result.push(child.props.variants);
    result.push(...animations(child.props.children));
  });
  return result;
}

it.each(iconNames)("%s has only finite, single-pass animations", name => {
  const drawing = drawings[name];
  const variants = "Icon" in drawing ? [fallbackMotion] : animations(drawing);
  expect(variants.length).toBeGreaterThan(0);
  for (const { play, rest } of variants) {
    expect(rest).toBeDefined();
    expect.assert(typeof play !== "function" && play.transition);
    const { repeat, duration, delay } = play.transition;
    expect(repeat).toBe(0);
    expect(Number.isFinite(duration)).toBe(true);
    expect(Number.isFinite(delay)).toBe(true);
  }
});

afterEach(() => vi.unstubAllGlobals());

function playback({ reduced = false, play = false } = {}) {
  const media = Object.assign(new EventTarget(), { matches: reduced });
  const matchMedia = vi.fn(() => media);
  vi.stubGlobal("window", { matchMedia });
  const target = Object.assign(new EventTarget(), { matches: () => false });
  const icon = { closest: () => target } as unknown as HTMLElement;
  const start = vi.fn(async () => undefined);
  const cleanup = bindPlayback(icon, { start }, play);
  expect(matchMedia).toHaveBeenCalledWith("(prefers-reduced-motion: reduce)");
  function fire(type: string, data: object) {
    target.dispatchEvent(Object.assign(new Event(type), data));
  }
  return { start, fire, media, cleanup };
}

it("plays once per mouse entry, touch press and keyboard click on the surrounding control", () => {
  const { fire, start, cleanup } = playback();
  fire("pointerenter", { pointerType: "mouse" });
  expect(start.mock.calls).toEqual([["play"]]);
  fire("pointerenter", { pointerType: "touch" });
  fire("pointerdown", { pointerType: "touch", button: 0 });
  fire("click", { detail: 1 });
  expect(start).toHaveBeenCalledTimes(2);
  fire("click", { detail: 0 });
  expect(start).toHaveBeenCalledTimes(3);
  cleanup();
  fire("pointerdown", { button: 0 });
  expect(start).toHaveBeenCalledTimes(3);
});

it("plays on request without waiting for interaction", () => {
  const { start, cleanup } = playback({ play: true });
  expect(start.mock.calls).toEqual([["play"]]);
  cleanup();
});

it("suppresses play, hover and press with reduced motion, including live preference changes", () => {
  const { fire, start, media, cleanup } = playback({ play: true, reduced: true });
  fire("pointerenter", { pointerType: "mouse" });
  fire("pointerdown", { button: 0 });
  fire("click", { detail: 0 });
  expect(start).not.toHaveBeenCalled();
  media.matches = false;
  media.dispatchEvent(new Event("change"));
  fire("pointerdown", { button: 0 });
  expect(start.mock.calls).toEqual([["play"]]);
  media.matches = true;
  media.dispatchEvent(new Event("change"));
  expect(start).toHaveBeenLastCalledWith("rest", { type: false });
  cleanup();
});
