import { useLang } from "@/i18n";
import { Button, Row } from "@/ui";
import { Icon } from "@/ui/icons";
import { words } from "./strings";

/** For someone who only has a number. The sign-in page needs just this one line, a little apart
 * from the links that help with an account. */
export function TrackLink() {
  const { t } = useLang();
  return (
    <Row className="justify-center pt-4">
      <Button href="/track" variant="quiet" icon={<Icon name="parcelSearch" />}>{t(words.track)}</Button>
    </Row>
  );
}
