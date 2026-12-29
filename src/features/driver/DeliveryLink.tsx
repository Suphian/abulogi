import { MapLink } from "@/components";
import type { Buyer } from "@/domain";
import { useLang } from "@/i18n";
import { words } from "./strings";

/** A town can be viewed on the map. Only offer turn-by-turn directions to a known destination. */
export function DeliveryLink({ buyer }: { buyer: Buyer }) {
  const { t, say } = useLang();
  const areaOnly = buyer.general && !buyer.mapPin;
  const place = [t(buyer.locality), say(buyer.landmark)].filter(Boolean).join(" ");
  return (
    <MapLink directions={!areaOnly} pin={buyer.mapPin} place={place}>
      {t(areaOnly ? words.areaMap : words.navigate)}
    </MapLink>
  );
}
