"use client";

import { Business, BusinessDialog } from "./Business";
import Link from "next/link";
import { Money, ShopStatusPill } from "@/components";
import { screens } from "@/components/strings";
import { useNow } from "@/data";
import { boardStatusFor, dayOf, parcelsFor, shopsFor, shopTotals } from "@/domain";
import { hasPayoutAccount } from "@/domain/signup";
import { useLang } from "@/i18n";
import { BarList, Ltr, Text, Workspace } from "@/ui";
import { useDesktop } from "@/ui/frame";
import { Icon } from "@/ui/icons";
import { NewParcelButton } from "./NewParcelButton";
import { filterHref, shipmentSections, type Filter } from "./presentation";
import { shipmentPath, useShop } from "./shop";
import { words } from "./strings";

export function HomeScreen() {
  const { state, actor, shopId, allowed } = useShop();
  const { t } = useLang();
  const desktop = useDesktop();
  const now = useNow();
  const shop = shopsFor(state, actor).find(s => s.id === shopId);
  const totals = shop && shopTotals(state, actor, shop.id, now);
  const needsBank = !!totals && totals.owedAgorot > 0 && !hasPayoutAccount(shop);
  const parcels = parcelsFor(state, actor).filter(p => p.shopId === shopId);
  const boards = new Map(parcels.filter(p => p.status === "submitted")
    .map(p => [p.id, boardStatusFor(state, actor, p.id, now)]));
  const rows = (filter: Filter) => shipmentSections(parcels, filter, "", null, boards).flatMap(group => group.items);
  const waiting = rows("waiting");
  const moving = rows("moving");
  const attention = rows("problem");
  const metrics = [
    [words.pendingPickup, "parcel", waiting.length, filterHref("waiting", "")],
    [words.transit, "truck", moving.length, filterHref("moving", "")],
    ...(desktop ? [[words.problem, "exceptions", attention.length, filterHref("problem", "")] as const] : []),
    [words.returns, "returns", rows("returns").length, filterHref("returns", "")],
    [words.expected, "wallet", totals ? <Money key="amount" agorot={totals.owedAgorot} /> : null, "/shop/payouts"],
  ] as const;
  const issues = attention.slice(0, 3).map(p => (
    <Link key={p.id} className="ui-summary-item" href={shipmentPath(p.id)}>
      {desktop && <Icon name="exceptions" />}
      <span><Ltr>{p.id}</Ltr> · <bdi>{t(p.buyer.locality)}</bdi></span>
      <ShopStatusPill parcel={p} board={boards.get(p.id)} />
      <Icon name="forward" />
    </Link>
  ));

  if (!desktop) return (
    <Workspace title={t(screens.shopHome)} actions={shop &&
      <Text tone="muted" size="small" className="max-w-1/2"><bdi>{t(shop.name)}</bdi></Text>}>
      {shop && <BusinessDialog />}
      <div className="ui-overview ui-phone-overview">
        {attention.length > 0 && <section>
          <h2><Link href={filterHref("problem", "")}>
            {t(words.problem)} <span>{attention.length}</span><Icon name="forward" />
          </Link></h2>
          {issues}
        </section>}
        {parcels.length ? <section>
          <h2><Link href="/shop/shipments">{t(words.allShipments)}<Icon name="forward" /></Link></h2>
          {metrics.map(([label, , amount, href]) => (
            <Link key={href} href={href}>
              <span>{t(label)}
                {href === "/shop/payouts" && needsBank && <Text className="block" tone="warn" size="small">{t(words.addBank)}</Text>}
              </span>
              <strong>{amount}</strong>
            </Link>
          ))}
        </section> : <Text tone="muted">{t(words.empty)}</Text>}
      </div>
    </Workspace>
  );

  const today = dayOf(now);
  const delivered = rows("delivered").filter(p => p.deliveredAt && dayOf(new Date(p.deliveredAt)) === today);
  const bars = [
    [words.finding, waiting.filter(p => p.status === "submitted").length],
    [words.pickup, waiting.filter(p => p.status === "confirmed").length],
    [words.collectedAtShop, moving.filter(p => p.status === "picked_up").length],
    [words.moving, moving.filter(p => p.status === "out_for_delivery").length],
    [words.todayDelivered, delivered.length],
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
            {issues}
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
