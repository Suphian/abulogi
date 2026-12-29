import Link from "next/link";
import type { ReactNode } from "react";

type BrandProps = { label: string; href?: string; profile?: string };

/** With an href, the logo is the way home. */
export function Brand({ label, href, profile }: BrandProps) {
  const logo = <span className="ui-lockup" role="img" aria-label={label} />;
  const brand = href ? <Link href={href} className="ui-home-link">{logo}</Link> : logo;
  return profile ? <span className="ui-profile-brand">{brand}<span className="ui-brand-role">{profile}</span></span> : brand;
}

export function PhoneBrand({ brand, children }: { brand: ReactNode; children: ReactNode }) {
  return <header className="ui-phone-brand">{brand}<div className="ui-phone-tools">{children}</div></header>;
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
