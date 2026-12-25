# UI for screen authors

Import from `@/ui`. The [exports](index.ts) and [prop types](types.ts) are the contract. Pass translated labels, including accessible names. Use layout classes only. All appearance tokens live in [theme.css](theme.css).

## Content and actions

| Component | Props |
| --- | --- |
| `Text` | `as?` (defaults to span), `size?` (small, body, lead, title, display), `tone?` (ink, muted, good, warn, bad), `strong?`, `className?`, children |
| `Ltr` | children, native bdi props. Keeps phone numbers, IDs and references in order. |
| `Button` | `variant?` (primary, secondary, quiet, danger), `size?` (normal, large), `full?`, `busy?`, `icon?`, children. Defaults to `type="button"`. Use `type="submit"` for a form or `href` for a link. Accepts native props for the selected element. |
| `IconButton` | `label`, `icon`, Button props. Defaults to quiet. |
| `PageHeader` | `title`, `detail?`, `back?: { href, label }`, `actions?` |
| `Section` | `title?`, `detail?`, `actions?`, `id?`, children |
| `Card`, `Divider` | Native div and hr props respectively |
| `Stack`, `Row`, `Grid` | Native div props, `gap?` (number of Tailwind spacing units or CSS length). Grid also accepts `min?` (px or CSS length). |
| `AppFrame` | `brand`, `nav: { href, label, icon, active }[]`, `topActions`, `banner?`, `skipLabel`, `moreLabel?`, children. Supply a translated overflow caption for more than five destinations. The frame supplies main. |

## Forms and filters

| Component | Props |
| --- | --- |
| `Field` | `label`, `hint?`, `error?`, `optional?` (translated text), one direct control as the child |
| `TextInput`, `TextArea`, `PhoneInput`, `PasswordInput`, `DayInput`, `TimeInput`, `MoneyInput`, `CodeInput` | Native props and change events. Read `event.currentTarget.value`. Money stays a string until the screen parses it. Code accepts six digits. |
| `SearchInput`, `Checkbox` | Native input props and `label?`. Checkbox also accepts children and uses `checked`. |
| `Select` | Native select props and `options: { value, label, disabled? }[]` |
| `RadioCards` | `name`, `options: { value, title, detail?, disabled? }[]`, `value?` or `defaultValue?`, `onChange?(value)` |
| `Tabs`, `Chips` | `options: { value, label, disabled?, controls? }[]`, `value`, `onChange(value)`, `label?`. Values are strings. Use `controls` for a panel ID. |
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

## Drawing and printing

| Component | Props |
| --- | --- |
| `SignaturePad` | `value`, `onChange(path)`, `label`, `clearLabel`. Store each returned path. Empty and cleared values are `""`. |
| `SignatureView`, `QrCode` | Both take `label`. Pass `path` to SignatureView or `value` to QrCode. |
| `LabelSheet` | Wrap only one label's contents. Allow 90 × 140 mm of usable space. Keep the print button outside the sheet. |
