"use client";

import { useWorkspaceMenu } from "@/components/Shell";
import { screens } from "@/components/strings";
import { useLang } from "@/i18n";
import { Button, Workspace, type WorkspaceProps } from "@/ui";

export function OfficeWorkspace({ title, bar, ...props }: WorkspaceProps) {
  const { t } = useLang();
  const { tabs, current } = useWorkspaceMenu();
  if (!tabs.length || !current?.parent) return <Workspace {...props} title={title} bar={bar} />;
  const group = t(screens[current.parent]);
  return (
    <Workspace {...props} title={props.back ? title : group} bar={<>
      <nav aria-label={group} className="flex w-full flex-wrap gap-1">
        {tabs.map(tab => (
          <Button key={tab.href} href={tab.href} variant={tab === current ? "secondary" : "quiet"}
            aria-current={tab === current ? "page" : undefined}>
            {t(screens[tab.label])}
          </Button>
        ))}
      </nav>
      {bar}
    </>} />
  );
}
