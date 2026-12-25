import Link from "next/link";
import { useId } from "react";
import { OverflowNav } from "./overflow-nav";
import type { AppFrameProps, NavItem } from "./types";

function NavLink({ href, label, active, icon }: NavItem) {
  return (
    <Link href={href} className="ui-nav-link" aria-current={active ? "page" : undefined}>
      <span className="ui-icon" aria-hidden="true">{icon}</span>
      <span>{label}</span>
    </Link>
  );
}

export function AppFrame({
  brand, nav, topActions, banner, skipLabel, moreLabel, children,
}: AppFrameProps) {
  const contentId = useId();
  const visible = nav.length > 5 ? nav.slice(0, 4) : nav;
  const extra = nav.slice(visible.length);

  return (
    <div className="ui-frame">
      <a href={`#${contentId}`} className="ui-skip">{skipLabel}</a>
      <header className="ui-frame-top">
        <div className="ui-brand">{brand}</div>
        <div className="ui-top-actions">{topActions}</div>
      </header>
      {nav.length > 0 && (
        <nav className="ui-nav">
          {visible.map((link) => <NavLink key={link.href} {...link} />)}
          {extra.length > 0 && (
            <>
              <div className="ui-nav-extra">
                {extra.map((link) => <NavLink key={link.href} {...link} />)}
              </div>
              <OverflowNav
                label={moreLabel}
                accessibleName={moreLabel ?? extra.map(({ label }) => label).join(", ")}
                active={extra.some(({ active }) => active)}
              >
                {extra.map((link) => <NavLink key={link.href} {...link} />)}
              </OverflowNav>
            </>
          )}
        </nav>
      )}
      <div className="ui-frame-body">
        {banner}
        <main className="ui-main" id={contentId} tabIndex={-1}>{children}</main>
      </div>
    </div>
  );
}
