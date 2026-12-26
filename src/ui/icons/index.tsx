"use client";

import { domMin, LazyMotion } from "motion/react";
import { span as MotionSpan, useAnimationControls } from "motion/react-m";
import { useEffect, useRef } from "react";
import { directional, drawings, fallbackMotion, type IconName } from "./drawings";
import { bindPlayback } from "./playback";

export { iconNames, type IconName } from "./drawings";

const sizes = {
  small: "calc(var(--icon-size) * 0.8)",
  normal: "var(--icon-size)",
  large: "calc(var(--icon-size) * 1.2)",
};

export type IconProps = {
  name: IconName;
  size?: keyof typeof sizes | number;
  play?: boolean;
  label?: string;
};

export function Icon({ name, size = "normal", play = false, label }: IconProps) {
  const host = useRef<HTMLSpanElement>(null);
  const controls = useAnimationControls();
  useEffect(() => {
    if (host.current) return bindPlayback(host.current, controls, play);
  }, [controls, play]);

  const drawing = drawings[name];
  const fallback = "Icon" in drawing;
  const dimension = typeof size === "number" ? size : sizes[size];
  const props = {
    className: directional.has(name) ? "ui-back" : undefined,
    style: { width: dimension, height: dimension },
    focusable: false,
    "aria-hidden": label ? undefined : true,
    "aria-label": label || undefined,
    role: label ? "img" : undefined,
  };

  return (
    <LazyMotion features={domMin} strict>
      <MotionSpan ref={host} className="ui-icon" data-icon={name} initial="rest" animate={controls}
        variants={fallback ? fallbackMotion : undefined}>
        {fallback ? (
          <drawing.Icon {...props} />
        ) : (
          <svg key={name} {...props} viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" overflow="visible">
            {drawing}
          </svg>
        )}
      </MotionSpan>
    </LazyMotion>
  );
}
