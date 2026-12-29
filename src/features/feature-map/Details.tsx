import { useAppState } from "@/data";
import { demoPeople } from "@/domain/seed";
import { useLang } from "@/i18n";
import { Divider, Facts, Ltr, Stack, Text } from "@/ui";
import { Actions } from "./Actions";
import type { Item } from "./catalog";
import { areas, statuses, words } from "./strings";

export function Details({ item }: { item: Item }) {
  const { t } = useLang();
  const { users } = useAppState();
  const person = "person" in item && (users.length ? users : demoPeople).find(u => u.id === item.person);
  return (
    <Stack gap={4} className="p-4 lg:pt-14">
      <Text tone="muted"><Ltr>{item.id}</Ltr></Text>
      <Text as="h2" size="title" strong>{t(item.name)}</Text>
      {"choice" in item ? (
        <Stack gap={1}>
          <Text tone="muted">{t(words.choice)}</Text>
          <Text>{t(item.choice)}</Text>
        </Stack>
      ) : (
        <>
          <Facts items={[
            { key: "area", label: t(words.area), value: t(areas[item.area]) },
            { key: "status", label: t(words.status), value: t(statuses[item.status]) },
            { key: "person", label: t(words.person), value: item.parcelId ? t(words.guest)
              : item.route === "/sign-in" ? t(words.signIn) : person && t(person.name) },
            { key: "source", label: t(words.source), value: <>{t(words[item.source])} {item.line}</> },
          ]} />
          {item.note && <Text>{t(item.note)}</Text>}
        </>
      )}
      <Divider />
      <Actions item={item} detail />
    </Stack>
  );
}
