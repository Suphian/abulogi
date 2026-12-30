import Link from "next/link";
import type { ReactNode } from "react";

type BrandProps = { label: string; href?: string; profile?: string; action?: ReactNode };

export function NotificationToggle({ label, checked, onChange }: {
  label: string; checked: boolean; onChange(value: boolean): void;
}) {
  return <label className="ui-brand-alert" title={label}>
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M18 9a6 6 0 0 0-12 0c0 5-2 6-2 8h16c0-2-2-3-2-8M10 20a2.5 2.5 0 0 0 4 0M12 2v1" />
    </svg>
    <span>{label}</span>
    <input className="ui-switch" type="checkbox" role="switch" aria-label={label}
      checked={checked} onChange={e => onChange(e.target.checked)} />
  </label>;
}

/** With an href, the logo is the way home. */
export function Brand({ label, href, profile, action }: BrandProps) {
  const logo = <span className="ui-lockup" role="img" aria-label={label} />;
  const brand = href ? <Link href={href} className="ui-home-link">{logo}</Link> : logo;
  return profile ? <span className="ui-profile-brand">{brand}<span className="ui-brand-role">{profile}</span>{action}</span> : brand;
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
