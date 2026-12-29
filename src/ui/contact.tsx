import type { ReactNode } from "react";
import { Button } from "./button";
import { Icon } from "./icons";
import { PhoneNumber } from "./phone-number";
import { Text } from "./text";
import "./contact.css";

/** Who to look for and how to reach them. Children go beside it, or below when there is no room. */
export function ContactCard({ id, label, art, name, detail, children }: {
  id?: string; label: string; art: ReactNode; name: ReactNode; detail?: ReactNode; children: ReactNode;
}) {
  return (
    <section id={id} className="ui-contact" aria-label={label}>
      <span className="ui-contact-art" aria-hidden="true">{art}</span>
      <div className="ui-contact-copy">
        <div>
          <Text as="h2" size="lead" strong>{name}</Text>
          <Text size="small" tone="muted">{label}</Text>
        </div>
        {detail != null && <Text as="div" size="small">{detail}</Text>}
      </div>
      {children}
    </section>
  );
}

/** The newest message nobody has opened yet. Pressing it opens the chat. */
export function NewMessage({ label, count, onClick, children }: {
  label: string; count: number; onClick: () => void; children: ReactNode;
}) {
  return (
    <button type="button" className="ui-new-message" onClick={onClick}>
      <Icon name="message" />
      <span className="sr-only">{label}</span>
      <bdi>{children}</bdi>
      <span className="ui-new-count" aria-hidden="true">{count}</span>
    </button>
  );
}

/** The same, small enough for a line in a list. */
export function NewMark({ label, count, onClick }: { label: string; count: number; onClick: () => void }) {
  return (
    <button type="button" className="ui-new-mark" aria-label={label} title={label} onClick={event => {
      // The mark goes away once the message is read. Its line keeps the place.
      event.currentTarget.closest(".ui-line")?.querySelector<HTMLElement>(".ui-row-action")?.focus({ preventScroll: true });
      onClick();
    }}>
      <span className="ui-new-count"><Icon name="message" />{count}</span>
    </button>
  );
}

/** One press sends it. On a phone the row scrolls sideways. */
export function QuickReplies({ label, options }: {
  label: string; options: { key: string; label: string; onChoose: () => void }[];
}) {
  return (
    <div className="ui-quick" role="group" aria-label={label}>
      {options.map(option => (
        <Button key={option.key} variant="secondary" onClick={option.onChoose}>{option.label}</Button>
      ))}
    </div>
  );
}

/** A number to read. It is never a link. */
export function CallNumber({ value }: { value: string }) {
  return <div className="ui-call-number"><PhoneNumber value={value} /></div>;
}
