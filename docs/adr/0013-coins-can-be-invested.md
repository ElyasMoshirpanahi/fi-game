# ADR-0013: Coins can be invested and pay over time

Status: accepted (2026-12-02, issue #41, part of #36). Owner decision on the gamification wide pass: `docs/research/gamification-wide-summary.md`, Model 1.

## Decision

- **Coins buy Parts of a Money Machine, and Parts pay Coins every day.** Until now Coins were only spent once (hearts, Freezes). Now they can be invested: a Part costs Coins once and pays a fixed number of Coins a day for good. It is the game's way to show the idea of the roadmap, ownership income, as something the player owns and watches grow.
- **One balance.** The machine pays into Coins held, the same Coins that Lessons pay. There is no second currency. Machine income also counts in Coins earned (the total never decreases), and in nothing else: no Quest, Record or XP grows from it, so the machine never stands in for learning.
- **Start values:** Index fund 60 Coins, pays 2 a day; Rented flat 200, pays 8; Small business 500, pays 22. The price rises 15%, rounded up, for each one already owned. The Daily cost is 40 Coins.
- **The machine must not outpay learning.** A test plays 2 clean Lessons a day for 21 days and spends every Coin on Parts, three ways (best pay per Coin first, cheapest first, biggest first). Machine income a day stays below Lesson income a day on every one of those days. With the values above it reaches 72 a day on day 21 against about 116 from the Lessons.
- **Time comes from the app, as for the Streak.** The engine stores the day the machine last paid and counts whole days to the day the app sends with `TICK`. At most 3 days pay (`MACHINE_AWAY_MAX`), so a long absence is not a jackpot. A day on which a Part is bought does not pay that Part: the day was already paid at its first move, and the Part pays from the next day.
- **The return screen is shown once.** The payout sets a note that is not saved. When the payout happens on a tap (a page left open past midnight), that tap opens the return screen and does nothing else.

## Consequences

- `machine: { parts: { fund, flat, firm }, day }` is durable and has a shape rule. A save from before this decision has no machine and starts with an empty one; its first `TICK` only starts the count.
- A restored backup is paid against today at once, for at most 3 days, like a return; restoring the same backup again pays the same, not more.
- A clock moved back pays nothing, and the day already paid is kept, so moving it forward again pays only new days.
- Lesson pay is changed by task 2 (issue #42). The tuning test runs on the real engine, so it will fail if that change makes the machine outpay the Lessons, and the values here must then be tuned again.
- Prestige, more Parts and selling Parts are out of scope; each would be a new decision.
