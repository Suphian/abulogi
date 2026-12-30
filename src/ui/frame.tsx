"use client";

import Link from "next/link";
import { createContext, useContext, useId, useSyncExternalStore, type ReactNode } from "react";
import { IconButton } from "./button";
import { OverflowNav } from "./overflow-nav";
import { Icon } from "./icons";
import { PhoneBrand } from "./identity";
import type { AppFrameProps, NavItem, NavSection as Section } from "./types";

const wide = "(min-width: 64rem)";
function subscribe(update: () => void) {
  const media = window.matchMedia(wide);
  media.addEventListener("change", update);
  return () => media.removeEventListener("change", update);
}
export function useDesktop() {
  return useSyncExternalStore(subscribe, () => window.matchMedia(wide).matches, () => true);
}

const Back = createContext<AppFrameProps["back"]>(undefined);
export const HeaderTitle = createContext<string | undefined>(undefined);
export function useBack(above?: string) {
  return useContext(Back)?.(above);
}

function NavLink({ href, label, active, icon, count }: NavItem) {
  const countId = useId();
  return (
    <Link href={href} className="ui-nav-link" aria-current={active ? "page" : undefined}
      data-long-label={label.length > 16 || undefined}
      aria-label={label} aria-describedby={count != null ? countId : undefined}>
      <span className="ui-icon" aria-hidden="true">{icon}</span>
      <span>{label}</span>
      {count != null && <span id={countId} className="ui-count">{count}</span>}
    </Link>
  );
}

export type NavSection = Section;
export function NavSection({ title, items }: NavSection) {
  if (!items.length) return null;
  return (
    <div className="ui-nav-section">
      {title && <h2>{title}</h2>}
      {items.map(item => <NavLink key={item.href} {...item} />)}
    </div>
  );
}

type PreviousFrame = Pick<AppFrameProps, "brand" | "banner" | "children" | "skipLabel"> & {
  nav: readonly NavItem[]; topActions: ReactNode; moreLabel?: string;
};

export function AppFrame(props: AppFrameProps | PreviousFrame) {
  const contentId = useId();
  const desktop = useDesktop();
  const { children, banner, brand, skipLabel } = props;
  const { sections, tabs, footer, search, back, moreLabel, closeLabel, fullWidthBrand, headerTitle }: AppFrameProps = "nav" in props ? {
    ...props, sections: [{ key: "main", items: props.nav }], tabs: props.nav,
    footer: props.topActions, moreLabel: props.moreLabel ?? props.skipLabel,
    closeLabel: props.moreLabel ?? props.skipLabel,
  } : props;
  const visible = tabs.length === 1 ? [] : tabs.slice(0, 5);
  const remaining = sections.map(section => ({
    ...section, items: section.items.filter(item => !visible.some(tab => tab.href === item.href)),
  }));
  const unlisted = tabs.slice(visible.length).filter(tab =>
    !remaining.some(section => section.items.some(item => item.href === tab.href)));
  if (unlisted.length) remaining.push({ key: "overflow", items: unlisted });
  const overflow = footer != null || remaining.some(section => section.items.length);
  const searchButton = search && <IconButton label={search.label} icon={<Icon name="search" />} onClick={search.onOpen} />;
  const heading = headerTitle && <h1 className="ui-brand-title" dir="auto">{headerTitle}</h1>;
  const brandBar = (
    <div className="ui-brand">
      {brand}
      {desktop && heading}
      {searchButton}
    </div>
  );

  return (
    <div className="ui-frame" data-wide-brand={fullWidthBrand || undefined}>
      <a href={`#${contentId}`} className="ui-skip" onClick={event => {
        // Following the link would add a step to the tab's history, between this page and the one before.
        event.preventDefault();
        document.getElementById(contentId)?.focus();
      }}>{skipLabel}</a>
      {fullWidthBrand && <header className="ui-brand-header">{brandBar}</header>}
      <aside className="ui-sidebar">
        {!fullWidthBrand && brandBar}
        <nav>{sections.map(section => <NavSection {...section} key={section.key} />)}</nav>
        {desktop && footer != null && <div className="ui-sidebar-footer">{footer}</div>}
      </aside>
      <div className="ui-frame-body">
        <PhoneBrand brand={<>{banner ?? brand}{!desktop && heading}</>}>
          {searchButton}
          {overflow && !desktop && (
            <OverflowNav label={moreLabel} closeLabel={closeLabel}
              active={remaining.some(s => s.items.some(item => item.active))}>
              {remaining.map(section => <NavSection {...section} key={section.key} />)}
              {footer != null && <div className="ui-sidebar-footer">{footer}</div>}
            </OverflowNav>
          )}
        </PhoneBrand>
        <main className="ui-main" id={contentId} tabIndex={-1}>
          <HeaderTitle.Provider value={headerTitle}>
            <Back.Provider value={back}>{children}</Back.Provider>
          </HeaderTitle.Provider>
        </main>
      </div>
      {visible.length > 0 && (
        <nav className="ui-bottom">
          {visible.map(item => <NavLink key={item.href} {...item} />)}
        </nav>
      )}
    </div>
  );
}
