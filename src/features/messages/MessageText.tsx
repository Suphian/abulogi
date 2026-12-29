import { Fragment } from "react";
import type { Lang } from "@/domain";
import { showTrackingNumber } from "@/domain/trackingNumber";
import { Ltr, PhoneNumber } from "@/ui";
import { ProfileLink } from "@/ui/profile";
import { words } from "./strings";
import { previewMessage, renderMessage, trackingTap, type MessageBody } from "./templates";

export function MessageText({ message, language, links, preview }: {
  message: MessageBody; language: Lang; links?: Map<string, string>; preview?: boolean;
}) {
  const tap = trackingTap(message);
  const number = showTrackingNumber(message.values.tracking ?? "");
  return (preview ? previewMessage : renderMessage)(message, language).split(/\u2066(.*?)\u2069/g)
    .map((part, i) => {
      if (i % 2 === 0) return part;
      const ids = part.split(", ");
      if (!links || !ids.some(id => links.has(id) || id === tap)) {
        return part === number ? <Ltr key={i} className="whitespace-nowrap">{part}</Ltr>
          : <PhoneNumber key={i} value={part} />;
      }
      return <Ltr key={i}>{ids.map((id, index) => {
        const href = id === tap ? message.link : links.get(id);
        return <Fragment key={id}>{index > 0 && words.separator[language]}
          {href ? <ProfileLink href={href}>{id}</ProfileLink> : id}
        </Fragment>;
      })}</Ltr>;
    });
}
