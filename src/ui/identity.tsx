import type { ReactNode } from "react";

export function Brand({ label }: { label: string }) {
  return <span className="ui-lockup" role="img" aria-label={label} />;
}

export function PhoneBrand({ label, action, children }: { label: string; action: ReactNode; children?: ReactNode }) {
  return <div className="ui-phone-brand"><Brand label={label} />{children}{action}</div>;
}

interface MastheadProps {
  label: string;
  badge: string;
  action: ReactNode;
  compact: boolean;
  slogan: string;
}

export function Masthead({ label, badge, action, compact, slogan }: MastheadProps) {
  return (
    <header className="ui-masthead" data-compact={compact}>
      <div className="ui-mast-tools">
        <span>{badge}</span>
        {action}
      </div>
      <Brand label={label} />
      {!compact && <div className="ui-motto">{slogan}</div>}
    </header>
  );
}

export function EntryLayout({ children, shortcuts }: { children: ReactNode; shortcuts: ReactNode }) {
  return (
    <div className="ui-entry">
      {shortcuts}
      <div>{children}</div>
    </div>
  );
}
