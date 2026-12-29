"use client";

import { useState } from "react";
import { useActor, useAppState } from "@/data";
import { driverChatsFor } from "@/domain/driverChat";
import { plural, useLang } from "@/i18n";
import { NewMark } from "@/ui/contact";
import { ChatSheet, useContactName } from "./ContactActions";
import { newMessages } from "./strings";

/** Marks the stops whose recipient wrote. Pressing one opens the chat over the list. Render `sheet` once. */
export function useNewMessages() {
  const { lang } = useLang();
  const name = useContactName();
  const [parcelId, setParcelId] = useState("");
  const chats = driverChatsFor(useAppState(), useActor()).filter(c => c.kind === "recipient");
  const shown = chats.find(c => c.parcelId === parcelId);
  return {
    mark(id: string) {
      const chat = chats.find(c => c.parcelId === id);
      return chat?.unread ? <NewMark count={chat.unread} onClick={() => setParcelId(id)}
        label={plural(chat.unread, newMessages, lang) + " · " + name(chat)} /> : undefined;
    },
    sheet: shown && <ChatSheet key={shown.key} chat={shown} onClose={() => setParcelId("")} />,
  };
}
