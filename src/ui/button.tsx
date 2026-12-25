import { clsx } from "clsx";
import { LoaderCircle } from "lucide-react";
import Link from "next/link";
import type { ButtonProps, IconButtonProps } from "./types";

export function Button({
  variant = "primary", size = "normal", full, busy, icon,
  children, disabled, className, ...control
}: ButtonProps) {
  const inactive = disabled || busy;
  const styleProps = {
    className: clsx("ui-button", full && "w-full", className),
    "data-variant": variant,
    "data-size": size,
    "aria-busy": busy || undefined,
  };
  const content = (
    <>
      {(busy || icon != null) && (
        <span className="ui-icon" aria-hidden="true">
          {busy ? <LoaderCircle className="ui-spinner" /> : icon}
        </span>
      )}
      {children}
    </>
  );

  if (control.href !== undefined) {
    if (inactive) {
      return (
        <a {...control} {...styleProps} role="link" href={undefined} onClick={undefined}
          aria-disabled="true" tabIndex={-1}>
          {content}
        </a>
      );
    }
    return <Link {...control} {...styleProps}>{content}</Link>;
  }

  const { onClick, ...button } = control;
  return (
    <button
      type="button"
      {...button}
      {...styleProps}
      disabled={inactive}
      onClick={onClick && ((event) => {
        // Safari leaves focus elsewhere on pointer clicks. Give dialogs a return target.
        event.currentTarget.focus({ preventScroll: true });
        onClick(event);
      })}
    >
      {content}
    </button>
  );
}

export function IconButton({ label, className, variant = "quiet", ...props }: IconButtonProps) {
  return (
    <Button
      {...props}
      variant={variant}
      aria-label={label}
      title={label}
      className={clsx("ui-icon-button", className)}
    />
  );
}
