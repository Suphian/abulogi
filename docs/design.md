# Design

Agreed on Dec 25, 2026. The approved picture of it is in `docs/design/`.

**Think like the Linear product team.** A parcel is treated the way they treat an issue: one line in a fast list, a status you read from its icon, and everything else one step away. Borrow the discipline, never their name, logo or assets.

## What makes it this app

- **The list is the product.** Parcels in single-line rows, grouped by where they are: On the way, At the hub, To pick up, Problems, Delivered. Group headers stick while you scroll, show a count and fold.
- **A panel beside the list.** Choosing a row keeps the list in place and opens the parcel or the run next to it: map, driver, progress, facts, timeline. On a phone the same thing opens as its own page.
- **Orange means moving.** Orange is used only for things on the road: the status icon, the route, the progress bar. Never for buttons, links or decoration.
- **The main button is ink on paper**: near-white on dark, near-black on light. One per screen.

## Color

Light and dark both exist and follow the device. A person can choose Light or Dark by hand.

| | Dark | Light |
|---|---|---|
| Behind everything | `#08090a` | `#f4f4f5` |
| Panel | `#101113` | `#ffffff` |
| Chosen row | `#1a1c1f` | `#f3f3f5` |
| Line | `#1f2124` | `#e8e8ea` |
| Text | `#f7f8f8` | `#1b1c1e` |
| Second text | `#b4b8bf` | `#4a4d53` |
| Quiet text | `#8a8f98` | `#6a6e76` |
| Moving | `#ff7a2f` | `#e8590c` |

Yellow waits, green is done, red needs someone. Small text reaches 4.5:1 and icons reach 3:1 in both modes.

## Type

Inter for English, IBM Plex Sans Arabic for Arabic. 13px on laptops and 15px on phones for lists, 16px in inputs. Weight, not size, makes hierarchy: 450, 550, 600. Numbers in columns line up. No tiny uppercase labels.

## Status icons

One 16px circle that fills as the parcel moves, so progress reads without words. The shape differs as well as the color.

| | Shape |
|---|---|
| To check | dashed ring |
| To pick up | empty ring |
| At the hub | a third full, yellow |
| On the way | two thirds full, orange |
| Delivered | solid green with a check |
| Problem | solid red with a cross |
| Coming back | ring with a back arrow |
| Returned, canceled | solid grey |

## Layout

- **Laptop:** quiet sidebar (228px) on the background, then one panel with a thin line and a 10px corner. The panel holds a 45px title bar, a 45px filter bar and the list. The side panel is 372px.
- **Phone:** title, filter chips, the list with two lines per row, and up to five tabs at the bottom.
- With a mouse, rows are 42px and sidebar links 30px. With a finger, every target is at least 44px.

## Speed

`Ctrl K` or `Cmd K` finds a parcel or opens any page. Up and down move through a list, Enter opens, Esc closes. Every shortcut also has something to press.

Motion is short (120 to 180ms) and only shows what changed.
