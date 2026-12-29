import { List } from "./list";
import type { ListProps } from "./types";

/** One question with a few big answers. A tap answers it, so it needs no other button. */
export function ChoiceList({ children }: ListProps) {
  return <div className="ui-choice-list"><List>{children}</List></div>;
}
