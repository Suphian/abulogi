# Added after the spec (Dec 25, 2026)

These count as much as `spec.md`. Where they differ from the spec, these win.

**First of all: at its core, this is logistics software.** Moving parcels comes first. For every parcel, the app must always answer four questions: where is it, who has it, what moves next, and will it be on time. Shop, buyer and money screens serve that.

- One driver can pick a parcel up and another can deliver it, with the hub in between.
- Every handoff is recorded: shop to driver, driver to hub, hub to driver, driver to buyer, and back again for returns.
- Dispatch opens on the day's flow and each driver's run, not on a list of orders.

1. **Tracking timeline for customers.** Customers know where a package is and where it left from. Buyers see it on their private page, and shops see it on the parcel. The spec had this as "later".
2. **Payments, part payments and refunds.** The app accounts for when a person paid, paid part, or got money back. The office has one place that shows everything.
   - A driver can take part of the amount, with a reason. The rest stays open as a balance until it is paid or waived. Admins can turn part payment off.
   - Finance records refunds, with a reason. A refund after the shop was paid comes out of the shop's next payout.
3. **Live location from phones.** Drivers' phones only, to be confirmed. Dispatch sees where drivers are. Buyers only see how many stops come before theirs.
   - Simulated here: there is no server, so a position stays in the browser it came from. A web page can only read the location while it is open on the screen. Following a driver with the phone in a pocket would need a native app.
4. **Quick driver messages.** One tap: on my way, on time, running late, arriving soon, held at a checkpoint, road closed. The buyer and dispatch get it. The list is open.
5. **Language follows the phone.** Arabic when the phone or laptop is set to Arabic, English otherwise. A person can switch by hand, and that choice is remembered on that device.

## Live map (Dec 25, 2026)

Reference for the functions, **not the look**: https://x.com/AdheebHameed/status/2136137892682735864. The look is in `design.md` and lives only in `src/ui`.

- Dispatch sees drivers on a map, each on the route for their run: the part already driven and the part ahead. Parcels are counted at the place where they wait.
- Opening a driver shows their vehicle, their load, a way to call or message them, progress from start to end, whether they are on time, and the trip's history.
- A driver sees their own route and next stop.
- Buyers and shops keep the tracking timeline. They never see other people's stops.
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
5. **The side panel reads in two seconds.** Suphian found it dense and hard to understand. It now shows what was clicked, where it is, whether it is on time and one next step. The rest is on the parcel's page, in a menu or behind one fold. The rules are in `design.md`.
6. **One map of the whole day.** Today can be read as a list or as a map: every driver, the hub, shops with pickups waiting, deliveries still to make, parcels with no driver, and what is late or a problem. It is a switch on Today, not a new menu item.
7. **The map is live, within one browser.** Drivers move by themselves, and a pickup, delivery, failed stop, new parcel or driver change made in another tab shows at once on the map and in the open panel. There is still no server, so nothing crosses to another device, and no real vehicle is tracked. Positions are simulated and labeled so.
