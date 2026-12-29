import { useLang } from "@/i18n";
import { Button } from "@/ui";
import { useDesktop } from "@/ui/frame";
import { Icon } from "@/ui/icons";
import { words } from "./strings";

export function NewParcelButton() {
  const { t } = useLang();
  return useDesktop() ? <Button href="/shop/new" icon={<Icon name="add" />}>{t(words.newParcel)}</Button> : null;
}
