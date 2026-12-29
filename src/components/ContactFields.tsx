"use client";

import { useState, type ReactNode } from "react";
import { useLang } from "@/i18n";
import { Button, Field, PhoneInput, Row, TextInput, type TextInputProps } from "@/ui";
import { Icon } from "@/ui/icons";
import { words } from "./strings";

type Input = TextInputProps & { error?: ReactNode };

const WhatsAppInput = (props: TextInputProps) => <PhoneInput {...props} codes={["970", "972", "962"]} />;
const EmailInput = (props: TextInputProps) => <TextInput {...props} type="email" dir="ltr" />;
const filled = ({ value, defaultValue }: Input) => !!(value ?? defaultValue);

/** The contacts most people can skip. Each is a small button until somebody wants it or it
 * has something in it. Put this after the phone, in the same Stack. */
export function ContactFields({ whatsapp, email }: { whatsapp?: Input; email?: Input }) {
  const { t } = useLang();
  const [wanted, setWanted] = useState<string[]>([]);
  // Focus counts too, so a field stays while its text is being replaced.
  const want = (key: string) => setWanted(keys => keys.includes(key) ? keys : [...keys, key]);
  const contacts = [
    ...(whatsapp ? [{ key: "whatsapp", add: words.otherWhatsapp, label: words.whatsappName, input: whatsapp, Control: WhatsAppInput }] : []),
    ...(email ? [{ key: "email", add: words.email, label: words.email, input: email, Control: EmailInput }] : []),
  ];
  const open = contacts.filter(({ key, input }) => filled(input) || wanted.includes(key));
  const closed = contacts.filter(contact => !open.includes(contact));
  return (
    <>
      {open.map(({ key, label, input: { error, ...input }, Control }) => (
        <Field key={key} label={t(label)} error={error}>
          <Control name={key} autoComplete="off" autoFocus={!filled(input)} onFocus={() => want(key)} {...input} />
        </Field>
      ))}
      {closed.length > 0 && (
        <Row gap={1}>
          {closed.map(({ key, add }) => (
            <Button key={key} variant="quiet" icon={<Icon name="add" />} onClick={() => want(key)}>{t(add)}</Button>
          ))}
        </Row>
      )}
    </>
  );
}

/** For an account, which always has a phone. Blank means WhatsApp is the same number. */
export function WhatsAppField(input: Input) {
  return <ContactFields whatsapp={input} />;
}
