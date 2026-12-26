# Design

Agreed on Dec 25, 2026. The approved picture of it is in `docs/design/`.

**Think like the Linear product team.** A parcel is treated the way they treat an issue: one line in a fast list, a status you read from its icon, and everything else one step away. Borrow the discipline, never their name, logo or assets.

## What makes it this app

- **The list is the product.** Parcels in single-line rows, grouped by where they are: On the way, At the hub, To pick up, Problems, Delivered. Group headers stick while you scroll, show a count and fold.
- **A panel beside the list.** Choosing a row keeps the list in place and opens that parcel or that driver next to it. It answers four things and stops: what is this, where is it, is it on time, what do I do next. On a phone the same thing opens as its own page.
- **The same day as a map.** Today has a List and Map switch. The map shows every driver and what waits at each place, with the same filters and the same panel.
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

## The side panel

What was clicked comes first. One ink button at most. Everything else is one step away.

- **A parcel:** what it is, who holds it, and Late or the problem beside that. Then the one thing dispatch should do, as the ink button. Then the driver, the buyer and the shop, each with call and message. Then the delivery time and the amount to collect. Tracking is one fold. Every other action is in the "…" menu, and "Open parcel" shows the full page.
- **No ink button** when the next move is the driver's. The driver's line says what that move is.
- **A driver:** on time or late, stops done as one bar, the latest update, then the next stop by name. Each later stop is one line that opens to show its parcels. Done stops are one fold. Load, cash and position come after, then the trip history.
- **Nothing chosen** on a wide laptop: every driver in one line each, with a bar. Choosing a parcel always opens the parcel, never its driver.
- **A place** from the map: its parcels, one line each.
- The panel has no map of its own. The map is one click away on Today.
- While the panel carries an ink button, "Plan day" turns quiet, so a screen keeps one main button.

## The day map

- **Where to find it:** the List and Map switch in the title bar on a laptop, the Map tab on a phone. It is a second way to look at Today, so it is not a menu item.
- **What is drawn:** drivers, and one counter for each place where parcels wait: a shop, the hub, a town. A town is drawn at its centre, never at a buyer's door.
- **What stands out:** drivers, a red mark for a problem, a yellow clock for late, a dashed edge for parcels with no driver. Each also has words, so color is never the only sign. Routes stay grey until that driver is chosen.
- **Choosing:** a driver opens the driver, a place with one parcel opens that parcel, a place with more opens its list. The Today filters decide what is drawn.
- **Live:** drivers move along their routes, and a change made in another tab of the same browser shows at once. A changed counter draws one ring, once, and none when the device asks for less motion. The map does not move and the panel does not close under the person using them.
- **How fresh:** each driver's name carries the age of the position. After 5 minutes it is drawn as old, with a dashed edge, a clock and "Last seen".
- Positions are simulated and the map says so. The map credits stay visible, in small quiet text.
- If the map cannot load, the routes, drivers and counters are still drawn, and the list shows the same parcels.

## Speed

`Ctrl K` or `Cmd K` finds a parcel or opens any page. Up and down move through a list, Enter opens, Esc closes. Every shortcut also has something to press.

Motion is short (120 to 180ms) and only shows what changed.
