import type { PublicTracking } from "@/domain/publicTracking";
import { holderText, useLang } from "@/i18n";
import { Facts } from "@/ui";
import { words } from "./strings";

/**
 * WHERE THE PACKAGE IS on the public page. Put the shared place view inside this component.
 *
 * Anyone with the number sees this page, so it only ever gets the place: at the shop, with the
 * driver, or delivered in a town. Never pass it a driver's live position or name.
 */
export function PackagePlace({ where, town }: Pick<PublicTracking, "where" | "town">) {
  const { t } = useLang();
  return (
    <Facts items={[{ key: "place", label: t(words.place),
      value: where === "buyer" ? t(words.delivered, { place: t(town) }) : t(holderText[where]) }]} />
  );
}
