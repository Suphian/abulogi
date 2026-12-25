import { Money } from "@/components";
import { useNow } from "@/data";
import { shopTotals } from "@/domain";
import { useLang } from "@/i18n";
import { Line, StateIcon } from "@/ui";
import { useShop } from "./shop";
import { words } from "./strings";

export function Totals({ home = false }: { home?: boolean }) {
  const { state, actor, shopId } = useShop();
  const { t } = useLang();
  const now = useNow();
  const totals = shopId && shopTotals(state, actor, shopId, now);
  if (!totals) return null;
  const href = home ? "/shop/payouts" : undefined;
  return (
    <>
      <Line icon={<StateIcon shape="empty" />} title={t(words.owed)}
        end={<Money agorot={totals.owedAgorot} />} href={href} />
      <Line icon={<StateIcon shape="done" />} title={t(words.paid)}
        end={<Money agorot={totals.paidAgorot} />} href={href} />
      {!home && <Line icon={<StateIcon shape={totals.overdueAgorot ? "stopped" : "closed"} />}
        title={t(words.overdue)} end={<Money agorot={totals.overdueAgorot} />} />}
    </>
  );
}
