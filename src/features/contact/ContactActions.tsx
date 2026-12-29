"use client";

import { useRef, useState, type ReactNode } from "react";
import { SimulatedNote } from "@/components";
import { useActor, useAppState } from "@/data";
import type { Actor, AppState } from "@/domain";
import { codeText } from "@/domain/contacts";
import { driverChatsFor, type DriverChat } from "@/domain/driverChat";
import { relayFor, type Relay } from "@/domain/relay";
import { plural, useLang } from "@/i18n";
import { Button, Dialog, Ltr, Row, Stack, Text } from "@/ui";
import { CallNumber, NewMessage } from "@/ui/contact";
import { Icon } from "@/ui/icons";
import { Conversation, messageText } from "../messages/Chat";
import { newMessages, words } from "./strings";

/** The driver's chat with the person receiving this parcel. */
export function recipientChat(state: AppState, actor: Actor, parcelId: string) {
  return driverChatsFor(state, actor).find(c => c.kind === "recipient" && c.parcelId === parcelId);
}

/** A recipient's name is hidden from the driver once the job no longer needs it. */
export function useContactName() {
  const { t, say } = useLang();
  return ({ name }: DriverChat) => typeof name === "string" ? say(name) : t(name ?? words.recipient);
}

/** Show it only while it is open. Whatever it shows counts as read. */
export function ChatSheet({ chat, onClose }: { chat: DriverChat; onClose: () => void }) {
  const { t } = useLang();
  const name = useContactName()(chat);
  return (
    <Dialog open onClose={onClose} closeLabel={t(words.close)}
      title={<><bdi>{name}</bdi>{chat.kind === "recipient" && <> · <Ltr>{chat.parcelId}</Ltr></>}</>}>
      <Conversation thread={chat} />
    </Dialog>
  );
}

function CallSheet({ name, line, onClose }: { name: string; line: Relay; onClose: () => void }) {
  const { t } = useLang();
  return (
    <Dialog open onClose={onClose} title={t(words.callName, { name })} closeLabel={t(words.close)}>
      <Stack gap={2}>
        {/* Not a link, because nothing answers yet. */}
        <CallNumber value={line.number} />
        <div className="print:hidden"><Text>{t(words.code)} <Ltr>{codeText(line.code)}</Ltr></Text></div>
        <Text>{t(words.hidden)}</Text>
        <SimulatedNote>{t(words.pretend)}</SimulatedNote>
      </Stack>
    </Dialog>
  );
}

/**
 * Message, Call and the newest unread message, the same for both sides.
 * Put it in a row that wraps. Children join the buttons. Give it a key when
 * the person can change, so nothing typed for one is left open for the next.
 */
export function ContactActions({ chat, compact, className = "flex flex-wrap gap-2", children }: {
  chat?: DriverChat; compact?: boolean; className?: string; children?: ReactNode;
}) {
  const { t, lang } = useLang();
  const state = useAppState();
  const actor = useActor();
  const name = useContactName();
  const [open, setOpen] = useState<"message" | "call">();
  const message = useRef<HTMLButtonElement>(null);
  const line = chat && relayFor(state, actor, chat.parcelId);
  const label = compact ? "sr-only" : undefined;
  const last = chat?.messages.findLast(m => !m.mine);
  const news = chat?.unread ? plural(chat.unread, newMessages, lang) : "";
  const close = () => setOpen(undefined);
  return (
    <>
      <div className={className}>
        {chat && <Button ref={message} variant="secondary" icon={<Icon name="message" />} onClick={() => setOpen("message")}>
          <span className={label}>{t(chat.closed ? words.messages : words.message)}</span>
        </Button>}
        {line && <Button variant="secondary" icon={<Icon name="call" />} onClick={() => setOpen("call")}>
          <span className={label}>{t(words.call)}</span>
        </Button>}
        {children}
      </div>
      {chat && <>
        <span role="status" className="sr-only">{news}</span>
        {/* This goes away once it's read, so focus comes back to Message. */}
        {news && last && <NewMessage label={news} count={chat.unread} onClick={() => message.current?.click()}>
          {messageText(last, lang)}
        </NewMessage>}
        {open === "message" && <ChatSheet chat={chat} onClose={close} />}
        {line && open === "call" && <CallSheet name={name(chat)} line={line} onClose={close} />}
      </>}
    </>
  );
}

/** The recipient on a stop that is about somewhere else, such as the shop. */
export function RecipientRow({ chat }: { chat: DriverChat }) {
  const { t } = useLang();
  const name = useContactName();
  return (
    <Row>
      <Row gap={2} className="flex-1">
        {chat.name && <Text strong><bdi>{name(chat)}</bdi></Text>}
        <Text tone="muted">{t(words.recipient)}</Text>
      </Row>
      <ContactActions chat={chat} compact />
    </Row>
  );
}
