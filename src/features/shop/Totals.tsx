import { Money } from "@/components";
import type { ShopTotals } from "@/domain";
import { useLang } from "@/i18n";
import { Line, Stat, StateIcon, Text } from "@/ui";
import { useDesktop } from "@/ui/frame";
import { words } from "./strings";

export function Totals({ totals }: { totals: ShopTotals }) {
  const { t } = useLang();
  if (!useDesktop()) return (
    <div className="px-4 pb-5 pt-2">
      <Stat label={t(words.owed)} value={<Money agorot={totals.owedAgorot} />}
        detail={totals.overdueAgorot !== 0 ?
          <Text tone="bad">{t(words.overdue)} <Money agorot={totals.overdueAgorot} /></Text> : undefined} />
    </div>
  );
  return (
    <>
      {totals.overdueAgorot !== 0 && <Line icon={<StateIcon shape="stopped" />}
        title={t(words.overdue)} end={<Money agorot={totals.overdueAgorot} />} />}
      <Line icon={<StateIcon shape="empty" />} title={t(words.owed)}
        end={<Money agorot={totals.owedAgorot} />} />
    </>
  );
}
