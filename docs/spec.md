# Parcel delivery app MVP

**Southern West Bank, Palestine · Proposed features and access rules**

**One mobile-friendly web app, one login page, four workspaces.** The same order connects the shop, dispatcher, driver and finance team. Each person sees only the actions and data their job requires. Buyers can receive parcels without installing anything or creating an account.

## 1. Login and accounts

| Step | What happens |
|---|---|
| **Set up the company** | Create the first owner account privately and enroll it in two-step verification. The owner adds service areas, the service fee, the carrier and staff. |
| **Invite a user** | An admin chooses the role and scope, such as one shop, one delivery area or one driver. Send a single-use invitation to a verified phone or email. Invite each employee individually. No shared passwords or public staff registration. |
| **Sign in** | Merchants and in-house drivers enter their phone number and a one-time code. Staff use an email, password and authenticator code. Use a managed sign-in provider. Verify delivery of codes with local phones before launch. |
| **Open the right home screen** | The system reads the assigned permissions. A merchant lands on My shipments and a driver lands on My stops. Users cannot grant themselves another role. |
| **Recover access** | Provide resend code, forgotten password, lost phone and contact support. Limit failed attempts and expire old codes. Verify a changed number through an existing trusted contact and revoke old sessions. |
| **Manage access** | Allow users to sign out on one or all devices. Expire unused invitations. Let admins suspend and reactivate accounts. Require fresh verification for sensitive changes. Record who changed roles, payout details or money records and when. |

## 2. Features by workspace

| Workspace | Screens | What users can do |
|---|---|---|
| **Merchant** | Home, New parcel, My shipments, Returns, My payouts | Enter or import the pickup place and time, buyer, phone, town, directions, optional pin, size, item balance and positive delivery fee. Review each share. Send the shipment, show the driver its pickup QR code and follow the shipment. Edit while waiting, fix contact details and directions after acceptance, or cancel until collection. After pickup, ask for a return, inspect it on arrival and request help. Each shop sees its own shipments and statements. |
| **Dispatch and support** | Today, Parcels, Problems, Drivers | Review the briefing, readiness and road disruptions. Follow stops, assign a driver or carrier, edit stop order, print manifests and find parcels by ID, phone or reference. Inspect history, contact the buyer or shop, pause an area, schedule a retry, follow a return or open a claim. |
| **Driver** | Offers, My stops, Stop details, Complete delivery, End shift | Accept or reject offers. See customer details only for assigned work. Collect parcels together at each pickup place, then visit drop-offs in order. Scan the shop’s QR code or enter the ID, check the details and confirm collection. Call the buyer, open maps, collect cash or an approved electronic receipt and capture signed proof. Report failures, hand back returns and reconcile cash after keeping earned fees. Record parcels kept for the next shift. Use numbered paper receipts offline and check for duplicates on reconnect. |
| **Admin and finance** | Users, Service areas, Daily close, Settlements, Reports | Admins manage accounts, shops, drivers, areas and the service fee. Finance matches receipts to orders, flags shortages, settles driver balances, verifies merchant transfers and exports statements. Owners see volume, on-time delivery, failures, reasons and AbuLogi earnings by area. Grant admin, finance preparation and payout approval separately. |

**Buyer experience without a login.** A private tracking link shows where the package is, the shop, delivery window, exact amount due and support number. Show Item, Delivery and Total. Mark an already-paid item Paid. Let the buyer confirm, clarify directions, reschedule or refuse. Messages and carrier links are simulated in the prototype.

## 3. What ties the app together

- **One parcel ID** connects the pickup QR code, board, driver screen, signed receipt and merchant payout. Block duplicate submissions and payment records.
- **Two timelines** show where the parcel is and where the money is. A parcel can be delivered while the shop is still waiting for payment.
- **One trip** starts with Finding a driver. Acceptance changes it to Pickup confirmed. The driver records Picked up, Start delivery and Delivered. A failed stop needs a reason. The same driver handles a single agreed retry or takes the parcel back to the pickup place and records who received it. Access disruptions stay on hold.
- **Payment flow** records one total at the door, in cash or electronically. The customer pays the outstanding item price plus delivery, including when the item was paid earlier. The driver earns delivery. AbuLogi receives 2.5% of the amount collected, rounded to the nearest agora. The shop gets the remainder. Record each receipt, reconciliation and confirmed payout. Prevent anyone from approving their own payout batch.
- **Shared essentials** include Arabic right-to-left screens, phone-friendly forms, search, filters, alerts, timestamps, protected proof of delivery, an audit history and controlled exports.

## 4. Notifications

| Trigger | Who gets notified | What they see |
|---|---|---|
| Pickup accepted or cancelled | Merchant | Parcel ID, pickup QR instructions and delivery window, or a notice that the shipment is back on the board |
| Assignment or cancellation before pickup | Driver | New stops and windows, or which pickup was cancelled |
| Out for delivery | Buyer | Time window, amount due and contact option |
| Delay or failed attempt | Dispatch, merchant and buyer | Reason appropriate to each person, next action and revised timing |
| Delivered or returned | Merchant | Time, outcome and authorized proof |
| Payout confirmed or overdue | Merchant and finance | Orders covered, amount, status and transfer reference when available |

## 5. What to build first

1. **Accounts, merchant form and dispatch board.** Sending puts the shipment on the board immediately. A driver accepts or dispatch assigns it. The shop shows the QR code and follows the shipment.
2. **Delivery and daily close.** Connect the carrier’s driver and point-of-sale tools through a secure report or import. Match each order to its proof and payment. Use the carrier’s own driver logins until we run our own fleet.
3. **Merchant statements and owner reports.** Show delivered, returned, collected, owed, paid and overdue amounts. Test that one merchant cannot see another’s information.

**Launch test.** A shop enters a ₪150 shoe order and ₪20 delivery. The driver collects ₪170 and records a receipt and signature. The shop sees “Delivered · payout pending.” The driver keeps ₪20 and hands over ₪150. Finance matches the handover. AbuLogi earns ₪4.25 and the shop receives ₪145.75 after approval and transfer. If the shoes were paid for earlier, the driver collects and keeps ₪20, and the shop owes ₪0.50 on its next payout.
