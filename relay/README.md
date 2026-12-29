# AbuLogi voice relay

This service is separate from Next.js. Use Node 24 from the project root with the existing dependencies. The installed `jiti` loader reads the same pure TypeScript rules as the app. No secrets or network account are needed to run these commands.

```sh
node relay/demo.mjs
node --test relay/service.test.mjs
```

The demo starts a temporary HTTP listener on loopback, runs one fake call each way against a fresh copy of the project's seed data and exits. The pretend adapter's instructions contain private destinations for the simulated carrier. Never expose it to browsers or the internet. Only the two dispute records are printed. The tests also sign synthetic requests and check Twilio XML offline.

## Choosing a line for the southern West Bank

Provider pages and linked sources checked 28 December 2026. These figures are estimates in US dollars. Availability, registration and receiving the correct caller ID on both networks still need confirmation.

| Choice | In the West Bank | Monthly starting point |
|---|---|---|
| **Shared line + code** | Rings an iPhone with the page closed. Needs voice coverage only. | One [local +972 number](https://www.twilio.com/en-us/voice/pricing/il) at $5.50 plus calls |
| Number per active parcel | Same coverage, less typing. Needs enough numbers and safe reuse. | 50 simultaneous parcels cost $275 in rent plus calls |
| [Web calls](https://www.twilio.com/docs/voice/sdks/javascript) | No numbers. Weak data hurts audio. Unreliable when Safari closes. | $24 at $0.004/min per person for 1,500 two-minute calls |

**Budget in USD** · Demo $0. [Prepay $20](https://support.twilio.com/hc/en-us/articles/55716224815131-How-do-I-choose-a-starting-balance-when-I-upgrade-my-account) toward usage. Separate setup fee not found. At 50 calls/day × 30 days, assume three [billed minutes](https://help.twilio.com/articles/223132307-How-do-you-round-minutes-for-billing) incoming and two outgoing per call, including prompts. At [$0.0107/min in and $0.3625/min out on the +972 Palestine route](https://www.twilio.com/en-us/voice/pricing/il), budget **$1,144/month**. At [$0.4296/min out to +970 mobiles](https://www.twilio.com/en-us/voice/pricing/ps), **$1,345**. Both include rent and two short Arabic prompts per call ($2.40/month). Excludes tax, hosting, retries, support and callers’ charges.

**Before buying** · Confirm eligibility and permitted routes. Test [caller ID](https://www.twilio.com/en-us/guidelines/il/israel--voice-guidelines---twilio) and keypad input both ways on Jawwal and Ooredoo. Some routes lose caller ID. The [ministry](https://www.itu.int/dms_pub/itu-t/oth/02/02/T02020000FF0001PDFE.pdf) reported an incomplete +970 transition. Twilio +970 rentals, specific [registration rules](https://www.twilio.com/en-us/guidelines/regulatory) and guaranteed Palestinian caller ID were **not found**.

[Plivo](https://www.plivo.com/voice/pricing/ps/) lists cheaper mobile calls but no inbound service on [either route](https://www.plivo.com/voice/pricing/il/). Ask [Jawwal](https://www.jawwal.ps/en/individuals/9662/9667/9668/9747/9756) for a local quote. [Telnyx](https://support.telnyx.com/en/articles/5466651-israel-did-requirements) requires business registration, intended use and address proof for local +972 numbers.

## Pilot checklist

1. Obtain a written quote and confirm the business is eligible to rent the line, receive calls from both networks and present that same number on outbound calls. Check the cost of calling it from a Palestinian handset. No Palestinian inbound Twilio rate was found.
2. With the owner's approval, rent one verified voice line and staff a separate support line. Configure the adapter below on a private server. Keep the browser on the pretend provider until a server handles all contacts and permissions.
3. With consenting test users on Jawwal and Ooredoo, verify incoming caller identification, the number displayed at the other end, keypad digits, Arabic prompts, unanswered calls and voicemail in both directions. Include +970 and +972 routing, hidden numbers and a family phone. Stop if a personal number appears.
4. Check that replacing a driver, cancelling pickup, delivery, return and cancellation revoke access before a call connects. Verify support after three mistakes. Compare the bill with the assumptions above and approve a retention period before launch.

## Private codes and guessing limits

The relay requires both a registered phone number and that side's private code. A spoofed caller ID alone cannot connect. The customer sees a code on the private link, and the driver sees a different one in the stop details. Never send either in a notification or print it. Treat access to a private link as access to the customer's code.

The command environment supplies random 16-byte hex IDs. For each code, the app draws a separate ID and reads 48 bits. It discards samples at or above the largest multiple of 10¹⁰ below 2⁴⁸, then takes the remainder modulo 10¹⁰ and keeps leading zeroes. All ten-digit strings have equal probability. The app retries collisions with either side of any live assignment, reserving the previous pair during replacement. Only test fixtures use sequential IDs. A driver or private-link change replaces both codes. Closing the assignment removes them. The relay checks the original code and both parties again before bridging.

**Why ten digits?** For a particular code, three distinct guesses have probability 3 / 10¹⁰, about one in 3.33 billion. With 20 eligible codes on a phone, the probability of hitting any one is at most 60 / 10¹⁰, about one in 167 million. Even 500 eligible codes on one number give at most 1,500 / 10¹⁰ per three guesses. These estimates assume no leaked secrets and apply to one attempt budget. Repeated windows increase risk. [NIST guidance on rate limiting](https://pages.nist.gov/800-63-4/sp800-63b.html#throttle) gives background on limiting online guesses.

Pass a shared `attempts` store into every relay instance. The demo uses a `Map` owned by the caller of `createRelay`. Recent miss times are keyed separately by line and by line plus normalized caller. Three misses for one caller or 30 for the line in a rolling 15 minutes lock that scope for 15 minutes from the triggering miss. Lock checks run at entry and before checking digits, including for already-open calls. Neither a successful call nor redialing clears other attempts. Locked callers can still reach staffed support with 0. Support must check identity independently and never reveal numbers or codes.

This synchronous adapter assumes a single event loop. Reuse the same map across relay restarts in tests. A process exit loses an in-memory map. For production, use shared durable storage with atomic checks and updates of both counters, automatic expiry and restricted access to caller keys. Keep entered digits out of logs. The demo drops stale entries on the next check. A line-wide lock can disrupt all deliveries, so monitor lockouts and staff support accordingly.

## Twilio adapter

Leave the following environment variables empty for the demo. Never put them in the app or in a public environment variable.

```dotenv
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
RELAY_ORIGIN=
RELAY_NUMBER=
RELAY_SUPPORT=
RELAY_PREFIX=
```

Use a dedicated account. Set the account SID and default webhook auth token from that account. Set RELAY_ORIGIN to the exact HTTPS origin without a trailing slash. RELAY_NUMBER must be an AbuLogi-owned voice number on that account. RELAY_SUPPORT is a different staffed AbuLogi line. Use international format for both. Set RELAY_PREFIX to +972 or +970 only after testing the 056 and 059 routes with the carrier. The public app currently uses an undialable demo line.

For a future server, pass `twilio()` as the provider to `createRelay({ provider, readState, save, attempts })`. Supply a trusted current state reader and a restricted dispute record writer. Put `webhook(handle)` behind HTTPS and configure form POST to `/voice`. Expose the same origin for the paths in the returned XML. The [signature](https://www.twilio.com/docs/usage/webhooks/webhooks-security) covers the exact path and form. [Gather](https://www.twilio.com/docs/voice/twiml/gather) collects digits. [Dial](https://www.twilio.com/docs/voice/twiml/dial) sets the owned caller ID explicitly. [Number](https://www.twilio.com/docs/voice/twiml/number) asks for acceptance before bridging. A caller's number is never used as outbound caller ID.

No live listener or data feed is configured. The local service keeps unconnected calls in memory for up to 20 minutes and caps connected calls at 15 minutes. It checks the current pair again before bridging. Closing a parcel blocks new connections. An existing conversation can finish. Duration is measured from acceptance to the finish callback. Lost callbacks can leave no dispute record.

Before production, replace the browser store with server-side authorization, serve the owned line to eligible screens, confirm the account owns the number and verify callback delivery on both networks. Add replay protection and shared session expiry. Disable request logging and recordings, review carrier log retention and agree on deletion of dispute records.
