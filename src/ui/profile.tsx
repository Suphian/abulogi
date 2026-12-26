import Link from "next/link";
import type { ReactNode } from "react";
import "./profile.css";

export function ProfileLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link className="ui-profile-link" href={href} prefetch={false}>{children}</Link>;
}
