"use client";

import { Business } from "./Business";
import Link from "next/link";
import { Money, ShopStatusPill } from "@/components";
import { screens } from "@/components/strings";
import { useNow } from "@/data";
import { dayOf, parcelsFor, shopsFor, shopTotals } from "@/domain";
import { hasPayoutAccount } from "@/domain/signup";
import { useLang } from "@/i18n";
import { BarList, Ltr, Text, Workspace } from "@/ui";
import { Icon } from "@/ui/icons";
import { NewParcelButton } from "./NewParcelButton";
import { bucket, filterHref, pickupAvailable, shipmentSections, type Filter } from "./presentation";
import { shipmentPath, useShop } from "./shop";
import { words } from "./strings";

export function HomeScreen() {
  const { state, actor, shopId, allowed } = useShop();
  const { t } = useLang();
  const now = useNow();
  const shop = shopsFor(state, actor).find(s => s.id === shopId);
  const totals = shop && shopTotals(state, actor, shop.id, now);
  const needsBank = !!totals && totals.owedAgorot > 0 && !hasPayoutAccount(shop);
  const parcels = parcelsFor(state, actor).filter(p => p.shopId === shopId);
  const rows = (filter: Filter) => shipmentSections(parcels, filter, "", null).flatMap(group => group.items);
  const waiting = rows("waiting");
  const moving = rows("moving");
  const attention = rows("problem");
  const requested = waiting.filter(p => p.pickupRequested).length;
  const ready = waiting.filter(pickupAvailable).length;
  const hub = moving.filter(p => bucket(p) === "hub").length;
  const today = dayOf(now);
  const delivered = rows("delivered").filter(p => p.deliveredAt && dayOf(new Date(p.deliveredAt)) === today);
  const metrics = [
    [words.pendingPickup, "parcel", waiting.length, filterHref("waiting", "")],
    [words.transit, "truck", moving.length, filterHref("moving", "")],
    [words.problem, "exceptions", attention.length, filterHref("problem", "")],
    [words.returns, "returns", rows("returns").length, filterHref("returns", "")],
    [words.expected, "wallet", totals ? <Money key="amount" agorot={totals.owedAgorot} /> : null, "/shop/payouts"],
  ] as const;
  const bars = [
    [words.pendingPickup, waiting.length], [words.hub, hub],
    [words.moving, moving.length - hub], [words.todayDelivered, delivered.length],
  ] as const;

  return (
    <Workspace title={t(screens.shopHome)} actions={allowed("createParcel") && <NewParcelButton />}>
      <div className="ui-overview">
        {shop && <Business name={t(shop.name)} />}
        <div className="ui-metrics">
          {metrics.map(([label, icon, amount, href]) => (
            <Link key={href} href={href}>
              <span><Icon name={icon} />{t(label)}</span>
              <span><strong>{amount}</strong><Icon name="forward" /></span>
            </Link>
          ))}
        </div>
        <div className="ui-summary">
          <section>
            <header>
              <h2>{t(words.problem)}</h2>
              <Link href={filterHref("problem", "")}>{t(words.viewAll)} <Icon name="forward" /></Link>
            </header>
            {!attention.length && !needsBank && <Text tone="muted">{t(words.noAttention)}</Text>}
            {needsBank && (
              <Link className="ui-summary-item" href="/shop/payouts">
                <Icon name="wallet" /><span>{t(words.addBank)}</span><Icon name="forward" />
              </Link>
            )}
            {attention.slice(0, 3).map(p => (
              <Link key={p.id} className="ui-summary-item" href={shipmentPath(p.id)}>
                <Icon name="exceptions" />
                <span><Ltr>{p.id}</Ltr> · <bdi>{t(p.buyer.locality)}</bdi></span>
                <ShopStatusPill parcel={p} />
                <Icon name="forward" />
              </Link>
            ))}
            <Link className="ui-pickup-summary" href={filterHref("waiting", "")}>
              <Icon name="truck" />
              <span><strong>{t(words.pickupSummary)}</strong>
                <span>{t(words.requestedCount, { count: requested })} · {t(words.readyCount, { count: ready })}</span>
              </span>
              <Icon name="forward" />
            </Link>
          </section>
          <section>
            <h2>{t(words.statusChart)}</h2>
            <BarList items={bars.map(([label, value]) => ({ label: t(label), value, display: value }))} />
            <Link href="/shop/shipments">{t(words.allShipments)} <Icon name="forward" /></Link>
          </section>
        </div>
      </div>
    </Workspace>
  );
}
