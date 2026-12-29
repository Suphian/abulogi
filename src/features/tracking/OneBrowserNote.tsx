import { useLang } from "@/i18n";
import { Text } from "@/ui";
import { words } from "./strings";

/** Delete this file and its three uses once parcels live in a real database. */
export function OneBrowserNote() {
  const { t } = useLang();
  return <Text as="p" size="small" tone="muted">{t(words.oneBrowser)}</Text>;
}
