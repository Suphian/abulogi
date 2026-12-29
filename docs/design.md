# Design

Agreed on Dec 25, 2026. The approved picture of it is in `docs/design/`.

**Think like the Linear product team.** A parcel is treated the way they treat an issue: one line in a fast list, a status you read from its icon, and everything else one step away. Borrow the discipline, never their name, logo or assets.

## What makes it this app

- **The list is the product.** Parcels in single-line rows, grouped by where they are: Finding a driver, Pickup confirmed, Picked up, On the way, Problems, Delivered. Group headers stick while you scroll, show a count and fold.
- **A panel beside the list.** Choosing a row keeps the list in place and opens that parcel or that driver next to it. It shows what was selected, where it is, whether it is on time and what to do next. On a phone the same thing opens as its own page.
- **Today** switches between List, Map and Week. The map shows every driver and what waits at each place, with the same filters and the same panel.
- **Orange means moving.** Orange is used only for things on the road: the status icon, the trip, the progress bar. Never for buttons, links or decoration.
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
| Finding a driver | dashed ring |
| Pickup confirmed | empty ring |
| Picked up | a third full, yellow |
| On the way | two thirds full, orange |
| Delivered | solid green with a check |
| Problem | solid red with a cross |
| Coming back | ring with a back arrow |
| Returned, canceled | solid grey |

## Layout

- **Laptop:** quiet sidebar (228px) on the background, then one panel with a thin line and a 10px corner. The panel holds a 45px title bar, a 45px filter bar and the list. The side panel is 372px.
- **Phone:** title, filter chips, the list with two lines per row, and up to five tabs at the bottom.
- With a mouse, rows are 42px and sidebar links 30px. With a finger, every target is at least 44px.
- **The arrow beside a title** goes back to the page the person came from, the same as the browser's Back, and its label names that page. If the page was opened directly, the arrow opens the page above it.

## The side panel

The full parcel page uses the panel’s sections in the same order on phones and laptops, followed by Order and any other records. Use plain headings, aligned labels and short values. Keep every detail and contact row in view even when a value is missing. Use “Not set” for an unset time and “None” for an absent update.

1. **Parcel ABU-1020** heads the panel with “Open parcel” and “…” for other actions. Below it, show a small photo or “Add photo”, the size and weight, a status pill and a Late pill when needed. A photo opens the gallery with names, times and stages.
2. **Needs action** appears only when dispatch has a job to do. Name the problem or request in labeled rows. A shop question has “Question from” and “Message”, then one “Answer” button. Give a hold, failed attempt, claim, return, new day or missing driver the same treatment. Show the most urgent one first and give it one primary button.
3. **Details** always has five rows. “Now with” names the actual holder. “Next step” names the move. “Delivery time” gives the promised window or actual delivery time. “Driver update” gives today’s latest message and its age. “Payment” pairs the buyer’s payment status with the amount, or says “Paid to shop” for prepaid orders. The full parcel page uses these same rows.
4. **People** lists Driver, Buyer and Shop. Show “Not assigned” for a missing driver. Include the name, place, link and one contact button where available. The buyer’s contact options include the map.
5. **Tracking** stays open everywhere. At 1440 × 900 the first part of the timeline should be visible for ABU-1020 without scrolling. The last completed step is current. Future steps are dotted.

- **A driver** shows on time or late, stops done as one bar, the latest update, then the next stop by name. Each later stop is one line that opens to show its parcels. Done stops are one fold. Load, cash and position come after, then the trip history.
- **Nothing chosen** on a wide laptop: every driver in one line each, with a bar. Choosing a parcel always opens the parcel, never its driver.
- **A place** from the map: its parcels, one line each.
- The panel has no map of its own. The map is one click away on Today.
- While the panel has a primary button, "Plan day" turns quiet, so a screen keeps one main button.

## The day map

- **Where to find it.** Choose Map in the Today switch or the Map tab on a phone.
- **What is drawn:** drivers, and one counter for each place where parcels wait: a pickup place or a town. A town is drawn at its centre, never at a buyer's door.
- **What stands out:** drivers, a red mark for a problem, a yellow clock for late, a dashed edge for parcels with no driver. Each also has words, so color is never the only sign. Trips stay grey until that driver is chosen.
- **Choosing:** a driver opens the driver, a place with one parcel opens that parcel, a place with more opens its list. The Today filters decide what is drawn.
- **Live:** drivers move along their trips, and a change made in another tab of the same browser shows at once. A changed counter draws one ring, once, and none when the device asks for less motion. The map does not move and the panel does not close under the person using them.
- **How fresh:** each driver's name carries the age of the position. After 5 minutes it is drawn as old, with a dashed edge, a clock and "Last seen".
- Positions are simulated and the map says so. The map credits stay visible, in small quiet text.
- If the map cannot load, the trips, drivers and counters are still drawn, and the list shows the same parcels.

## The recipient's page

The private link in the message, made for a phone. The first screen answers three questions without scrolling: what is happening, where the package is and when it arrives.

- **Order:** tracking number, status and arrival. Then the place in a few words and the map, the driver, what we need an answer to, and the summary. History, notifications and help are folded at the end.
- **The words come before the map,** and stay when the map cannot load. Where a point would be a guess, there are only words.
- **What is drawn:** the package in the middle of the shop's town while it waits there, then the recipient's own place. The driver joins once this stop is next, with the age of the position, and leaves when it is over. Never a route, another stop, or the shop's exact spot, which can be someone's home.
- **The driver stays hidden near other doors.** The car appears once it is 500 m from a door it visited today and 200 m from a pickup or a later customer.
- **Only the driver bringing it is ever shown.** When one cancels, their arrival time is gone at once and the page says "Finding a driver" again. `mayFollow` in `src/domain/whereabouts.ts` is the only rule for this.
- **Summary:** shop, size, address, then item, delivery and total. Never what is inside.
- **Everything once.** Help is only in the last fold. A driver's answer sits beside Message until it is read, then in the status.

## Planning and follow-up

- **Week** shows days and driver counts. Stack the days on a phone. Keep days off quiet and spell out capacity warnings.
- **Parcels** puts counts on the view chips. Keep the active filters removable and the original parcel row and panel in place.
- **Shop and buyer names** open a page with the role, place and one contact button. Open parcels lead, requests follow and past parcels start folded.
- **Messages** shows one row per person, newest first. Read each conversation from oldest to newest. Link the parcel number in the message and offer a reply only on open questions.
- **History** stays in Settings. Use one sentence per change, grouped by day. Open the row for links and the recorded values before and after.

## Recipient and driver

- **The driver card** holds the vehicle, first name and plate, with Message and Call side by side. Keep it that short. When the page has a map, the card goes right under it.
- **A new message** is one line under the buttons with its first words and a count. In the list of stops it is a count at the end of the row. Reading the message clears both.
- **Ready-made answers** sit in one row above the text box. One press sends. On a phone the row scrolls sideways.
- **When it ends,** the text box gives way to one line and Call goes away. The messages stay.

## Speed

`Ctrl K` or `Cmd K` finds a parcel or opens any page. Up and down move through a list, Enter opens, Esc closes. Every shortcut also has something to press.

Motion is short (120 to 180ms) and only shows what changed.
