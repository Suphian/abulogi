import type { LinkProps } from "next/link";
import type {
  ComponentPropsWithRef, ComponentPropsWithoutRef, Key, MouseEventHandler,
  ReactElement, ReactNode,
} from "react";
import type { PhoneCode } from "./phone";

export type Tone = "neutral" | "info" | "good" | "warn" | "bad";
export type TextTone = "ink" | "muted" | "good" | "warn" | "bad";
export type TextSize = "small" | "body" | "lead" | "title" | "display";
type Content = { children: ReactNode; className?: string };
export type TextProps = ComponentPropsWithoutRef<"span"> & {
  as?: "span" | "p" | "div" | "strong" | "small" | "h1" | "h2" | "h3" | "h4" | "h5" | "h6";
  size?: TextSize;
  tone?: TextTone;
  strong?: boolean;
};
export type LtrProps = ComponentPropsWithoutRef<"bdi">;

type ButtonStyle = {
  variant?: "primary" | "secondary" | "quiet" | "danger";
  size?: "normal" | "large";
  full?: boolean;
  busy?: boolean;
  icon?: ReactNode;
};
type ButtonControl = ComponentPropsWithRef<"button"> & { href?: undefined };
type LinkControl = ComponentPropsWithRef<"a"> & Pick<LinkProps, "replace" | "onNavigate"> & { href: string; disabled?: boolean };
export type ButtonProps = ButtonStyle & (ButtonControl | LinkControl);
export type IconButtonProps = ButtonProps & { label: string; icon: ReactNode };

export type FieldProps = {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  optional?: string;
  children: ReactElement<Pick<TextInputProps, "id" | "aria-describedby" | "aria-invalid" | "aria-labelledby">>;
  className?: string;
};
export type TextInputProps = ComponentPropsWithRef<"input">;
export type TextAreaProps = ComponentPropsWithRef<"textarea">;
/** Neighbors with the same group sit under that heading. */
export type SelectOption = { value: string; label: string; disabled?: boolean; group?: string };
export type SelectProps = ComponentPropsWithRef<"select"> & {
  options: readonly SelectOption[];
};
export type MoneyInputProps = TextInputProps;
export type WeightInputProps = TextInputProps & { unit: string };
export type PhoneInputProps = TextInputProps & {
  /** Codes to offer, the usual one first. The default is +970 and +972. */
  codes?: readonly PhoneCode[];
  /** For a box that takes an email too. The code appears once a phone is typed. */
  orEmail?: boolean;
};
export type DayInputProps = TextInputProps;
export type TimeInputProps = TextInputProps;
export type CodeInputProps = TextInputProps;
export type PasswordInputProps = TextInputProps;
export type CheckboxProps = TextInputProps & { label?: string };
export type SearchInputProps = TextInputProps & { label?: string };
/** value is what is chosen now, in words. */
export type ChoiceLineProps = ComponentPropsWithRef<"button"> & { label: string; value: string };
export type SwitchProps = TextInputProps & { label: string; icon?: ReactNode };
export type RadioOption<T extends string = string> = {
  value: T;
  title: ReactNode;
  detail?: ReactNode;
  disabled?: boolean;
};
export type RadioCardsProps<T extends string = string> =
  Omit<ComponentPropsWithRef<"fieldset">, "onChange" | "defaultValue"> & {
    name: string;
    options: readonly RadioOption<T>[];
    value?: T;
    defaultValue?: T;
    onChange?: (value: T) => void;
  };
export type FileDropProps = {
  label: string;
  accept: string;
  onText: (text: string, file: File) => void;
  onError?: (error: Error) => void;
  disabled?: boolean;
  className?: string;
  id?: string;
};

type Heading = { title: ReactNode; detail?: ReactNode; actions?: ReactNode };
export type PageHeaderProps = Heading & {
  back?: { href: string; label: string };
};
export type SectionProps = Content & Partial<Heading> & { id?: string; compact?: boolean };
export type CardProps = ComponentPropsWithoutRef<"div">;
/** A numeric gap follows Tailwind spacing (one unit = 0.25rem). */
export type StackProps = CardProps & { gap?: number | string };
export type RowProps = StackProps;
/** Minimum track size, in px if numeric, clamped to the available width. */
export type GridProps = StackProps & { min?: number | string };
export type DividerProps = ComponentPropsWithoutRef<"hr">;

export type ListProps = Content;
export type ListRowProps = {
  title: ReactNode;
  detail?: ReactNode;
  leading?: ReactNode;
  trailing?: ReactNode;
  href?: string;
  onClick?: MouseEventHandler<HTMLButtonElement | HTMLAnchorElement>;
  selected?: boolean;
  className?: string;
};
export type Column<T> = {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  align?: "start" | "center" | "end";
  /** The main identifier, shown first and without a repeated header on phones. */
  primary?: boolean;
};
export type DataTableProps<T> = {
  columns: readonly Column<T>[];
  rows: readonly T[];
  rowKey: (row: T) => Key;
  onRowClick?: (row: T) => void;
  rowHref?: (row: T) => string;
  empty?: ReactNode;
  label?: string;
};

export type PillProps = Content & { tone: Tone; icon?: ReactNode };
export type StatProps = {
  label: ReactNode;
  value: ReactNode;
  detail?: ReactNode;
  tone?: Tone;
};
export type BarItem = { label: ReactNode; value: number; display: ReactNode };
export type BarListProps = { items: readonly BarItem[] };
export type Choice<T extends string = string> = {
  value: T;
  label: ReactNode;
  disabled?: boolean;
  controls?: string;
};
export type TabsProps<T extends string = string> = {
  options: readonly Choice<T>[];
  value: T;
  onChange: (value: T) => void;
  label?: string;
};
export type ChipsProps<T extends string = string> = TabsProps<T>;
export type SegmentsProps<T extends string = string> = {
  full?: boolean;
  options: readonly { value: T; label: string; icon?: ReactNode; count?: number }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
};
export type TimelineItem = {
  title: ReactNode;
  detail?: ReactNode;
  time: ReactNode;
  tone?: Tone;
  done?: boolean;
};
export type TimelineProps = { items: readonly TimelineItem[] };
export type TrackItem = {
  key: Key;
  title: ReactNode;
  detail?: ReactNode;
  time: ReactNode;
  state: "done" | "current" | "next";
  tone?: "good" | "warn" | "bad";
  icon?: ReactNode;
};
export type TrackGroup = { key: Key; title: ReactNode; items: readonly TrackItem[] };
export type TrackProps = { label: string; groups: readonly TrackGroup[] };
export type DialogProps = {
  illustration?: ReactNode;
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  closeLabel: string;
  children: ReactNode;
  footer?: ReactNode;
};
export type NoticeProps = {
  tone: Tone;
  title: ReactNode;
  children?: ReactNode;
};
export type EmptyStateProps = { title: ReactNode; detail?: ReactNode; action?: ReactNode };
export type SkeletonProps = { lines?: number; className?: string; label?: string };
export type ToastProviderProps = { children: ReactNode };
/** const toast = useToast(); toast(message, "good"); */
export type Toast = (message: ReactNode, tone?: Tone, link?: { href: string; signal: AbortSignal }) => void;

export type SignaturePadProps = {
  value: string;
  onChange: (path: string) => void;
  clearLabel: string;
  label: string;
};
export type SignatureViewProps = { path: string; label: string };
export type QrCodeProps = { value: string; label: string };

/** One circle that fills as something moves forward. Shape and color both change. */
export type StateShape = "dashed" | "empty" | "third" | "moving" | "done" | "stopped" | "back" | "closed";
/** Leave label out when the same words are already beside the icon. */
export type StateIconProps = { shape: StateShape; label?: string };
export type AvatarProps = { name: string; hue?: 1 | 2 | 3 | 4 | 5 | 6; size?: "small" | "large" };
/** A dashed circle: nobody yet. */
export type EmptyAvatarProps = { label: string };
export type TagProps = Content & { tone?: Tone };

/** A single line on laptops, two lines on phones. */
export type LineProps = {
  icon: ReactNode;
  id?: ReactNode;
  title: ReactNode;
  note?: ReactNode;
  tags?: ReactNode;
  /** Aligned columns on laptops. Phones show the ones with phone: true, under the title. */
  meta?: readonly { key: string; value: ReactNode; width?: number; phone?: boolean }[];
  /** At the end of the row: an amount, over a time on phones. */
  end?: ReactNode;
  endNote?: ReactNode;
  person?: ReactNode;
  href?: string;
  onSelect?: () => void;
  selected?: boolean;
  /** Shows a checkbox for choosing several. */
  check?: { checked: boolean; label: string; onChange: (checked: boolean) => void };
  /** A menu or a button that does not open the row. */
  action?: ReactNode;
  /** Keep key information visible beside an open panel. */
  priorityNote?: boolean;
  /** Keep the note under the title on laptops too: a person or a place in a panel, not a table row. */
  stacked?: boolean;
};
export type LineGroup = {
  key: string;
  icon?: ReactNode;
  title: string;
  count: number;
  /** Beside the count, such as a select-all button. */
  action?: ReactNode;
  startsClosed?: boolean;
  lines: readonly (LineProps & { key: string })[];
};
/** Sticky headers that fold. Up, Down, Home, End and Enter move through the lines. */
export type GroupedListProps = { label: string; groups: readonly LineGroup[]; empty?: ReactNode };

/** Where a back arrow leads. `go` returns to it in the tab's history. Without `go`, it opens in place of this page. */
export type BackLink = { href: string; label: string; go?: () => void };
/** The whole panel: title bar, filter bar, content, and an optional panel beside it. */
export type WorkspaceProps = {
  title: ReactNode;
  /** The page above. The arrow leads here when the frame does not know where the person came from. */
  back?: { href: string; label: string };
  actions?: ReactNode;
  /** Filter chips and display options. */
  bar?: ReactNode;
  children: ReactNode;
  /** Beside the content on laptops. A full page over it on phones, with a back button. */
  side?: { title: string; inlineTitle?: boolean; closeLabel: string; onClose: () => void; children: ReactNode };
  /** Reading and form pages: a comfortable column with padding. Lists: edge to edge.
   * fill: one child, such as a map, takes all the room that is left and does not scroll. */
  width?: "full" | "reading" | "fill";
};
export type FactsProps = { items: readonly { key: string; label: ReactNode; value: ReactNode }[] };
/** One bar from start to end. value is 0 to 1. moving uses the color for things on the road. */
export type ProgressProps = {
  label: string; value: number; moving?: boolean;
  start?: ReactNode; end?: ReactNode; startNote?: ReactNode; endNote?: ReactNode; status?: ReactNode;
};
/** A thin bar for a row in a list. value is 0 to 1. */
export type MeterProps = { label: string; value: number; moving?: boolean };
/** Every drawing of a vehicle covers all of these. */
export type VehicleShape = "foot" | "bicycle" | "motorbike" | "car" | "taxi" | "van";
/** Side view of a vehicle, drawn. */
export type VehicleArtProps = { kind: VehicleShape; label: string };

export type CommandItem = {
  key: string; title: string; note?: string; icon?: ReactNode;
  /** Other words that should find this, in either language. */
  find?: string; onChoose: () => void;
};
export type CommandMenuProps = {
  open: boolean; onClose: () => void; label: string; placeholder: string; empty: string;
  groups: readonly { key: string; title: string; items: readonly CommandItem[] }[];
  query: string; onQuery: (query: string) => void;
};
export type MenuProps = {
  label?: string; trigger: ReactNode; disabled?: boolean;
  /** Instead of label: the ids of text that is already on the page. */
  labelledBy?: string;
  items: readonly { key: string; title: ReactNode; note?: string; icon?: ReactNode; onChoose: () => void; danger?: boolean; checked?: boolean }[];
};

export type NavItem = {
  href: string; label: string; icon: ReactNode; active: boolean;
  count?: ReactNode;
};
export type NavSection = { key: string; title?: string; items: readonly NavItem[] };
export type AppFrameProps = {
  fullWidthBrand?: boolean;
  headerTitle?: string;
  brand: ReactNode;
  /** The sidebar, in sections. */
  sections: readonly NavSection[];
  /** Up to five for the bottom of a phone. Everything else sits behind "more". */
  tabs: readonly NavItem[];
  /** Beside the name in the sidebar, and at the top of a phone. */
  search?: { label: string; onOpen: () => void };
  /** Where the person came from, or else the page above. Panels on phones ask without a page above. */
  back?: (above?: string) => BackLink | undefined;
  /** At the foot of the sidebar, and inside "more" on phones: person, language, look, prototype tools. */
  footer: ReactNode;
  banner?: ReactNode;
  skipLabel: string;
  moreLabel: string;
  closeLabel: string;
  children: ReactNode;
};
