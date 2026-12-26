import { clsx } from "clsx";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "./button";
import { Text } from "./text";
import type {
  CardProps, DividerProps, GridProps, PageHeaderProps, RowProps, SectionProps, StackProps,
} from "./types";

function Heading({
  title, detail, actions, page,
}: Partial<PageHeaderProps> & { page?: boolean }) {
  return (
    <div className="ui-heading">
      {(title != null || detail != null) && (
        <div className="min-w-0">
          {title != null && (
            <Text as={page ? "h1" : "h2"} size={page ? "display" : "title"} strong>
              {title}
            </Text>
          )}
          {detail != null && <Text as="div" className="mt-1" tone="muted">{detail}</Text>}
        </div>
      )}
      {actions != null && <Row gap={2}>{actions}</Row>}
    </div>
  );
}

export function PageHeader({ title, detail, actions, back }: PageHeaderProps) {
  return (
    <header className="ui-page-header">
      {back && (
        <Button href={back.href} variant="quiet" icon={<ArrowLeft className="ui-back" />}>
          {back.label}
        </Button>
      )}
      <Heading title={title} detail={detail} actions={actions} page />
    </header>
  );
}

export function Section({ title, detail, actions, className, id, children, compact }: SectionProps) {
  return (
    <section id={id} className={clsx("ui-section", className)} data-compact={compact}>
      {(title != null || detail != null || actions != null) && (
        <Heading title={title} detail={detail} actions={actions} />
      )}
      {children}
    </section>
  );
}

export function Card({ className, ...props }: CardProps) {
  return <div {...props} className={clsx("ui-card", className)} />;
}

function spacing(gap: number | string | undefined) {
  return typeof gap === "number" ? `calc(var(--spacing) * ${gap})` : gap;
}

export function Stack({ gap, style, className, ...props }: StackProps) {
  return (
    <div {...props} className={clsx("ui-stack", className)}
      style={{ gap: spacing(gap), ...style }} />
  );
}

export function Row({ gap, style, className, ...props }: RowProps) {
  return (
    <div {...props} className={clsx("ui-row", className)}
      style={{ gap: spacing(gap), ...style }} />
  );
}

export function Grid({ min = 240, gap, style, className, ...props }: GridProps) {
  const width = typeof min === "number" ? `${min}px` : min;
  return (
    <div
      {...props}
      className={clsx("ui-grid", className)}
      style={{
        gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, ${width}), 1fr))`,
        gap: spacing(gap),
        ...style,
      }}
    />
  );
}

export function Divider({ className, ...props }: DividerProps) {
  return <hr {...props} className={clsx("ui-divider", className)} />;
}

/** The page behind sign-in. Its color is `--color-welcome` in theme.css. */
export function Welcome({ children }: { children: ReactNode }) {
  return <div className="ui-welcome">{children}</div>;
}
