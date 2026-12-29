# Delivery requirements (Dec 28, 2026)

These count as much as `spec.md`. Where they differ from the spec, these win.

**Moving parcels comes first.** Every shipment shows where it is, who has it, what happens next and whether it will be on time.

- One shipment goes from one pickup place to one drop-off. One driver collects and delivers it. Dispatch can also assign the outside carrier.
- Record the handoffs from the shop to the driver, then to the customer. A failed delivery stays with the same driver for an agreed retry or a signed return to the pickup place.
- Today groups shipments under Finding a driver, Pickup confirmed, Picked up, On the way, Problems and Delivered. Previous bookmarks open the closest current view.

1. **Tracking.** Buyers see the journey on their private page. Shops see the timeline on the parcel.
2. **Payments, part payments and refunds.** The app accounts for when a person paid, paid part, or got money back. The office has one place that shows everything.
   - A driver can take part of the amount, with a reason. Each payment covers any unpaid delivery fee first, then the item. The rest stays open as a balance until it is paid or waived. Admins can turn part payment off.
   - Finance records refunds, with a reason. Refunds come from the shop’s share, including its next payout if already paid. They do not reopen the buyer balance or reduce earned fees.
3. **Live location from phones.** Drivers' phones only, to be confirmed. Dispatch sees where drivers are. A buyer sees their driver on a map once their own stop is next. Until then buyers only see how many stops come before theirs. Drivers are told this where they share their location.
   - Simulated here: there is no server, so a position stays in the browser it came from. A web page can only read the location while it is open on the screen. Following a driver with the phone in a pocket would need a native app.
4. **Quick driver messages.** One tap: on my way, on time, running late, arriving soon, held at a checkpoint, road closed. The buyer and dispatch get it. The list is open.
5. **Language follows the phone.** Arabic when the phone or laptop is set to Arabic, English otherwise. A person can switch by hand, and that choice is remembered on that device.

## Saving changes across tabs

Version 3 uses its own storage key so older tabs leave its data alone. The demo checks the saved revision just before writing. If another tab saved first, it repeats the command on the newer data. A tab can still write between that check and the save. The server must check and save in one database transaction so two drivers cannot take the same job and two people cannot collect the same balance.

## Live map (Dec 25, 2026)

Reference for the functions, **not the look**: https://x.com/AdheebHameed/status/2136137892682735864. The look is in `design.md` and lives only in `src/ui`.

- Dispatch sees each driver's trip, including completed and upcoming stops. Counts show where parcels wait. Maps and distance estimates start at the driver's last position or the middle of their stops.
- Opening a driver shows their vehicle, their load, a way to call or message them, progress from start to end, whether they are on time, and the trip's history.
- Drivers see their own trip and next stop.
- Buyers and shops keep the tracking timeline. A buyer also sees where the package is, and their driver once their own stop is next. They never see other people's stops.
- Positions are simulated in the prototype, and the screen says so.
- Real routing later must know which roads drivers can actually use. Ordinary map routing does not.

## Icons

Animated open-source icons where they help. The sets are Lucide Animated and AnimateIcons. Icons must be easy to swap, like the rest of the look, and stay still when the phone asks for less motion.

## Deploys

No secrets in GitHub. Vercel builds staging from the repo.

## Focus: running the deliveries (Dec 25, 2026)

Suphian looked at the first full version and found too many side features, which made it hard to follow. AbuLogi is **a logistics company's own admin tool**. The people who run the deliveries come first: dispatch and the owner. Shops, drivers and buyers have simple pages that feed it.

1. **Few places to go.** Dispatch and the owner get Today, Parcels, Problems, Drivers, Reports, Money and Settings. Everything else sits inside one of those.
2. **The app proposes, a person decides.** "Plan day" suggests who takes which parcel and in what order, shows what it saves, and changes nothing until dispatch accepts.
3. **Plan estimates are estimates.** They use straight-line distance with a road factor. They do not know about checkpoints or which roads a driver can use, and the screen says so.
4. Before adding a feature, ask whether it helps move a parcel. If not, it goes in the feature map as Later.
5. **The side panel reads in two seconds.** Suphian found it dense and hard to understand. It now shows what was clicked, where it is, whether it is on time and one next step. Tracking stays open. Extra actions are on the parcel’s page or in the menu. The rules are in `design.md`.
6. **One map of the whole day.** Switch Today between the list and map. Both show drivers, pickup places, drop-offs by town, unassigned parcels, late work and problems.
7. **The map is live, within one browser.** Drivers move by themselves, and a pickup, delivery, failed stop, new parcel or driver change made in another tab shows at once on the map and in the open panel. There is still no server, so nothing crosses to another device, and no real vehicle is tracked. Positions are simulated and labeled so.

## Parcel details and photos (Dec 26, 2026)

- **The parcel panel** uses labeled rows in a fixed order. Needs action shows one dispatch task. Details, People and Tracking always follow. The full page shares Details.
- **Tracking stays open** for dispatch, shops, buyers and the office. Show prepaid items separately from delivery due. At the door, delivery comes before payment. A remaining balance has a dotted step until paid or waived. Each viewer sees only authorized payments and refunds.
- **Shop payouts** stay on the separate money timeline. Tracking only shows payment amounts and times the viewer can already see.
- **Package photos** are optional at pickup, at a stop, when finishing delivery and when reporting a problem. A picture taken before pickup stays in the tab until the scan. The driver holding the parcel, its own shop, dispatch in that area, admins and owners can add and see photos. Buyers cannot.
- **Photos stay in this browser.** IndexedDB holds the resized JPEGs. The parcel records who added each picture, when and at which stage. Other tabs pick up the change. Resetting the demo clears saved pictures. The sample for ABU-1020 is labeled separately.

## Planning and follow-up (Dec 26, 2026)

- **Week** on Today shows seven days starting Saturday. Choose a day or a driver to see delivery windows, late work and missing drivers.
- **Parcels** has counted views for open, late, unassigned, money to collect and delivered this week. Sort and filter the list, remove one filter or clear them all. The URL keeps the view.
- **Shop pages** open from a parcel or Settings → Shops. Dispatch, admins and owners see open parcels, requests and past parcels. The balance and Edit follow existing permissions. A shop changes its own contact name, phone, WhatsApp and usual parcel choices in **Shop settings**, behind the gear. A new parcel opens with those choices filled in. A half-typed parcel keeps what it had, and an existing parcel never changes. A new phone or WhatsApp number needs a code.
- **Invoice numbers** come from AbuLogi (Dec 28): INV-1, INV-2 and so on, one above the shop’s highest. New parcel shows the number as text, not as a field to fill in. “Change” lets a shop type its own, which must be unused. A number never changes once the parcel exists.
- **Buyer pages** open from a parcel for the same staff. A parcel ID stays in the URL. Matching uses the normalized phone number within the viewer’s area. Staff see first-try deliveries and landmarks.
- **Messages** groups simulated notices by person. A shop’s questions and dispatch’s answers stay together with links to their parcels. Needs an answer shows open requests.
- **History** in Settings lets admins and owners search by person and kind, inspect recorded changes and download the filtered rows.

## Paperless pickup and the daily run (Dec 28, 2026)

- **Show QR code** on a merchant shipment opens a phone handoff. The QR contains only the parcel ID. An assigned driver scans it or enters the ID, checks the current details and confirms pickup. Scanning alone never moves a parcel. The driver can show the QR while holding it. For identical packages, check the invoice and take a pickup photo. Demo changes only reach other tabs in the same browser.
- **Import orders** under New parcel accepts the first sheet of an Excel workbook or a CSV. Use the template, up to 200 rows with a unique invoice, item price and positive delivery fee. A prepaid price records the shop’s earlier sale. Flag missing fees for review. Review the whole file before saving. Saving publishes every row immediately. Show one QR code at a time. Leave the optional Pickup time column blank for immediate pickup or enter local Hebron time as YYYY-MM-DD HH:mm. Excel dates and ISO timestamps also work.
- **Morning briefing** on Today and Problems links to scheduled work, open returns, driver capacity and expected cash on delivery.
- **Readiness** shows missing directions, unconfirmed buyers, requests to move a delivery and other issues that need attention before departure.
- **At risk** uses the planned travel time and current driver updates to estimate which promised windows may be missed.
- **Road disruptions** groups reported and nearby stops. Dispatch reviews each selection and can resume stops with a shared delivery window. If the revised window is invalid, every hold stays in place. Changes to stop order need their own approval. Notices are simulated.
- **End shift** checks parcels still in the driver's custody alongside the receipts. No money is due on parcels kept for later. Finish the stop or record the parcels staying with the driver, a reason and a handover date. Dispatch can follow up in Problems.
- **Address reuse** offers the last successful drop-off for the same phone number at this shop. The merchant chooses whether to apply it.
- **Payment follow-ups** in Money assign a collector and due date to a remaining balance. This includes unpaid delivery on prepaid items. Due and overdue reminders clear when the balance is paid or waived.
- **Return inspection** records sellable, damaged or missing. A shop can review a claim for a damaged or missing item.

## Vehicles and fragile parcels (Dec 28, 2026)

- **The shop says who may carry a parcel.** One line on the form, “Vehicle: Any”, opens six kinds: on foot, bicycle, motorbike, car, taxi and van. A large or heavy box always needs a car, a taxi or a van.
- **Fragile is a yes or no.** Nobody is asked what is inside. The shop, dispatch and the driver see a word and a picture. The buyer sees neither.
- **The limit is real.** `fits(driver, parcel)` in `src/domain/vehicles.ts` is the one rule. Dispatch sees which drivers fit, Plan day follows it, and the screen says when nobody does. It adds to the area rule. A driver with no vehicle on file gets only parcels anyone may carry. The outside carrier is not limited.
- **A change before pickup** that rules out the chosen driver returns the shipment to Finding a driver. Record the removal and tell the shop and driver. The driver can qualify again without a cancellation on their record. A parcel already with a driver stays there.
- **Staff set a driver’s vehicle** when they invite the driver, or later in Settings → People.

## Phone numbers and contacts (Dec 28, 2026)

- **One field** for every mobile number: a flag and code, then the number, which groups itself: +970 59 900 0001. It takes any common form, typed or pasted. Lists, details and messages print the same form. Saved values, search, CSV files and copied numbers stay plain.
- **056 and 059** work under +970 and +972, and are the same person under both. 050 to 055 and 058 only work under +972. Sources: [Israel’s numbering plan](https://data.gov.il/dataset/israel-numbering-plan) and Jordan’s notices to the ITU.
- **WhatsApp** is the phone unless the person gives another number, which can also be Jordanian (+962). WhatsApp buttons open the number with its own code.
- **A buyer** needs a phone, a WhatsApp number or an email. Any one is enough. Matching uses the phone first, then WhatsApp, then the email.

## Create an account (Dec 28, 2026)

- **Merchants and drivers** can create their own account from Sign in: who they are, a phone and a pretend code, then a few details. An unknown phone or email at sign-in leads to the same steps. People receiving a parcel need no account.
- **A merchant** gives the shop name, their name and a first pickup location: a pin and its town, or the town and a landmark. They can create a parcel right away. The shop adds its bank details on Payouts. A payout cannot be marked as sent before that.
- **A driver** gives their name, vehicle and areas, then sees one waiting screen until an admin or owner approves the request in People. A declined driver can still be approved.
- **Staff accounts stay by invitation.** An invited phone opens its invitation. A phone that already has an account goes to Sign in. One phone has one account.
- **Nothing typed gets lost.** Unfinished details stay in this browser until the account exists. The steps never ask for a password.

## One trip (Dec 28, 2026)

- **Send at any hour.** Publish immediately, even for a scheduled pickup. Use the submission time for an immediate pickup. Reject a specified time in the past or more than 14 days ahead and mark the pickup time field. The window starts at pickup and ends three hours later or at 23:59 that day, whichever comes first. Use local time in Hebron.
- **Finding a driver** (`submitted`) always has no assignee. Online drivers can accept or reject an offer. After five minutes without acceptance, suggest a fee increase if an online driver could take the trip. For scheduled pickups, also wait until two hours before pickup.
- **Pickup confirmed** (`confirmed`) always has an assignee. Driver acceptance and dispatch assignment both confirm pickup and send the shop a simulated `pickup_accepted` notice.
- **Cancel pickup** is available to dispatch and the assigned driver until collection. The driver confirms separately from scanning. Record the cancellation, clear the assignment, return the shipment to the board and send the shop `pickup_cancelled_shop`. Skip that driver on future offers for this shipment.
- **Shop edits** can change any shipment detail while waiting. The invoice remains its permanent reference. Once accepted, a shop can correct the customer's name, contact and directions including the destination pin. Changes to vehicle limits and fragile handling follow the rules above. Lock the pickup place and time, town, parcel size and weight and amounts. A shop cancellation before pickup closes the shipment and tells the assigned driver.
- **Stops** group pickups by place and time. Collect each parcel before its delivery. A later pickup can follow an earlier delivery. A driver records collection before starting delivery. Each delivery or return keeps the same driver.

## Shipment prices and settlement (Dec 28, 2026)

- The shop sets the outstanding item price and delivery fee in whole agorot. The item is zero only for an already-paid item. Delivery must be positive. The maximum applies to their sum. The shop can replace a suggested fee before sending.
- Every delivery needs a receipt. The manifest, simulated buyer messages and driver show one total. A prepaid invoice value is private to the shop and is excluded from the door total.
- Settings starts at 2.5% (250 basis points). A rate change applies to new shipments only. Edits and fee increases keep the original rate. AbuLogi earns its percentage of cumulative receipts, rounded to the nearest agora, halves up. Each installment adds only the change in that rounded amount. Waiving a balance creates no receipt or fee.
- For a ₪200 item and ₪20 delivery the customer pays ₪220, the driver earns ₪20, AbuLogi earns ₪5.50 and the shop gets ₪194.50. For the same prepaid item the customer pays ₪20, the driver earns ₪20 and AbuLogi earns ₪0.50. The shop’s −₪0.50 carries to its next positive transfer. The shop sees each share on its statement.
- Sales reports separate invoice values from payments at the door. They show refunds, driver fees, AbuLogi fees and shop proceeds for deliveries in the selected period. Payouts show the transfers and any outstanding deductions.
- At shift close show cash and bank receipts, fees the driver keeps from cash and the remaining handover. Electronic receipts go directly to AbuLogi. Their fees also come from cash. When cash runs out, finance sees what is owed and marks it paid once, after matching. Record a difference against the expected cash handover and require a reason. Match bank receipts separately. Transfers are simulated.
- A return earns nothing by default. A configured return fee goes from the shop to the driver who brings it back. No AbuLogi commission applies.
- Finance tracks customer payments less refunds as the sum of shop proceeds, driver earnings and AbuLogi earnings. A shortage holds the affected receipts for review. A payout moves the shop’s share from pending to paid without charging either fee again. Owner reports show AbuLogi earnings by delivery area.

## Tracking for the recipient (Dec 28, 2026)

- **Every parcel has a tracking number**, twelve digits in groups of four. It comes from the parcel's own random link, so nobody can work it out from another number or from the ABU number. It never changes.
- **Track a parcel** is public, so it shows only the shop, the steps, the delivery time, the destination town and where the parcel is. Never the recipient, the driver, what is inside or any amount. It accepts spaces, dashes and Arabic digits.
- **The steps** are Finding a driver, Pickup confirmed, picked up, on the way and delivered. A problem, a return and a cancellation are said plainly.
- **Contact driver** shows while a driver has the parcel. It sends the recipient a one-time code, the way tracking was sent, and says where with most of it hidden: +970 •• ••• ••99. The right code opens their private page. The shop and the driver know the recipient's number and email, so those prove nothing.
- **A code** works once, for five minutes, for one parcel and only in the tab that asked. A new code cancels it, and so does correcting the contact.
- **Limits for each parcel.** Five wrong codes mean a five-minute wait. After ten wrong codes or five codes in all, that way in closes for good, and the page points to the link in the recipient's message and to support. Neither a wait nor a right code starts the count again.
- **The code is pretend.** Nothing is sent, so whoever asks sees it on screen, as at sign-in. It is in no message, history or export, and no other tab or account shows it. The real version has to make, send, count and check the code on the server, and never send it to the page.
- **Sending.** A new parcel sends the number and the private link through WhatsApp, text message or email, whichever was given first in that order. The shop can turn that off. If the delivery fee changes, a recipient who was sent tracking gets the new total.
- **The shop's own message.** **Send** on the parcel opens the shop's own apps with the message written, and **Copy link** copies the address. Both lead to the public page. A shop never gets the private link, because whoever holds it can confirm, refuse or complain as the recipient.
- **Staff.** Dispatch sees the number and the private link. The owner and admins can read the message, but without either.
- **One browser.** There is no server, so on another device both links find nothing. Both pages and the Send window say so until parcels live in a real database.

## Saved customers (Dec 28, 2026)

- **Each shop keeps its own customers:** a name, a phone, WhatsApp or email, and their usual town, landmark and pin. A customer is a contact, not an account. No other shop, driver or office screen can read the list.
- **Sending a parcel or importing orders saves someone new** and fills in what was missing. A detail that is different stays with that parcel, unless the shop ticks “Update … in Customers”.
- **The same phone is the same person.** With different phones, a shared WhatsApp or email only counts when the name matches too.
- **Removing a customer** changes no parcel. Adding the person again brings their past parcels back.

## Pickup locations (Dec 29, 2026)

- **New parcel starts with “Pin this location”** at both ends: where to pick up and where to deliver. The map moves under the pin, so the merchant can be at home or in a taxi. “Use my location” is a button on the map, never the starting point. Pasting a link still works, even without a map. A delivery pin stays when a saved customer is chosen after it.
- **Saved locations** come second, with the default already chosen, so nothing has to be typed. A spot pinned for one parcel stays off the list unless the shop saves it. Imported orders use one saved location for the whole file.
- **Each one is set up once** in Shop settings: a name, a map pin, an optional landmark and a photo. The pin supplies the locality. A store, a warehouse and a home are the same kind of thing. A landmark is needed only without a pin. Data saved before this starts with the shop’s address as its only location.
- **A shop always has one.** The first is part of creating an account, and the last one cannot be removed.
- **A parcel keeps a copy** of its pickup location. The shop can change it until a driver accepts. A correction to a saved location reaches only the parcels still waiting for a driver, and removing one changes no parcel. A return goes back to where the parcel was collected.
- **Drivers** get one stop for each location, with its name, landmark, photo, directions and a Street View link. Google may have no pictures there. Under it, “Deliver to” gives the buyer’s town and landmark.
- **Buyers** never see a pickup location. Its photo stays in the browser that took it.

## Drivers choose when to work (Dec 29, 2026)

- **Online or Offline** is one switch at the top of My stops. Suphian: drivers “might have that app open but they might not want to accept any opportunities.” Only the driver turns it on. Ending the shift, signing out or a suspension turns it off. Offline means no new offers. It never hides or drops a shipment the driver already accepted, and dispatch can still assign anyone.
- **A card** shows pay, parcel sizes, the shop, pickup and delivery towns, whole kilometres between towns and ASAP or the pickup time. One card can hold several shipments. A pin without a town uses the nearest service area. The board uses town centres for both ends, including when ranking cards. The driver gets directions and exact pickup details after accepting.
- **Answering a card** checks the terms again. A changed job needs a fresh answer. Raising the fee brings it back for drivers who declined. The driver opens Deliveries to switch between My jobs and Available. My jobs shows the next action first and keeps the trip map and scanner in Trip options. Tapping a row opens the full stop page. Available shows every eligible offer while online. Its count includes each delivery once, even if a combined trip also includes it. Work accepted for another day waits in the list under its own time, such as “Tomorrow, 10:00”.
- **Dispatch** sees who is online wherever drivers are listed or chosen, and how many shipments still need a driver.

## A shorter parcel form (Dec 28, 2026)

- **Pin first.** The merchant pins the delivery address. The service area comes from the pin and determines pricing, eligible drivers and the daily limit. No town selector is needed for a parcel, a saved customer, a pickup or shop signup. Legacy addresses with a known locality and landmark still work.
- **The merchant’s own pin stays** when they choose a saved customer after it, together with its town and price.
- **A pin we can’t place.** Outside the delivery area, the merchant moves the pin. In a paused area, the town shows as unavailable. The parcel never moves to a neighboring town by itself.
- **Landmark or pin.** A landmark is needed only without a map pin. Printed papers then show the pin’s coordinates.
- **Size and weight, not contents.** AbuLogi no longer asks or shows what is inside. Weight is stored in whole grams, up to 30 kg. Older parcels show “Not set”.
- **Heavy boxes** over 7 kg need a car, taxi or van. The board suggests a fee based on weight, size and trip. The shop can change it.

## Recipient and driver (Dec 28, 2026)

Suphian asked for what Uber does: a recipient can message or call the driver who has their parcel, and neither gets the other's number.

- **Who it is.** From the moment a driver has the job, the private page shows their first name, vehicle and plate. There is no card before that, or while the outside carrier has the parcel.
- **Message.** Each parcel has its own chat, even when one driver has several for the same person. The driver has the same two buttons on the stop and on the next stop, sees new messages there and in the list of stops, and answers with a ready-made update or types. On the road, a ready-made answer is a normal driver update, so tracking and dispatch get it too.
- **Call.** Both sides call a number that belongs to AbuLogi, each with their own code. The line is simulated, and the screen says so.
- **A new driver starts fresh.** A driver who cancels the pickup loses the chat, and so does one whose pickup dispatch takes back. The card goes away until someone else has the job. The next driver cannot see the earlier chat. A new private link starts fresh too.
- **It ends** when the parcel is delivered or returned, or when the shop cancels it. Both can still read it. The shop and support remain the way to get help.
- **Private to those two.** Dispatch cannot read it, the same as the chat between a shop and its customer. Disputes go through support or a complaint. A shop does not see it on its own AbuLogi screens. Anyone who has the private link can open it.
