import Link from "next/link";
import type { ReactNode } from "react";

/** With an href, the logo is the way home. */
export function Brand({ label, href }: { label: string; href?: string }) {
  const logo = <span className="ui-lockup" role="img" aria-label={label} />;
  return href ? <Link href={href} className="ui-home-link">{logo}</Link> : logo;
}

export function PhoneBrand({ label, href, action, children }: {
  label: string; href: string; action: ReactNode; children?: ReactNode;
}) {
  return <div className="ui-phone-brand"><Brand label={label} href={href} />{children}{action}</div>;
}

interface MastheadProps {
  label: string;
  href?: string;
  badge: string;
  action: ReactNode;
  compact: boolean;
  slogan: string;
}

export function Masthead({ label, href, badge, action, compact, slogan }: MastheadProps) {
  return (
    <header className="ui-masthead" data-compact={compact}>
      <div className="ui-mast-tools">
        <span>{badge}</span>
        {action}
      </div>
      <Brand label={label} href={href} />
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
