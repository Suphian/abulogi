import { Money } from "@/components";
import type { ShopTotals } from "@/domain";
import { useLang } from "@/i18n";
import { Line, StateIcon } from "@/ui";
import { words } from "./strings";

export function Totals({ totals }: { totals: ShopTotals }) {
  const { t } = useLang();
  return (
    <>
      {totals.overdueAgorot !== 0 && <Line icon={<StateIcon shape="stopped" />}
        title={t(words.overdue)} end={<Money agorot={totals.overdueAgorot} />} />}
      <Line icon={<StateIcon shape="empty" />} title={t(words.owed)}
        end={<Money agorot={totals.owedAgorot} />} />
    </>
  );
}
