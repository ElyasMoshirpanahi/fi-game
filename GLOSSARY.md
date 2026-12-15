# FI Roadmap Game

A single-page, dual-language (Farsi and English) learning game built from one Farsi roadmap to financial independence. The player walks a path of six stations, reads one idea at a time, answers checks, and earns rewards. The glossary has two halves: the words of the game, and the finance words the player is there to learn.

## Game language

**Path**:
The home screen: a vertical list of Sections, each a run of Units. Any Unit can be opened from the Path at any time.
_Avoid_: map, journey, course, tree

**Section**:
A group on the Path with a header, a progress count and a picker entry. Section 1 is Basics (the six Stations); every book is its own Section of one to three Circles, sized by the book's value (decision 31). A complete book Section pays the book's Badge and 50 XP.
_Avoid_: chapter, level, module, world

**Circle**:
A node on the Path inside a book Section, holding 3 to 5 Lessons. Tapping it lists its Lessons. A Circle lights when all its Lessons are lit and pays 25 XP.
_Avoid_: unit, node, module

**Lesson**:
A run of 10 to 15 Points with a Check after every 2 to 3 Points and a Fare at the end, about one minute per Point. The first Point frames what part of the book the Lesson distils. A Lesson Fare pays 10 XP. The six Basics Stations are runs too, but keep their name.
_Avoid_: unit, level, session

**Point**:
One learning point: a Card inside a Lesson.
_Avoid_: fact, slide, tip

**Station**:
One of the six stops of Basics, each built from one section of the source roadmap: Reality Check, Knowledge Roadmap, What NOT to Learn, Getting Better, Next 6 Months, Library. A Station holds Cards, Checks and one Fare. In the engine, Stations and Lessons share one shape.
_Avoid_: level, lesson, chapter, module ("section" of the source HTML is written out as "source section")

**Lit Station**:
A Station whose Fare has been passed. A Lit Station shows its Badge and theme colour on the Path and counts toward XP.
_Avoid_: completed, unlocked, done

**Card**:
One idea from the source, shown in the active Language Mode, at most two sentences per language. Every Card traces to a line of the source HTML.
_Avoid_: slide, page, tip, fact

**Check**:
One question that follows a Card or a group of Cards. Eight kinds exist: Tap-one (pick one of several answers), True/false, Order (place items in sequence), Guess, Sort, and three that run a Model: Tweak, Build and Draw. A Tap-one or True/false Check can also ask the Sure mark first. A Check is only fair when its answer appeared in a Card earlier in the same Station.
_Avoid_: quiz, question, exercise, test

**Guess**:
A Check answered with a slider: the player sets a number and locks it, the real number counts up beside it, then a short explanation follows. Within its tolerance (a share of the real number) it is a right answer. Outside it, it is neither right nor wrong: no Heart is lost, the Combo goes on, the Lesson can still be clean, and its Card is due in Review the next day. A Guess is never asked in a Fare, a Return, Review or a Recap (issue #43).
_Avoid_: estimate, slider question

**Sort**:
A Check with 2 or 3 buckets and 4 to 6 items: the player taps an item, then the bucket it belongs in. A right drop shows why; a wrong drop is a miss and the item stays. When every item is placed the Sort is right with no miss, or one wrong answer (one Heart at most) with any. In Review it is asked again in full (issue #43).
_Avoid_: buckets, drag and drop, matching

**Model**:
A small piece of money maths the engine runs by name, with no clock and no chance: `compound` (an amount a month, years and a yearly rate, to the end value, the amount paid in and the growth) and `paycheck` (an income split into spend, cash at 0 percent and invested money, to the totals after some years). A Tweak, a Build or a Draw runs one (issue #44).
_Avoid_: simulator, calculator, formula

**Tweak**:
A Check with a live Model: sliders for its inputs, its numbers and a curve that follow them, then a Tap-one question the Model answers. It is graded as a Tap-one, may be a Fare question, and Returns like one. Review and the Recap never ask it: there its Card is asked with a plain kind, so its Card also carries a Tap-one or True/false Check (issue #44). The same holds for a Build and a Draw.
_Avoid_: playground, sandbox

**Build**:
A Check where the player splits an income with steppers, never spending less than its floor, then presses Run and sees the years pass. It is right when the first run meets its goal; a first run short of it is one wrong answer. It can be run again as often as the player likes, at no cost and with no reward. A missed first run sends its Card back as a Return, without the Build. At most one per Station; never asked in a Fare, a Return, Review or a Recap (issue #44).
_Avoid_: budget game, simulation

**Draw**:
A Check where the player sets one point a year on a chart, by tap, drag or the arrow keys (the first point is given), then the real line of its Model draws over it. It is graded like a Guess on the last point: within its tolerance it is right, outside it costs nothing and its Card is due in Review the next day. Never asked in a Fare, a Return, Review or a Recap (issue #44).
_Avoid_: sketch, plot, chart question

**Sure mark**:
"Sure" or "Not sure", asked before the first answer of a Check that carries it, in a Lesson and in Review; the answers stay locked until it is set. Sure and right pays 2 more Coins; sure and wrong loses nothing more than a wrong answer does. In Review, not sure and right moves the Card up one step less than normal. The Lesson end shows "Sure N times, right M". Not asked in a Fare, a Return or a Recap (issue #43).
_Avoid_: confidence, certainty

**Hint**:
The source line, in both languages, revealed after one wrong answer on a Check.
_Avoid_: explanation, clue, tip

**Rating**:
The player's self-judgement "knew it" or "didn't know", asked only in Review and only for a Card that has no Check of its own. In a Lesson there is no Rating: the first wrong answer to a Check decides that a Card was missed, causes a Return and sends the Card to Review.
_Avoid_: score, grade, confidence

**Return**:
A Card re-entering the queue later in the same session because of the first wrong answer to one of its Checks, or a missed Fare question. The player no longer rates a Card (spec 15). Returns happen before the Fare. Nothing about a Return survives a reload.
_Avoid_: repeat (Review is the separate daily session)

**Fare**:
The recap of up to three questions that closes a Unit, drawn only from that Unit's Checks. Passing all of them lights the Unit. Failing any shows the missed Cards again and draws a fresh Fare.
_Avoid_: final, boss, exam, recap quiz

**Recap**:
The last step of a Section, after its last Lesson: up to 12 questions from the whole Section, the Cards missed there first, then one from each Lesson. It opens when every Lesson of the Section has a passed Fare. It is built by the game from the Section, not written content. A miss sends the Card to Review; a right answer moves nothing on the ladder. The first finished Recap of a Section pays Coins once.
_Avoid_: final exam, boss, test, summary (a Recap asks, it does not retell)

**Coin**:
The short-term reward. A correct Check answer pays Coins by the Combo (1, 1, 2, 2, 3 and so on, up to 5), a Lesson with no wrong answer pays 10 more, the Pick at the Lesson end can pay 15 or 25, the Chest of a Circle pays 30, the Quest Chest pays a random amount inside a shown range, and each step a Card climbs in Review pays one. A Coin is paid once: repeating the same Check, Lesson or Review step pays nothing. The game keeps two numbers: Coins held, which spending will lower, and Coins earned, which never decreases (ADR-0012).
_Avoid_: point, gem, star

**Chest**:
A reward of Coins opened by the player. There are two. A finished Circle has a Chest on the Path, opened once, that pays a fixed 30 Coins. The day's Quests have the Quest Chest: 30 to 60 Coins, drawn at random, with the range shown before it is opened. A finished Lesson has no Chest; it has a Pick.
_Avoid_: loot box, prize, gift

**Pick**:
The reward at the end of a Lesson, offered once, after its Fare is first passed: the player takes one of up to three cards. Coins (15, or 25 after a Lesson with no wrong answer), a Part discount (20%, or 35%), and a third card: a Shard after a Lesson with no wrong answer, otherwise a Heart when Hearts are on and one is missing. Nothing in it is random. A Pick left open is offered again after a reload, and pays its Coins when the player leaves.
_Avoid_: Lesson Chest, choice, draw, bonus

**Part discount**:
A percentage off the next Part the player buys, taken from a Pick. It is used once, by the next purchase of a Part and by nothing else, and the lower price is rounded up. One is held at a time: a better one replaces it, and one no better than the one held cannot be taken.
_Avoid_: coupon, voucher, sale

**Shard**:
A card of the Pick after a Lesson with no wrong answer, and only then. Five Shards make a Path colour.
_Avoid_: gem, crystal, token

**Lesson end**:
The screens after a Fare is first passed, one tap each: the scoreboard (accuracy, time, best Combo, earned), the Pick, a new Level and the Streak when they grew, then the onward screen (place in the Circle, the missed Cards and the day they return, the next Lesson). A replayed Lesson shows the onward screen only.
_Avoid_: results, summary page, victory screen

**Fare wording**:
The second wording every Check carries (`fare`): the same Check asked in other words, shown only in the Fare. Same answer as the prompt.

**Continue**:
The one-tap way back in: the first Lesson still to play in the Section last played, else the first in Path order. A Lesson is still to play until it is lit or its Fare is passed. When Review Cards are due, the Review is offered first, with its Card count and a time estimate, and the Lesson second.
_Avoid_: resume (resume is the reload that puts the player back inside a Lesson)

**Notes**:
The player's own page for a book: free text in any language, about 300 words, kept in the browser and in the backup. One page per book.
_Avoid_: journal (the decision journal is a separate Tool for decisions, not books), summary

**Combo**:
Right answers in a row, counted across Lessons and Review. A wrong answer ends it. It is not saved. It sets what a first right answer to a Check pays in Coins (see Coin).
_Avoid_: streak (a Streak counts days)

**Streak**:
Days in a row on which the player passed a Lesson (a replayed one counts), finished a Review or finished a Recap. One of these counts a day, once. A missed day ends it unless the Freezes held cover every missed day. The best Streak is kept. The week of dots starts on the first day of the Streak.
_Avoid_: combo (right answers in a row), chain, run

**Level**:
One of seven titles, from Saver to Independent, that the player's XP has reached. Derived from XP and never stored. A Lesson that crosses into a new Level shows one level-up screen.
_Avoid_: rank, tier, grade

**Record**:
One of the player's own bests: longest Combo, most Lessons in a day, best week by XP, most Review Cards in a week. A Record only goes up.
_Avoid_: high score, achievement, leaderboard

**Path colour**:
A colour for the Path, made from five Shards. Four exist beside the starting Neon. Shards are the only way to get one.
_Avoid_: theme, skin

**Onboarding**:
The three questions a new player gets on the Path: their name, how much they know about money, and the topics they want first. The answers set the order of the book Sections: picked topics first, topics the experience already covers last, the rest in the standard order. It can be skipped, and the answers are changed on the Profile.
_Avoid_: setup wizard, quiz, placement test

**Own value**:
A figure or word the player gives about themselves: their name, capital or yearly spending. A Lesson asks for a figure at the point where its source asks the reader to work with their own, on a slider; the Profile does not hold these. It is saved on the device with the progress and can be left unset or cleared in the Lesson. The name is asked in Onboarding. A Card may show an own line next to its example figure.
_Avoid_: profile data, personalisation, dynamic value

**Heart**:
What a wrong answer costs in a new Lesson or its Fare. Five at most. The first three Lessons cost none; Review and a replayed Lesson never cost one. At zero a Lesson in progress pauses and keeps its place, and new Lessons are locked. Hearts return one every four hours and all five at the day change; a finished Review and a replayed old Lesson each give one back, and so can a Pick. Coins buy a full refill only: all missing Hearts at once, at one price for each missing Heart.
_Avoid_: life, energy, health

**Freeze**:
What saves the Streak on a missed day. Bought with Coins before the day is missed, at most two held, used by itself. Freezes are spent only when they cover every missed day: if they cannot, the Streak ends and the Freezes stay. There is no paid repair after a Streak has ended.
_Avoid_: shield, repair, life

**Quest**:
One of three small jobs dealt each day from learning acts only. Unfinished Quests vanish at the day change with no penalty. All three done open the Quest Chest, once.
_Avoid_: mission, task, challenge

**Money Machine**:
What Coins can be invested in. The player buys Parts with Coins held, and the Parts pay Coins every day. One machine per player, shown as a panel on the Path and as a screen of its own (ADR-0013).
_Avoid_: factory, business, portfolio (a portfolio is real money; the machine is a game)

**Part**:
One piece of the Money Machine: an Index fund, a Rented flat or a Small business. Each has a price and pays a fixed number of Coins a day, from the day after it is bought. Its price rises 15% for each one already owned, and a Part discount lowers it once. A Part is never sold or lost.
_Avoid_: asset, investment, upgrade

**Gauge**:
The one bar of the Money Machine: its income a day against the Daily cost. When income reaches the Daily cost, the game names that independence.
_Avoid_: meter, progress bar, score

**Daily cost**:
The 40 Coins a day the Gauge measures the machine's income against. It is a target only: nothing is ever taken.
_Avoid_: expenses, upkeep, bill

**Away income**:
What the Money Machine pays for the whole days since it last paid, counted on the first move of a new day and shown once on a return screen. It pays for at most 3 days; day 4 and later pay nothing. It adds to Coins held and earned, and to no Quest, Record or XP.
_Avoid_: idle income, offline earnings, interest

**Ring**:
The circular progress indicator on a Station, filled by correct answers within that Station.
_Avoid_: progress bar (reserved for XP), circle, meter

**Badge**:
The mid-term reward earned when a Station becomes Lit. Each Badge is named from the Station's source content.
_Avoid_: achievement, trophy, medal

**XP**:
The long-term total across all Stations, shown as one bar in the header.
_Avoid_: score, total, level

**Milestone**:
The single final reward, "First €100 of ownership income", granted only when both Checklists in the Next 6 Months Station are complete.
_Avoid_: ending, final badge, win

**Checklist**:
One of the two persisted to-do lists in the Next 6 Months Station: Before the Netherlands, and After BSN. Taken verbatim from the source.
_Avoid_: tasks, todo

**Shelf**:
The Library Station's index of every book (the 28 of the source roadmap and the owner-approved additions), each with a reading state: To-read, Reading, Read. Each book jumps to its Section on the Path.
_Avoid_: bookshelf, list, grid

**Book Unit**:
Retired 2026-11-10 (decision 34). Books are Sections of Circles of Lessons.

**Tools**:
A Station's interactives reachable from the Path without replaying the Station: the sliders, the habit grid, the decision journal, the Checklists, the Shelf.
_Avoid_: widgets (the implementation word), settings

**Deck**:
The Cards scheduled for Review: every Card the player missed (rated "didn't know", had its answer revealed, or missed in a Fare) and every bookmarked Card. Each entry keeps the Card's text and Check so Review needs no book file.
_Avoid_: queue, pile, flashcards

**Review**:
The daily session over the Deck's due Cards, at most 20 a day. A right answer moves a Card up a ladder of 1, 3, 7, 16 and 35 days; a wrong one brings it back tomorrow; after the last step it leaves the Deck. Not the same as a Return, which happens inside one Lesson.
_Avoid_: revision, practice, spaced repetition (the mechanism, not the name)

**Bookmark**:
A Card the player marked to come back to. Bookmarks are listed from the Path; opening one starts its Station at that Card. They persist with the rest of progress.
_Avoid_: favourite, saved lesson, pin

**Navigation**:
The five destinations of the game: Learn (the Path), Review, Shelf, Bookmarks and Profile. A floating bar at the bottom of a phone, a rail of icons on a tablet, a labelled sidebar on a desktop. Hidden on a phone during a Lesson or a Review run.
_Avoid_: menu, tabs

**Profile**:
The screen with the player's numbers and Badges, and everything about the device: Language Mode, sound, backup and restore, offline and install, reset. It is not an account.
_Avoid_: settings page, account

**Lesson pop-up**:
The small card that opens under a Circle when it is tapped, below desktop width. It names the Circle's next unlit Lesson and has one Start button; a numbered row picks another Lesson.
_Avoid_: modal, tooltip

**Rail**:
The column beside the Path at desktop width: the player's numbers, the Review count and the list of Sections.
_Avoid_: sidebar (that is the Navigation)

**Language Mode**:
One of FA, EN or Both. FA shows Farsi with Persian digits in a right-to-left page. EN shows English with Latin digits in a left-to-right page. Both shows English on top and Farsi beneath in a left-to-right page. The default is EN.
_Avoid_: locale, language setting, translation toggle

**Disclaimer**:
The always-visible line "آموزشی است، نه توصیه خرید" / "Educational, not investment advice". Inside a Lesson of a Body and mind book it reads "آموزشی است، نه توصیه پزشکی" / "Educational, not medical advice" instead.

## Finance language

Each term carries the Farsi form the source uses, then the English. Terms the source keeps in English inside Farsi text stay in English in both modes.

**25x rule** (قاعده ۲۵ برابر):
Capital of at least 25 times annual expenses, the amount the source says lets you live from "money from money".
_Avoid_: 4% rule (the same idea from the withdrawal side; use only when quoting a source), FIRE number

**Real return** (بازده واقعی):
Investment return after inflation. The source quotes 5 to 8 percent as the working range.
_Avoid_: nominal return, yield, interest

**Ownership** (مالکیت):
Holding a share of something that produces value: startup equity, a product, a business. The source says wealth is built by Ownership and made permanent by investing.
_Avoid_: equity (use for the specific instrument), assets

**Ownership income** (درآمد مالکیتی):
Money earned from something you own rather than from hours worked. The source's first target is €100 of it.

**Compounding** (مرکب شدن):
Returns earning returns over time. First topic of Knowledge Stage 1.
_Avoid_: compound interest

**Diversification** (تنوع):
Spreading capital across assets so one failure does not sink the whole.

**Liquidity** (نقدشوندگی):
How quickly an asset turns into cash without losing value.

**Index ETF** (ETF شاخصی):
An exchange-traded fund that tracks a market index. The source names VWCE (Vanguard FTSE All-World) and IWDA (iShares Core MSCI World).
_Avoid_: index fund (fine in prose, but the source means the ETF form), tracker

**Core-satellite** (core-satellite):
A portfolio shape: a large core of index ETFs, a small satellite of deliberate bets. The source gives 80 percent core, 20 percent satellite.
_Avoid_: 80/20 portfolio

**Asset class** (طبقه دارایی):
A broad category of investment: equities, bonds, REITs, gold, crypto.

**REIT** (REIT):
Real estate investment trust, a listed vehicle holding property.

**DCF** (DCF):
Discounted cash flow, a valuation method that prices a business by its future cash flows brought to today's value.
_Avoid_: valuation (the broader activity)

**Unit economics** (unit economics):
The revenue and cost of one unit of a business, one customer or one sale.

**Tax residency** (اقامت مالیاتی):
The country whose tax law applies to you, determined by where you live and your ties, not by citizenship.
_Avoid_: domicile, residence permit

**Box 3** (Box 3):
The Dutch income tax category for savings and investments.
_Avoid_: wealth tax, capital gains tax

**30% ruling** (30% ruling):
The Dutch tax facility for qualifying expatriate employees that exempts part of salary from tax for a limited period.
_Avoid_: expat ruling, tax break

**Tax treaty** (معاهده مالیاتی):
An agreement between two countries on which one taxes what, to avoid double taxation.

**BSN** (BSN):
Burgerservicenummer, the Dutch citizen service number issued on registration. The source treats it as the gate to opening a broker account.

**Broker** (کارگزار):
The firm through which you buy and hold ETFs and shares. The source names Interactive Brokers and DEGIRO.
_Avoid_: exchange, bank, platform

**Cap table** (cap table):
The record of who owns what share of a company.

**Term sheet** (term sheet):
The non-binding summary of an investment deal's terms, signed before the full contract.

**Vesting** (vesting):
Equity earned over time rather than granted at once.

**Angel investing** (سرمایه‌گذاری فرشته):
An individual investing their own money in early-stage startups.

**Idea validation** (اعتبارسنجی ایده):
Testing whether people want a product before building it. The source points to The Mom Test.

**Decision journal** (دفتر تصمیم):
A written record of each financial decision and its reason, re-read six months later.

**Feynman method** (روش فاینمن):
Learning by explaining the idea in your own words, in your own language.

**Net worth** (دارایی خالص):
Assets minus debts, logged every three months in the source's plan.

**Body and mind** (بدن و ذهن):
Stage 7, the topic of books about the body: training, pain and recovery (issue #62). Built From Broken is its first book. It is an Onboarding topic that no experience level covers, and the line at the bottom of its Lessons says the content is not medical advice. The game asks for no health data.

**Knowledge Stage** (مرحله):
One of the five source stages of the knowledge roadmap, each 2 to 3 months: Foundations, Asset classes and portfolio, Valuation, Tax and geography, Ownership. The Library adds a sixth table, Getting better, and a seventh, Body and mind. A Knowledge Stage is source content; a Station is a game stop. They are not the same thing.
_Avoid_: level, phase, step, station

**Must-read** (⭐ حتماً بخوان):
A book marked ⭐ in the source Library. Only Must-reads appear in the Reading Order.
_Avoid_: essential, required

**Optional** (○ اختیاری):
A book marked ○ in the source Library, for later.

**Added book** (کتاب افزوده):
A book the owner approved beyond the 28 of the source Library, such as The 1-Page Marketing Plan (`b29`). It is never a Must-read and never in the Reading Order. On the Path it follows the standard order, or comes right after a named book when the content block's `placeAfter` says so (issue #60).
_Avoid_: bonus book, extra book

**Reading Order** (ترتیب خواندن):
The source's numbered list of ten Must-reads for the first six months, with the rule "2 books per month, one page of notes in your own language".
_Avoid_: reading plan, syllabus
