import { clsx } from "clsx";
import type { LtrProps, TextProps } from "./types";

export function Text({
  as: Tag = "span", size = "body", tone, strong, className, ...props
}: TextProps) {
  return (
    <Tag
      {...props}
      className={clsx("ui-text", `ui-${size}`, strong && "ui-strong", className)}
      data-tone={tone}
    />
  );
}

export function Ltr(props: LtrProps) {
  return <bdi {...props} dir="ltr" />;
}
