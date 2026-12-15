# ADR-0013: Coins can be invested and pay over time

Status: accepted (2026-12-02, issue #41, part of #36). Owner decision on the gamification wide pass: `docs/research/gamification-wide-summary.md`, Model 1.

## Decision

- **Coins buy Parts of a Money Machine, and Parts pay Coins every day.** Until now Coins were only spent once (hearts, Freezes). Now they can be invested: a Part costs Coins once and pays a fixed number of Coins a day for good. It is the game's way to show the idea of the roadmap, ownership income, as something the player owns and watches grow.
- **One balance.** The machine pays into Coins held, the same Coins that Lessons pay. There is no second currency. Machine income also counts in Coins earned (the total never decreases), and in nothing else: no Quest, Record or XP grows from it, so the machine never stands in for learning.
- **Start values:** Index fund 60 Coins, pays 2 a day; Rented flat 200, pays 8; Small business 500, pays 20 (the spec started it at 22; the test below asked for less). The price rises 15%, rounded up, for each one already owned. The Daily cost is 40 Coins.
- **The machine must not outpay learning.** A test plays 2 clean Lessons a day for 21 days, opens every Quest and Circle Chest, and spends every Coin on Parts, three ways (best pay per Coin first, cheapest first, biggest first). Machine income a day stays below what the two Lessons pay that day on every one of those days. With a Small business paying 22 the best way reached 116 a day on day 21, equal to the Lessons; at 20 it reaches 94 against 116.
- **Time comes from the app, as for the Streak.** The engine stores the day the machine last paid and counts whole days to the day the app sends with `TICK`. At most 3 days pay (`MACHINE_AWAY_MAX`), so a long absence is not a jackpot. A day on which a Part is bought does not pay that Part: the day was already paid at its first move, and the Part pays from the next day.
- **The return screen is shown once.** The payout sets a note that is not saved. When the payout happens on a tap (a page left open past midnight), the payout is saved at once and the tap still does what it does; the return screen sits on top until Collect.
- **A clock moved back pays nothing and keeps the day already paid.** Resetting the day instead would let a player farm 3 days of income by moving the clock back and forward. The cost: a save made with a clock set ahead pays nothing until that day comes.

## Consequences

- `machine: { parts: { fund, flat, firm }, day }` is durable and has a shape rule. A save from before this decision has no machine and starts with an empty one; its first `TICK` only starts the count.
- A restored backup is paid against today at once, for at most 3 days, like a return; restoring the same backup again pays the same, not more.
- A clock moved back pays nothing, and the day already paid is kept, so moving it forward again pays only new days.
- Lesson pay is changed by task 2 (issue #42). The tuning test runs on the real engine, so it will fail if that change makes the machine outpay the Lessons, and the values here must then be tuned again.
- Prestige, more Parts and selling Parts are out of scope; each would be a new decision.

## Amendment, 2026-12-11 (issue #42)

- A Pick at the end of a Lesson can give a Part discount of 20% or 35%. It lowers the price of the next Part once, rounded up. The price of later Parts still rises from the full price.
- With Coins taken from every Pick, the tuning rule holds on each of the 21 days with more room than before: 76 Coins a day from the machine on day 21 against 110 from the Lessons.
- **With a discount taken from every Pick, the rule holds only when the Coins a discount saves count as Lesson pay.** The test checks that for each of the three weeks. Counted in Coins paid alone, the machine passes the two Lessons from day 17: 114 a day against 85 on day 21, spending on the best pay per Coin. The discount is worth more the dearer the Part is: 35% off a Small business saves 175 Coins, against 25 from the Coins card. The percentages are the owner's, so they were kept; lowering them is the way to tune this.
