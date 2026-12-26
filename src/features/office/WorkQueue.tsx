"use client";

import { useWorkspaceMenu } from "@/components/Shell";
import { EmptyState, List, ListRow, Row, StateIcon, Text } from "@/ui";
import { useOffice } from "./common";
import { expiring } from "./helpers";
import { w } from "./strings";

const links = {
  shortages: "/office/close?status=short",
  matchQueue: "/office/close?status=submitted",
  approveQueue: "/office/settlements?status=prepared&review=1",
  sendQueue: "/office/settlements?status=approved",
  prepareQueue: "/office/settlements?status=ready",
  expiring: "/office/users?status=expiring",
};

export function WorkQueue({ moneyOnly = false }: { moneyOnly?: boolean }) {
  const { t, users, now, allowed } = useOffice();
  const { tasks } = useWorkspaceMenu();
  const counts = {
    ...tasks,
    expiring: !moneyOnly && allowed("resendInvite") ? users.filter(u => expiring(u, now)).length : 0,
  };
  const pending = (Object.keys(links) as (keyof typeof links)[]).filter(key => counts[key]);
  if (!pending.length) return moneyOnly ? null : <EmptyState title={t(w.noTasks)} />;
  return <section>
    <Text as="h2" strong className="px-4 py-3">{t(w.tasks)}</Text>
    <List>
      {pending.map(key => (
        <ListRow key={key} href={links[key]} leading={<StateIcon shape={key === "shortages" ? "stopped" : "empty"} />}
          title={<Row className="justify-between"><span>{t(w[key])}</span><span>{counts[key]}</span></Row>} />
      ))}
    </List>
  </section>;
}
