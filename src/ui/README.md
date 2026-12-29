# UI for screen authors

Import from `@/ui`. The [exports](index.ts) and [prop types](types.ts) are the contract. Pass translated labels, including accessible names. Use layout classes only. All appearance tokens live in [theme.css](theme.css).

## Content and actions

| Component | Props |
| --- | --- |
| `Text` | `as?` (defaults to span), `size?` (small, body, lead, title, display), `tone?` (ink, muted, good, warn, bad), `strong?`, `className?`, children |
| `Ltr` | children, native bdi props. Keeps IDs and references in order. |
| `PhoneNumber` | `value`. The only way to print a mobile number: +970 59 900 0001, on one line. Emails pass through unchanged. It copies without spaces. |
| `Button` | `variant?` (primary, secondary, quiet, danger), `size?` (normal, large), `full?`, `busy?`, `icon?`, children. Defaults to `type="button"`. Use `type="submit"` for a form or `href` for a link. Accepts native props for the selected element. |
| `IconButton` | `label`, `icon`, Button props. Defaults to quiet. |
| `PageHeader` | `title`, `detail?`, `back?: { href, label }`, `actions?` |
| `Section` | `title?`, `detail?`, `actions?`, `id?`, `compact?` for aligned facts and stacked rows, children |
| `Card`, `Divider` | Native div and hr props respectively |
| `Stack`, `Row`, `Grid` | Native div props, `gap?` (number of Tailwind spacing units or CSS length). Grid also accepts `min?` (px or CSS length). |
| `Kbd` | Children, such as `Ctrl K`. The hint does not register a shortcut. |

## Navigation and workspaces

- `AppFrame` supplies the main landmark. Pass `brand`, `sections`, `tabs`, `footer`, `skipLabel`, `moreLabel`, `closeLabel`, optional `banner`, optional `search: { label, onOpen }`, optional `back(above)` and children. Desktop navigation shows all sections. The phone shows up to five tabs, reserving one for More whenever the footer or additional pages need it. The sheet omits links already visible in the tab bar. Pass `null` for an unused footer. `back` answers where a back arrow leads: the page the person came from, or `above`.
- `NavSection` takes `key`, optional `title` and `items`. Each item has `href`, `label`, `icon`, `active` and optional `count`. Use the same href for a section item and its matching tab.
- `Workspace` takes `title`, optional `back: { href, label }` for the page above, `actions`, `bar`, `side`, `width` and children. Use `width="reading"` for forms or text. Full width is the default. Use `width="fill"` for one child that takes all the room left, such as a map: it stretches and does not scroll. The list scrolls below the toolbars on a laptop. On a phone the page scrolls. Avoid another scrolling wrapper around the list.
- Supply `side: { title, closeLabel, onClose, children }` while details are open. Clear it on close. The 372px desktop panel leaves the list interactive. On phones the same contents open in a full-screen modal. Its arrow closes it, or goes back if another page opened it. Set `inlineTitle` when the content supplies its own title beside the back button. Name the panel even if the content starts with a map.

## Grouped rows

`GroupedList` takes `label`, `groups` and an optional `empty` view. Each `LineGroup` has a stable `key`, `title`, `count`, `lines` and optional `icon`, `action` and `startsClosed`. Every line in a group needs its own key. `LineGroup` and `NavSection` are both component names and data types.

`Line` requires `icon` and `title`. Set `stacked` for a person or a place inside a panel, to keep the note under the title on laptops too. Use `href` to navigate or `onSelect()` to open details, and mark the active row with `selected`. Up, Down, Home and End move among visible links and buttons. Enter activates a row. The group heading toggles with Enter or Space.

| Optional props | Use |
| --- | --- |
| `id`, `note`, `tags`, `person` | Short reference, secondary text, tags and avatar. The phone keeps the note under the title. |
| `meta` | Columns of `{ key, value, width?, phone? }`. Width is in pixels. Use matching widths across rows. Columns with `phone: true` join the note on phones. |
| `end`, `endNote` | Aligned value and secondary text. Use `Ltr` for amounts and time ranges. On a phone the value sits above the note. |
| `check`, `action` | Pass `{ label, checked, onChange(checked) }` for multiple selection. Put an independent button or menu in `action`. Keep display cells free of controls. |

## Indicators and detail panels

| Component | Props |
| --- | --- |
| `StateIcon` | `shape` is dashed, empty, third, moving, done, stopped, back or closed. Include a translated `label` unless adjacent text already names the state. |
| `Avatar`, `EmptyAvatar` | Supply `name`, optional `hue` (1–6) and `size` (small or large). The dashed empty version takes a translated `label`. |
| `Tag` | Children and optional `tone`. Keep a short text label beside the dot. |
| `Facts` | `items` of `{ key, label, value }` form a description list. |
| `Progress` | `label`, `value` from 0 to 1, optional `start`, `end`, `startNote`, `endNote`, `status` and `moving`. Reserve moving orange for travel on the road. |
| `Meter` | `label`, `value` from 0 to 1, optional `moving`. A thin bar for one row of a list. Say the same thing in words beside it. |
| `VehicleArt` | `kind` is foot, bicycle, motorbike, car, taxi or van. Pass a translated `label`. The drawing faces the reading direction. |

## Menus

`CommandMenu` is controlled. Supply `open`, `onClose`, `query`, `onQuery`, `label`, `placeholder`, `empty` and `groups` of `{ key, title, items }`. An item has `key`, `title`, `onChoose()` and optional `note`, `icon` and `find`. Put translated aliases in `find`. All query words must occur across the title, note and aliases. Arabic marks and common alef and ya variants are ignored. The screen owns the shortcut, permitted results and what happens on selection. In `onChoose`, close the menu or replace it with another view.

`Menu` takes `label` or `labelledBy`, `trigger`, optional `disabled` and `items` of `{ key, title, note?, icon?, checked?, danger?, onChoose }`. A `note` follows the title more quietly, such as a town after a name. Pass the contents of the trigger, since the component supplies the button. Set `checked` to a boolean for a toggle. Omit it for ordinary actions.

## Theme and map

Set `data-theme` on the document element to `light` or `dark`. Remove it to follow the device. The map reads resolved colors from the same stylesheet and updates when the preference changes. Import `LiveMap` and its geometry helpers from `@/ui/map`, and `Icon` from `@/ui/icons`. The [map contract](map/types.ts) lists route geometry, marker labels, focus and control text. A point with `count` draws a counter for a place that holds things: `icon` for a pickup place, `kind: "area"` for a town drawn as a soft disc, `alert` and `open` for trouble and for nobody assigned, each with a mark or a dashed edge and never color alone. A changed counter plays one short ring, and none under reduced motion. A point without `count` or `state` is a still pin with its `icon`: a package, a shop, someone's home. A vehicle `tag` shows its name and how fresh its position is. Pass `steady` to keep the camera still while markers change, and `note` for a quiet line such as "positions are simulated". The credits stay visible on every map.

`PinMap`, also from `@/ui/map`, lets a person choose one spot. The pin stays in the middle and the map moves under it, by thumb, mouse, tap or arrow keys. `onMove` reports only what the person did. Pass a new `view` object to take them somewhere, and buttons as `children`. `onFail` means there is no map, so offer another way.

## Forms and filters

| Component | Props |
| --- | --- |
| `Field` | `label`, `hint?`, `error?`, `optional?` (translated text), one direct control as the child |
| `TextInput`, `TextArea`, `PasswordInput`, `DayInput`, `TimeInput`, `MoneyInput`, `WeightInput`, `CodeInput` | Native props and change events. Read `event.currentTarget.value`. Money and weight stay strings until the screen parses them. Weight also takes a translated `unit`. Code accepts six digits. |
| `PhoneInput` | Native input props. A flag and code open a short list, and the number groups itself. Callers and forms get the plain number: `0599000001`, or `+972599000001` for another code. `codes` changes the list. `orEmail` also takes an email. |
| `SuggestInput` | Native text input props, `suggestions: { key, title, note? }[]`, `onChoose(key)` and translated `listLabel`, `countText` and `chosenText` for a screen reader. Pass at most five suggestions for the current value, and `control={PhoneInput}` for a number. The arrow keys, Enter and Escape work, and Enter still submits when nothing is highlighted. |
| `SearchInput`, `Checkbox` | Native input props and `label?`. Checkbox also accepts children and uses `checked`. |
| `Select` | Native select props and `options: { value, label, disabled?, group? }[]`. Neighbors with the same `group` sit under that heading. |
| `ChoiceLine` | `label`, `value` in words, native button props. One line that opens a dialog with several choices. |
| `Switch` | `label`, `icon?`, native checkbox props. One line that is on or off. |
| `RadioCards` | `name`, `options: { value, title, detail?, disabled? }[]`, `value?` or `defaultValue?`, `onChange?(value)` |
| `Tabs`, `Chips` | `options: { value, label, disabled?, controls? }[]`, `value`, `onChange(value)`, `label?`. Values are strings. Use `controls` for a panel ID. |
| `Segments` | `options: { value, label, icon? }[]`, `value`, `onChange(value)`, `label`. Two or three views of the same content, such as a list and a map. |
| `FileDrop` | `label`, `accept`, `onText(text, file)`, `onError?(error)`, `disabled?` |

## Data and feedback

Tones for these components are `neutral`, `info`, `good`, `warn` and `bad`.

| Component | Props |
| --- | --- |
| `List`, `ListRow` | List wraps rows. Each row takes `title`, `detail?`, `leading?`, `trailing?`, `href?`, `onClick?`, `selected?`. |
| `DataTable<T>` | `columns: { key, header, cell(row), align?, primary? }[]`, `rows`, `rowKey(row)`, `onRowClick?(row)`, `rowHref?(row)`, `empty?`, `label?`. Use start, center or end alignment. The primary column or first column leads on phones and names the row action. |
| `Pill`, `Stat` | Pill takes `tone`, `icon?`, children. Stat takes `label`, `value`, `detail?`, `tone?`. |
| `BarList` | `items: { label, value, display }[]`. Pass a number for the width and a formatted value for display. |
| `Timeline` | `items: { title, detail?, time, tone?, done? }[]` |
| `Track` | `label`, `groups: { key, title, items: { key, title, detail?, time, state, tone?, icon? }[] }[]`. Use stable keys and display order. Set `state` to `done`, `current` (at most one), or `next`. Supply translated text and formatted times. A detail opens on demand. Icons are decorative. Use `good`, `warn`, or `bad` for tone and include the meaning in the title. |
| `Dialog` | `open`, `onClose()`, `title`, `closeLabel`, children, `footer?`. Set open to false in the close handler. |
| `Notice`, `EmptyState` | Notice takes `tone`, `title`, optional children. EmptyState takes `title`, `detail?`, `action?`. |
| `Skeleton` | `lines?`, `label?`, `className?` |
| `ToastProvider`, `useToast()` | Wrap children once. In a client component use `const toast = useToast()`, then `toast(message, tone?)`. |

## Signatures and QR codes

| Component | Props |
| --- | --- |
| `SignaturePad` | `value`, `onChange(path)`, `label`, `clearLabel`. Store each returned path. Empty and cleared values are `""`. |
| `SignatureView`, `QrCode` | Both take `label`. Pass `path` to SignatureView or `value` to QrCode. |

## Reaching a person

Import these from `@/ui/contact`.

| Component | Props |
| --- | --- |
| `ContactCard` | `label`, `art`, `name`, `detail?`, `id?`, children. The children sit beside the name, or below it when there is no room. |
| `NewMessage`, `NewMark` | `label` with the count in words, `count`, `onClick`. `NewMessage` is a full line and takes the first words as children. `NewMark` fits the `action` of a `Line`. |
| `QuickReplies` | `label`, `options: { key, label, onChoose }[]`. One press sends. The row scrolls sideways on a phone. |
| `CallNumber` | `value`. A number to read, never a link. |
