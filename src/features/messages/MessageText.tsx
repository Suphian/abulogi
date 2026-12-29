import { Fragment } from "react";
import type { Lang, Message } from "@/domain";
import { Ltr, PhoneNumber } from "@/ui";
import { ProfileLink } from "@/ui/profile";
import { words } from "./strings";
import { previewMessage, renderMessage } from "./templates";

export function MessageText({ message, language, links, preview }: {
  message: Pick<Message, "template" | "values">; language: Lang; links?: Map<string, string>; preview?: boolean;
}) {
  return (preview ? previewMessage : renderMessage)(message, language).split(/\u2066(.*?)\u2069/g)
    .map((part, i) => {
      if (i % 2 === 0) return part;
      const ids = part.split(", ");
      if (!links || !ids.some(id => links.has(id))) return <PhoneNumber key={i} value={part} />;
      return <Ltr key={i}>{ids.map((id, index) => {
        const href = links.get(id);
        return <Fragment key={id}>{index > 0 && words.separator[language]}
          {href ? <ProfileLink href={href}>{id}</ProfileLink> : id}
        </Fragment>;
      })}</Ltr>;
    });
}
