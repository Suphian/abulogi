# Parcel delivery app MVP

**Southern West Bank, Palestine · Proposed features and access rules**

**One mobile-friendly web app, one login page, four workspaces.** The same order connects the shop, dispatcher, driver and finance team. Each person sees only the actions and data their job requires. Buyers can receive parcels without installing anything or creating an account.

## 1. Login and accounts

| Step | What happens |
|---|---|
| **Set up the company** | Create the first owner account privately and enroll it in two-step verification. The owner adds the service area, operating hours, prices, carrier and staff. |
| **Invite a user** | An admin chooses the role and scope, such as one shop, one delivery area or one driver. Send a single-use invitation to a verified phone or email. Invite each employee individually. No shared passwords or public staff registration. |
| **Sign in** | Merchants and in-house drivers enter their phone number and a one-time code. Staff use an email, password and authenticator code. Use a managed sign-in provider. Verify delivery of codes with local phones before launch. |
| **Open the right home screen** | The system reads the assigned permissions. A merchant lands on My shipments and a driver lands on My stops. Users cannot grant themselves another role. |
| **Recover access** | Provide resend code, forgotten password, lost phone and contact support. Limit failed attempts and expire old codes. Verify a changed number through an existing trusted contact and revoke old sessions. |
| **Manage access** | Allow users to sign out on one or all devices. Expire unused invitations. Let admins suspend and reactivate accounts. Require fresh verification for sensitive changes. Record who changed roles, payout details or money records and when. |

## 2. Features by workspace

| Workspace | Screens | What users can do |
|---|---|---|
| **Merchant** | Home, New parcel, My shipments, Returns, My payouts | Create an order with buyer, phone, locality, landmark, optional map pin, package size, invoice and amount due. Choose prepaid or payment on delivery. Request pickup, show the parcel QR code from the phone, edit or cancel before pickup, track status, request help, inspect returns and download statements. Each shop sees only its own orders. After pickup, a cancellation becomes a return request. |
| **Dispatch and support** | Today’s route, Pickup queue, Parcel details, Exceptions | Verify orders and invoices, confirm delivery windows, check capacity, group stops, assign drivers, print manifests and find an order by ID, phone or shop reference. View the event history, contact buyer or shop, pause an area, schedule a retry, track a return or open a claim. |
| **Driver** | My stops, Stop details, Complete delivery, End shift | See assigned work only. Scan or enter an ID at handoff, call the buyer, open maps, check amount due, record cash or an approved electronic receipt, capture signed proof, report a failure, hand back returns and reconcile cash. Keep an numbered paper receipt fallback when offline. Check for duplicates when reconnecting. Reuse the carrier’s app while it operates the route. |
| **Admin and finance** | Users, Rates and zones, Daily close, Settlements, Reports | Admins manage accounts, shops, drivers, areas, pricing, cutoffs and limits. Finance matches receipts to orders, flags shortages, verifies merchant transfers and exports statements. Owners see volume, on-time delivery, failed attempts, reasons and profit by route. Grant admin, finance preparation and payout approval separately. |

**Buyer experience · no login.** Send a private confirmation through an approved channel such as WhatsApp Business or SMS. Include the shop, delivery window, exact amount due and support number. Let the buyer confirm, clarify directions, reschedule or refuse. Use phone calls as a fallback. Offer a private tracking link later if needed.

## 3. What ties the app together

- **One parcel ID** appears in the QR code, pickup list, driver screen, signed receipt and merchant payout. Block duplicate submissions and duplicate payment records.
- **Two timelines** show where the parcel is and where the money is. A parcel can be delivered while the shop is still waiting for payment.
- **Delivery flow** goes from submitted to confirmed, picked up, out for delivery and delivered. An unsuccessful stop needs a reason and an owner. Schedule one confirmed retry or document return to the shop. Access disruptions stay on hold.
- **Payment flow** distinguishes prepaid, cash and electronic payment. Record the exact amount, receipt, reconciliation and confirmed payout. Display shipping fees separately. Prevent anyone from approving their own payout batch.
- **Shared essentials** include Arabic right-to-left screens, phone-friendly forms, search, filters, alerts, timestamps, protected proof of delivery, an audit history and controlled exports.

## 4. Notifications

| Trigger | Who gets notified | What they see |
|---|---|---|
| Pickup accepted | Merchant | Parcel ID, pickup window and link to the pickup QR code |
| Driver assigned | Driver | New stops and delivery windows |
| Out for delivery | Buyer | Time window, amount due and contact option |
| Delay or failed attempt | Dispatch, merchant and buyer | Reason appropriate to each person, next action and revised timing |
| Delivered or returned | Merchant | Time, outcome and authorized proof |
| Payout confirmed or overdue | Merchant and finance | Orders covered, amount, status and transfer reference when available |

## 5. What to build first

1. **Accounts, merchant form and dispatch board.** A shop submits an order, shows the pickup QR code and sees status. Dispatch assigns it and manages problems.
2. **Delivery and daily close.** Connect the carrier’s driver and point-of-sale tools through a secure report or import. Match each order to its proof and payment. Use the carrier’s own driver logins until we run our own fleet.
3. **Merchant statements and owner reports.** Show delivered, returned, collected, owed, paid and overdue amounts. Test that one merchant cannot see another’s information.

**Launch test.** A shop enters a ₪150 shoe order. Dispatch confirms it, the driver collects ₪150 and records a signature, and the shop sees “Delivered · payout pending.” Finance matches the carrier transfer before the status becomes “Paid.” Nobody retypes the order or adds another delivery charge at the door.
