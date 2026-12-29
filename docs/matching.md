# How a shipment finds a driver

**One driver collects and delivers.** A shop sets the fee and chooses pickup now or later. The shipment appears immediately, even at night or for a future date. Each driver sees the shop, pickup and destination towns, whole kilometres between towns, pickup time, parcel size and pay. Exact addresses wait until acceptance.

## Who can take it?

Online drivers need room, coverage of the destination and a suitable vehicle. A shop can choose among walking, bicycle, motorbike, car, taxi and van. Large boxes require a car, taxi or van. Drivers with no vehicle on file can take unrestricted shipments. Dispatch can tell whether the problem is coverage, vehicle or capacity.

A road hold removes the shipment from individual and combined offers. Dispatch can release it after review. If a vehicle change rules out a driver before collection, the shipment goes back on the board. That driver can see it again if the new vehicle fits. Once collected, it stays with the driver.

## What comes first?

- Drivers see nearby jobs together, up to three at a time. Each keeps its own fee. The board weighs total pay against extra time and driving, including detours from accepted work. New stops must fit around existing promises.
- Declining a group leaves each job available separately. Both answers require the terms shown on the card. The first driver to accept the full card wins. The shop gets a notice and shows the pickup QR code. Cancelling before collection alerts the shop and reopens the job for other drivers.
- After five minutes without a taker, the shop can get a suggested increase if an online driver could take the job. For bookings, also wait until two hours before pickup. Only the shop can raise the fee. A raise puts the job first again, including for drivers who declined it. Customers who received tracking get the new total.

## What the driver follows

Offers, dispatch plans and the driver's map use the same stop order. Ready orders at one pickup place and time count as one visit, even with several destinations. A later booking can follow an earlier delivery. A pickup appears before its own delivery, and the delivery becomes actionable once the driver collects the parcel.

The driver sees their delivery fee and the amount to collect. If the shop was already paid for the item, only delivery is due. The shop keeps its original service rate through edits and fee increases.

## Earlier simulation of 720 shipments per option

| Offer rules | Accepted in 5 min | In 30 min | Mean delivery fee |
|---|---:|---:|---:|
| Everyone at once, groups and suggested fees | 48.2% | 62.4% | ₪34.04 |
| Give one driver a head start | 48.6% | 62.5% | ₪33.93 |
| Single jobs only | 22.9% | 28.3% | ₪34.49 |
| Start every job at ₪20 | 16.1% | 32.6% | ₪22.91 |
| Skip the reminder | 48.5% | 56.9% | ₪32.33 |
| Raise automatically within a limit | 52.5% | 63.6% | ₪34.49 |

Grouping made the biggest difference. The head start completed fewer deliveries under all three assumptions about driver earnings. Automatic raises were tested only in the simulation.

**Settings to review.** Group destinations within 5 km. Allow 15 minutes for scheduled pickups. Estimate 30 km/h, 1.35 times straight-line distance and five minutes per stop. Compare pay with ₪0.80/km and ₪0.50/minute.

Start with the area's suggested fee. Add ₪0.85/km beyond 3 km, ₪0.50/kg beyond 2 kg, ₪5 for large boxes, ₪4 for van-only jobs and ₪3 before 07:00 or from 20:00. Answers on similar trips can adjust this by up to 30%. Suggest a 20% increase or the trip estimate, whichever is higher, rounded to whole shekels within the payment limit.
