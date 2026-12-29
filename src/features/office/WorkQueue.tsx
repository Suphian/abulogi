"use client";

import { useWorkspaceMenu } from "@/components/Shell";
import { balanceFollowUpsFor, followUpStages } from "@/domain/balanceFollowUps";
import { EmptyState, List, ListRow, Row, StateIcon, Text } from "@/ui";
import { followUp as f } from "./balances/strings";
import { useOffice } from "./common";
import { expiring } from "./helpers";
import { w } from "./strings";

const links = {
  newDrivers: "/office/users?status=pending",
  shortages: "/office/close?status=short",
  matchQueue: "/office/close?status=submitted",
  approveQueue: "/office/settlements?status=prepared&review=1",
  sendQueue: "/office/settlements?status=approved",
  prepareQueue: "/office/settlements?status=ready",
  expiring: "/office/users?status=expiring",
};

export function WorkQueue({ moneyOnly = false }: { moneyOnly?: boolean }) {
  const { t, users, now, allowed, state, actor } = useOffice();
  const { tasks } = useWorkspaceMenu();
  const counts = {
    ...tasks,
    newDrivers: !moneyOnly && allowed("approveDriver") ? users.filter(u => u.status === "pending").length : 0,
    expiring: !moneyOnly && allowed("resendInvite") ? users.filter(u => expiring(u, now)).length : 0,
  };
  const pending = (Object.keys(links) as (keyof typeof links)[]).filter(key => counts[key]);
  const balances = balanceFollowUpsFor(state, actor, now);
  const reminders = followUpStages.flatMap(stage => {
    const count = balances.filter(item => item.stage === stage).length;
    return count ? [t(f[stage]) + " " + count] : [];
  });
  if (!pending.length && !balances.length) return moneyOnly ? null : <EmptyState title={t(w.noTasks)} />;
  return <section>
    <Text as="h2" strong className="px-4 py-3">{t(w.tasks)}</Text>
    <List>
      {!!balances.length && <ListRow href="/office/money?place=buyersStillOweAgorot"
        leading={<StateIcon shape={balances[0].stage === "overdue" ? "stopped" : "empty"} />}
        title={t(f.title)} detail={reminders.join(t(f.separator))} trailing={balances.length} />}
      {pending.map(key => (
        <ListRow key={key} href={links[key]} leading={<StateIcon shape={key === "shortages" ? "stopped" : "empty"} />}
          title={<Row className="justify-between"><span>{t(w[key])}</span><span>{counts[key]}</span></Row>} />
      ))}
    </List>
  </section>;
}
