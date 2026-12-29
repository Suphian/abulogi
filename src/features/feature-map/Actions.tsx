import { useRouter } from "next/navigation";
import { demoLink, signIn, signOut, useAppState, useCurrentUser } from "@/data";
import { errorText, useLang } from "@/i18n";
import { Button, Row, Text, useToast } from "@/ui";
import { destination, discussion, type Item } from "./catalog";
import { words } from "./strings";

export function Actions({ item, detail = false }: { item: Item; detail?: boolean }) {
  const { t, lang } = useLang();
  const state = useAppState();
  const user = useCurrentUser();
  const router = useRouter();
  const toast = useToast();
  const href = "route" in item && (user?.id === item.person ? destination(state, item) : item.route);

  function open() {
    if (!href || !("route" in item)) return;
    if (item.parcelId) {
      const token = demoLink(item.parcelId);
      if (!token) return toast(t(words.unavailable), "bad");
      return router.push("/b/" + encodeURIComponent(token));
    }
    if (href === "/sign-in") {
      if (user) signOut();
    } else if (user?.id !== item.person) {
      const result = signIn(item.person);
      if (!result.ok) return toast(t(errorText[result.error.code]), "bad");
    }
    router.push(href);
  }

  return (
    <Row gap={1}>
      {href && (
        <Button variant={detail ? "primary" : "quiet"} onClick={open}>{t(words.open)}</Button>
      )}
      {detail && href === null && <Text tone="muted">{t(words.unavailable)}</Text>}
      <Button variant={detail ? "secondary" : "quiet"}
        href={discussion(item, lang)} target="_blank" rel="noopener noreferrer">
        {t(words.discuss)}
      </Button>
    </Row>
  );
}
