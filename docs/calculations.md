# Calculations

Every formula in the game has a section here. A change to a formula changes its section in the same pull request. Every number we tune is in [game/settings.json](../game/settings.json), and names such as `growth.points` below say where. The code itself holds only the rules of sumo, such as ten wins for a yokozuna, choices of words, such as which reason a diary gives, and a few fixed numbers that set a scale. Their sections name them.

## Calc 1: Chance to Win

- **Code:** `chanceToWin` in [game/src/bouts/odds.ts](../game/src/bouts/odds.ts)
- **Formula:** chance = 1 / (1 + e^(−0.0497 × gap)), where gap = (level − soreness + form) − (the same for the opponent)
- **Inputs:** each wrestler's hidden level, 1 to 250, form (Calc 2), and the soreness left from an injury (Calc 17). The setting is `bouts.pointWeight`.
- **Why:** it is the [logistic curve](https://en.wikipedia.org/wiki/Elo_rating_system) that chess ratings use. Equal wrestlers have 50% each, a gap of 20 gives 73%, and a gap of 60 gives 95%. Nobody is ever certain to win.
- **Source:** the scale was decided in ticket #40, and 0.0497 makes a gap of 20 give 73%.
- **Assumes:** only the gap matters. Styles, size and history between two wrestlers come with move-by-move bouts.

## Calc 2: Form

- **Code:** `nextForm` in [game/src/bouts/odds.ts](../game/src/bouts/odds.ts)
- **Formula:** new form = 0.67 × old form + spread × √(1 − 0.67²) × a bell-curve draw, kept between −5.6 and 5.6. Spread = 3 × (1 − 0.25 × steadiness).
- **Inputs:** the last form, and the hidden trait steadiness, from −2 to 2. The settings are the others in `bouts`.
- **Why:** good and bad spells last a few tournaments and then pass. The square root keeps the usual spread at 3 points however much is kept.
- **Source:** ticket #28 limits form to 7 percentage points in an even bout, which is 5.6 points of level.
- **Assumes:** form does not change within a tournament.

## Calc 3: Becoming Ozeki

- **Code:** `ozekiChance` in [game/src/ranking/promotion.ts](../game/src/ranking/promotion.ts)
- **Rule:** the wins of the last three tournaments, and the ozeki already in place, give a chance from a table. The table `ranking.ozekiOdds` has a row for 32, 33 and 34 wins, and `ranking.ozekiLowerOdds`, for a run that started lower, one for 33, 34 and 35. The columns are for up to 2, for 3, and for 4 or more ozeki. More wins than the last row always succeed.
- **Needs:** a winning record at sekiwake or komusubi in the latest tournament. A run that started lower also needs a title, unless it has 36 wins or more.
- **Source:** the owner's tables in ticket #26. There is no official rule, only a custom of about 33 wins. In piece 2 the owner approved kinder chances for a run as sekiwake or komusubi throughout. They follow the real shares since 1960, and stay below them where 4 or more ozeki are in place, because those cases are few.
- **Assumes:** tournaments as ozeki, and those before a drop from ozeki, do not count towards a new run.

## Calc 4: Becoming Yokozuna

- **Code:** `yokozunaChance` in [game/src/ranking/promotion.ts](../game/src/ranking/promotion.ts)
- **Rule:** two titles in a row as ozeki always succeed. One title in two tournaments gives a chance by total wins, from 24 wins up, in `ranking.yokozunaOdds`, or `ranking.yokozunaOddsWhenNone` when there is no yokozuna. No title gives none.
- **Source:** the owner's table in ticket #26. The council's published guideline is two titles in a row or a result as good.
- **Assumes:** character is not judged yet.

## Calc 5: Moves on the Ranking List

- **Code:** [game/src/ranking/](../game/src/ranking/), mainly `standings` in `points.ts` and `closeCalls` in `close.ts`
- **Top two divisions:** deserved place = old place − 4 × (wins − 7.5), where two places make one rank. Eight wins therefore gain one rank, and each further win gains two.
- **Lower divisions:** the ranks gained or lost come from the table `ranking.lowerMoves`, by wins and by the place in the division, read on straight lines between its columns. A won eighth bout counts as 0.4 of a win.
- **At the salary line:** in the first 15 ranks of makushita, each winning record gains 1.5 ranks more than first counted. On the same results, real lists gave a salary to 4.0 wrestlers a tournament from 2004 to 2022, and to 3.5 since 2023. The old numbers gave 3.0 and 2.8, and these give 3.5 and 3.6.
- **Order:** everyone is sorted by deserved place. A winning record never lowers a wrestler and a losing one never raises them, unless nobody else is left for a place.
- **Equal records:** wrestlers of one division with the same wins keep their order, even when a playoff made the lower one champion. Ticket #27 first ranked the winner above everyone they tied with. The owner chose the rule of ticket #26 instead, because in real lists of 2023 to 2026 the champion stayed below in 9 of 10 such cases.
- **Close calls:** when two wrestlers of different records deserve nearly the same place, the committee may put either first. The chance that the lower one passes comes from `ranking.closeCalls`, by both records, by which part of the list is involved, and by how far apart the two are. It is below 100% for some who are just ahead.
- **Limits, however good the record:** nobody from juryo rises above maegashira 13 (`highestNewMaegashira`), nobody from below makushita 15 rises to juryo (`lowestNewJuryo`), and nobody jumps over a whole division. In 23 real lists from 2023 to 2026, nobody passed the last two. As with the order, a limit gives way only when nobody else is left for a place.
- **Titles:** at least two sekiwake and two komusubi. A komusubi with `komusubiUp` wins, 11, always becomes sekiwake. When a sekiwake place is open, someone from lower down passes a winning komusubi only if their deserved place is above `jumpKomusubi`. A winning komusubi, and a sekiwake with 7 wins, always get a place as komusubi. Anyone else becomes a third one only above `extraKomusubi`.
- **Source:** ticket #26, and counts from real lists of 2015 to 2026. A few close calls that hardly ever happen were filled in by judgement, where ticket #26 lets the previous rank decide.
- **Checked against:** real lists of 2023 to 2026, by `game/tools/replay-ranking.ts` on the owner's PC.
- **Assumes:** an absence counts as a loss for the ranking, though it is stored separately. Real lists drop a wrestler who missed everything about 5 to 10 ranks further than ours.

## Calc 6: Growth

- **Code:** [game/src/careers/growth.ts](../game/src/careers/growth.ts)
- **Formula:** change in a tournament = (curve + catching up + training) / 6 + yearly luck × a bell-curve draw / √6
- **Curve:** points a year by age, in `growth.points`: 10 at 16, 6.8 at 20, 3.1 at 23, 0 at 27, −3 at 30 and −4.6 from 36.
- **Hidden differences:** timing moves the curve by about a year either way, and three times as far for 4% of wrestlers. Speed multiplies growth by about 0.9 to 1.1. Fading is the same for everyone.
- **Catching up:** those who come later, from high school, a job, university or abroad, gain `growth.catchUp` extra points a year, up to 12. They gain all of it in their first year. It then falls evenly, and is gone after four years.
- **Yearly luck:** `growth.luckPoints` by age, from 8.4 for the young down to 4.8. It was first entered as 5.9 to 3.4. That was a mistake: the source gives the luck of half a year, and it was read as that of a whole one, which makes it √2 too small.
- **Training:** each stable adds or takes less than about 1.5 points a year. It drifts slowly, and is 0 on average: after each year, training = `trainingKept` × training + `trainingSpread` × √(1 − `trainingKept`²) × a bell-curve draw.
- **Source:** ticket #30. In piece 2 the curve was fitted to about 2,800 real careers that began from 1992 to 2016: how much wrestlers rise or fall in a year at each age, how far apart those changes lie, and the age at which the best reach their peak. It stays inside the rule of ticket #30: about 3 points a year at 22 to 24, and a peak near 28.
- **Assumes:** an injury does not slow growth. It only weakens a wrestler for a while (Calc 17).

## Calc 7: Leaving

- **Code:** `chanceToLeave` in [game/src/careers/leaving.ts](../game/src/careers/leaving.ts)
- **Formula:** yearly chance = rate × fall × e^(−0.3 × will), and 95% at most. The chance after each tournament is the one that adds up to it over six.
- **Rate:** by age and division, in `leaving.byDivision`. From 50 it is 95% a year, because almost nobody in modern sumo has gone on longer. Someone who leaves because of an injury or a lost salary is not in this rate. Each has a chance of its own below, so nobody counts twice.
- **Fall:** a wrestler far below their best level is up to twice as likely to leave, and one at their best is less likely.
- **Will:** the hidden will to continue, from −2 to 2. A strong one nearly halves the chance.
- **First year:** `leaving.firstYear` takes the place of rate × fall. It is 13% for those who come from school and 2.5% for older recruits.
- **After losing a salary:** `leaving.salaryAtOnce`, by age, is the chance to leave right after that tournament. For the rest of a year, `leaving.salaryLater` takes the place of rate × fall if it is larger. Will changes both.
- **Source:** ticket #30. In piece 2 the rates were counted again from real lists of 2004 to 2026, by age and division. Before that, salaried wrestlers aged 30 to 36 left two to three times too often. The limit that 65% to 85% of those aged 33 or more leave within a year of losing a salary was approved with the plan.
- **After an injury:** someone hurt in this tournament, who did not come back in it, has a second chance to leave: `leaving.hurt`, read by age between the ages in `leaving.hurtAges`, × e^(−0.3 × will). It is 1% to 2% up to 30, 40% at 36 and 60% from 42. The two chances add up as 1 − (1 − one) × (1 − other).
- **Reason given:** whatever weighed most.
- **Assumes:** nobody is made to leave, and nobody comes back.

## Calc 8: Pressure on a Yokozuna

- **Code:** `nextPressure` and `pressureChance` in [game/src/careers/leaving.ts](../game/src/careers/leaving.ts)
- **Steps:** each tournament with fewer than ten wins adds one step, or half a step if an injury kept the yokozuna out of all of it. Sitting out by choice adds a whole one. Ten wins take back three, and a title takes back all.
- **Chance to retire after a tournament:** 5%, 8%, 16%, 20% and 25% for one to five steps, then 5 percentage points more for each further step. Between two steps it is read on a straight line. Will changes it as in Calc 7. The usual chance by age from Calc 7 applies as well, so a yokozuna who keeps winning still grows old.
- **Source:** the owner's rule from the decision on version one. A yokozuna cannot be demoted, so retiring is the only way down.
- **Assumes:** missing only some days counts as much as losing. The past of a real yokozuna does not say why a tournament was missed, so a whole one counts as an injury.

## Calc 9: Recruits

- **Code:** [game/src/careers/recruits.ts](../game/src/careers/recruits.ts) and [offers.ts](../game/src/careers/offers.ts)
- **How many:** `recruits.yearly`, about 61, shared out by `recruits.months` and `recruits.routes`, and drawn by [Knuth's method](https://en.wikipedia.org/wiki/Poisson_distribution#Random_variate_generation) for random counts. Half come in March, when schools finish.
- **Who:** five routes, each with its share, age and level: junior high school, high school, a job or some college, university, and abroad.
- **Amateur events:** strength = e^((level − bar) / `recruits.barWidth`). The bar is `adultBar`, or `schoolBar` for high schools. Starting from the title, the chance to have reached the last *n* is strength × n / (8 + strength × n), for n = 1, 2, 4, 8, 16 and 32. Someone level with the bar therefore has an even chance when the last eight is tried.
- **Places:** each stage has only so many places in a year: one champion, one beaten finalist, two beaten semi-finalists, and so on. When a stage is full, the next one is tried.
- **Special entry:** for those under 25. The last eight of three adult events start at the bottom of makushita, the last sixteen at the bottom of sandanme, and so do the last four of the high-school championships.
- **Offers:** a master's guess = level + `offers.guessSpread` × a bell-curve draw. In each round, each master asks the recruit with the highest guess, if it is above `crowdWeight` × (people in the stable − `comfortable`) − `patience` × rounds so far. A fuller house therefore asks for more.
- **Choice:** a recruit with several offers draws one, weighted by name × room. Name = e^(`nameWeight` × how far ln(1 + fame) is above the average stable, in spreads). Room = e^(−(people above `comfortable`) / `crowdAvoid`). Calc 14 explains fame.
- **Levels:** `recruits.levels` are set so that after a year a typical teenager stands at 30 to 40 and a typical university recruit at 100, as the rating scale says. `recruits.levelSpreads` are as wide as the real places of recruits a year after they joined.
- **Known gap:** recruits from universities and abroad start too weak at the bottom and then catch up too fast. In their first two tournaments, 12% and 6% of ours win all seven bouts, against 27% and 28% of real ones since 2004. Ticket #71 carries this on.
- **Source:** ticket #32, from the recruits of 2022 to 2026, and the rating scale of ticket #40.
- **Assumes:** one wrestler from abroad for each stable. None arrive when every place is taken.

## Calc 10: Margin for Luck

- **Code:** [game/src/realism/verdict.ts](../game/src/realism/verdict.ts)
- **Formula:** margin = 2 × spread between worlds / √(number of worlds). One world alone is cut into ten-year stretches instead.
- **Shares:** some facts are a share, such as titles by yokozuna. A world where more happened then counts for more: its value = share over all worlds + (its count − that share × its cases) / average cases.
- **Why:** two worlds with the same settings differ by luck. Twice the [standard error](https://en.wikipedia.org/wiki/Standard_error) covers about 95% of that.
- **Answers:** a fact fails if its whole margin lies outside the wide range. If only part of the margin does, there is not enough evidence. Otherwise it passes when its average lies in the narrow range, and warns when not. With fewer than five values it always lacks evidence, because the margin itself would be mostly luck.
- **Broken worlds:** a fact notices one if it moves the expected way by more than both margins together. A world without growth is noticed by the average level of the top division, which is not one of the 17 facts, because those take about 40 years to show it.
- **Change since the last version:** it is clear if it is larger than the margins of both versions together, as with the broken worlds.
- **Fifty years:** a world of 100 counted years holds two stretches of fifty. A career that crosses from one to the other is counted in both, each with its own titles.
- **Assumes:** worlds, or ten-year stretches, are independent of each other. Stretches of one world are not quite, so its margin is a little too small.

## Calc 11: Our Own Maths

- **Code:** `exp`, `log` and `sqrt` in [game/src/world/maths.ts](../game/src/world/maths.ts)
- **Why:** computers may round the last digit of their built-in versions differently. These use only plus, minus, times and divide, whose results are fixed by the [IEEE 754](https://en.wikipedia.org/wiki/IEEE_754) standard.
- **e to the power x:** x is split into n × ln 2 + a rest of 0.35 at most. The rest goes through 18 terms of 1 + r + r²/2! + r³/3! + …, and the result is doubled or halved n times.
- **Natural logarithm:** x is halved or doubled until it lies between 0.71 and 1.41. Then ln x = 2 × (z + z³/3 + z⁵/5 + …), where z = (x − 1) / (x + 1), plus ln 2 for each halving.
- **Square root:** x is brought between 1 and 4. A guess is then replaced six times by the average of itself and x divided by it.
- **Checked against:** known values to 12 digits, and the computer's own versions over a wide range.
- **Assumes:** x is 700 or less for e to the power x. A larger one stops the program.

## Calc 12: Luck

- **Code:** [game/src/world/luck.ts](../game/src/world/luck.ts)
- **Generator:** sfc32, by Chris Doty-Humphrey, one of the generators in his [PractRand](https://pracrand.sourceforge.net/) test suite. It works in whole numbers of 32 bits, which are exact on every computer.
- **Separate sources:** the text "seed/system/tournament" is mixed into three starting numbers. A system therefore has its own luck in each tournament, and an extra draw never reaches another one.
- **Bell curve:** an even draw is turned into a value with average 0 and spread 1 by [Peter Acklam's approximation](https://web.archive.org/web/20151110174102/http://home.online.no/~pjacklam/notes/invnorm/), which is right to about one part in a billion. It uses exactly one draw.
- **Assumes:** a chance is only as fine as one part in 4.3 billion.

## Calc 13: The Cost of a Pair

- **Code:** [game/src/opponents/top.ts](../game/src/opponents/top.ts), and [matching.ts](../game/src/opponents/matching.ts), which finds the cheapest card
- **Idea:** each day, every pair that may meet in the top two divisions gets a cost, and the card with the lowest total is chosen. A pair that may not meet has no price at all.
- **Day 1:** fixed for the highest ranks. Each yokozuna meets a komusubi, the lowest first, and the others above maegashira meet the highest maegashira in order.
- **Usual pairs:** (places apart)² / `near`, so neighbors are cheapest. From day 10, a difference in wins costs `winWeight` more, which grows each day. Two wrestlers with 7 wins and 7 losses are drawn together on the last day by `sevenAll`.
- **Yokozuna to komusubi:** each of their meetings has a usual day, in `dueDays`. A bout that is early by some days costs `due.early` × days^1.5, and a late one gets cheaper by `due.late` a day. When a yokozuna or ozeki has as many meetings with each other and with sekiwake left as there are days, `lastChance` pushes one in.
- **The chase:** from day 12, someone from lower down who is level with the leader, or one win behind, is drawn to a yokozuna or ozeki by `contender`, and to a sekiwake or komusubi by `contenderBelow` × that.
- **Divisions apart:** 1,000 more, so divisions meet only to fix an odd number, or to test promotions near the end. A juryo wrestler costs `crossing.again` more for each earlier visit to the top division, so that judges look for someone new. From day 13, a juryo wrestler who is not losing costs `crossing.notLosing` more as the opponent of a visitor from makushita.
- **Tests for promotion:** on days 13 to 15, `tests` gives the chance that two of makushita 1 to 5 without a losing record go up to juryo.
- **Luck:** a small bell-curve draw on each cost, larger from day 10, so that no two years have the same cards. The replay switches it off.
- **Lower divisions:** no costs. Wrestlers with the same wins meet, neighbors first. When the number is odd, someone fights twice in those two days and rests in the next two. In the last days that becomes an eighth bout. `lastDay` is the chance that a late bout waits for day 15.
- **Absences:** someone who drops out loses the next bout on the card by default, and is then left off until fit again. If that leaves an odd number in the top two divisions, a makushita wrestler goes up for the day. On day 15 that is an eighth bout, for the one with the fewest wins of the ten nearest the top.
- **Source:** ticket #27. The numbers were chosen mainly on the tournaments of 2023 and 2024, and those for the chase and for visitors on 2023 to 2026.
- **Assumes:** the judges know the results of the day before. Only the top division's cards for days 1 to 13 are made earlier, before the bouts of the day before. The lower four divisions, and their visits to juryo, are planned for two days at once, and for three at the end.

## Calc 14: Fame of a Stable

- **Code:** `fadeFame` and `addFame` in [game/src/world/record.ts](../game/src/world/record.ts)
- **Formula:** after each tournament, fame = `fame.kept` × fame + points for each salaried wrestler + `fame.champion` for a title in the top division.
- **Points:** `fame.byTitle`: 6 for a yokozuna, 3 for an ozeki, 1.5 for the rest of the top division and 1 in juryo.
- **Fading:** 0.9857 is kept each time, so half is gone after eight years.
- **Used by:** the recruits' choice in Calc 9.
- **Source:** ticket #33. The numbers are first guesses.
- **Assumes:** fame comes only from results. A master's own career adds nothing yet.

## Calc 15: The Invented Start

- **Code:** [game/src/world/start.ts](../game/src/world/start.ts)
- **Level:** read from `start.levels` by the place on the first list, on straight lines between `start.places`, plus `start.levelSpread` × a bell-curve draw.
- **Age:** the same way from `start.ages` and `start.ageSpread`, between 15 and 40.
- **First list:** the real sizes of the divisions, with one yokozuna and two of each rank down to komusubi.
- **Public comments:** `diary.voices` weighs who speaks about a weak yokozuna: a member of the council, a stable master or the press.
- **Source:** first guesses. Every comparison leaves out the first 40 years, so they need not be exact.
- **Assumes:** nobody has a past in the diary from before the start, and nobody is hurt when it begins.
- **Real starts:** a [real world](real-start.md) uses none of these numbers. Its levels come from Calc 19.

## Calc 16: Getting Hurt

- **Code:** `bornProneness`, `chanceAfterBout` and `chanceBefore` in [game/src/injuries/hurt.ts](../game/src/injuries/hurt.ts)
- **Proneness:** each wrestler is born with a hidden one, for life: e^(spread × a bell-curve draw − spread² / 2). It is 1 on average. With `injuries.pronenessSpread` at 0.7, one in ten has about twice the usual risk or more.
- **After a bout:** chance = proneness × `injuries.afterLoss`, 0.83%, or × `injuries.afterWin`, 0.145%. Most injuries happen in a fall, so losers are hurt more often.
- **Before a tournament:** chance = proneness × `injuries.before`: 1.3% in the top two divisions and 3.6% below. Whoever is hurt then misses all of it.
- **Result:** 0.37 to 0.40 drop-outs in 100 bouts, against 0.34 to 0.46 in real sumo, and 84% of them after a loss, against 85%.
- **Changed since the plan:** it began with 0.61% and 0.12%, the real rates of a drop-out. That gave only 0.28 to 0.30 drop-outs, because the most prone are away more often and so fight fewer bouts.
- **Source:** ticket #31, from counts of real tournaments.
- **Assumes:** age, weight and technique do not matter yet, and every injury is of the same kind.

## Calc 17: Staying Out and Coming Back

- **Code:** `backOn`, `nextMissed`, `strengthOf` and `healed` in [game/src/injuries/hurt.ts](../game/src/injuries/hurt.ts)
- **Back in the same tournament:** 36% (`returns`) of those below ozeki who are hurt by day 8 (`returnsBy`). They lose the next bout by default and fight again 3 to 5 days (`daysOut`) after it.
- **Later tournaments:** `missed` gives the chance to miss none, one, two, or three to six of them: 76%, 17%, 3.5% and 3.5%.
- **Soreness:** each new injury sets it to 2.4 points of level (`soreness`). Each full tournament keeps 72% of it (`sorenessKept`), and below 0.1 it is gone.
- **Result:** 22% of drop-outs are back in the same tournament, against 24% in real sumo. In the first two tournaments after an absence, wrestlers win 1.5 percentage points fewer bouts than their level says, against about 3. A year later nothing is left to measure. 7% of absences end the career (Calc 7), against 8%.
- **Source:** ticket #31, from counts of real tournaments.
- **Assumes:** nobody comes back too early, and nobody chooses when to come back.

## Calc 18: Withdrawing by Choice

- **Code:** `chanceToSitOut` and `chanceToWithdraw` in [game/src/injuries/withdraw.ts](../game/src/injuries/withdraw.ts)
- **When:** only a yokozuna or an ozeki does, and only right after a loss. A yokozuna may also sit out a whole tournament: 10% (`withdrawing.yokozunaStart`).
- **Yokozuna:** 50% (`yokozunaBehind`) with at least two losses and no more wins than losses, 15% (`yokozunaLosing`) from four losses (`yokozunaLosses`), and always (`yokozunaLost`) with seven, since one more makes a losing record.
- **Ozeki:** 15% (`ozekiBehind`) with more losses than wins, from four losses (`ozekiLosses`), but only if the next losing record does not cost the rank. 35% (`ozekiLost`) once eight losses make a winning record impossible, for everyone.
- **Result:** yokozuna miss a day or more in 28% of their tournaments, against 29% in real sumo, and all 15 days in 12%, against 12.7%. Of the losing records of ozeki who are not in danger, 63% include missed days, against 62%.
- **Changed since the plan:** the chances of an ozeki began at 60% and 90%. Then 91% of those losing records included missed days.
- **Source:** the owner's decisions in tickets #31 and #36.
- **Assumes:** only the record matters. Personality has no part in it yet.

## Calc 19: The Level of a Real Wrestler

- **Code:** `estimateLevels` in [game/src/start/estimate.ts](../game/src/start/estimate.ts)
- **What it gives:** a level and a spread for each wrestler on the list. Each new world draws the level from a bell curve with that average and that spread.
- **What it reads:** who beat whom in the last 12 tournaments, oldest first, with everyone in them. It uses the game's own rules, so a real and a generated wrestler with the same results count as equally strong.
- **First guess:** the first time someone is on a list, the usual level of their place, with a spread of 18 points (`estimate.firstSpread`). The usual level is read from `estimate.levels` on straight lines between `estimate.places`. Someone on their first list after the tournament they joined in counts as a recruit who came the same way (Calc 9) and has grown since (Calc 6), because a newcomer's first place says next to nothing.
- **After each tournament:** everyone moves to the strengths that explain all its bouts best, given the odds of Calc 1 and what was believed before. The strength in one tournament is level plus form, so part of a surprise is put down to form: share for the level = V / (V + F), where V is the spread of the belief squared and F is `bouts.formSpread` squared. V then shrinks by share² × (V + F − 1 / (1 / (V + F) + what the bouts say)). A bout says `bouts.pointWeight`² × chance × (1 − chance) about each of the two.
- **Until the next tournament:** the usual growth of Calc 6 for that age and way in, and V grows by the luck of that growth squared. A cancelled tournament counts as time passing.
- **The scale:** `estimate.levels` are the average levels in settled worlds, measured in 32 of them over 100 years each (seeds 201 to 232), from the 41st year on. A test measures them again in 4 other worlds and prints a new scale if a part of the list is off by more than 4 points. `node game/tests/settled.ts 16` prints it for more worlds.
- **Result:** in 12 generated worlds that no setting was measured in, it missed the true level by 6.5 points on average (seeds 411 to 422), and the place alone by 10.6. 64% of the true levels lie within one spread and 93% within two. A perfect spread would hold 68% and 95%, so it is a little too sure.
- **Source:** ticket #40 asks for levels from results against known opponents.
- **Assumes:** nobody was hurt or weakened when they fought, a stable's training is average, and nobody's timing or speed of growth is known. Form counts as new in each tournament, though Calc 2 keeps 67% of it, which is one reason why the estimate is a little too sure. Newcomers from a university without special entry start about 11 points too high, because the best of them do get it. Two to five results put that right.

## Calc 20: What Else the Record Says

- **Code:** `bestLevel`, `pronenessFrom` and `stillHurt` in [game/src/start/hidden.ts](../game/src/start/hidden.ts)
- **Best level so far:** level + points read from `estimate.bestAbove`, by how far the level lies below the usual level of the best rank ever held (`estimate.belowBest`). 10 points below adds 3.5, and 45 points below adds 28. It was measured in the same 32 settled worlds. With it, wrestlers in generated worlds think of leaving 0.99 times as often as with their true best level, and between 0.89 and 1.11 times in each division.
- **Proneness to injury:** the number of absences is compared with the number expected of someone average, from Calc 16 and the bouts fought. A long absence is one injury. The logarithm of the proneness is then drawn from a bell curve around its likeliest value, given that count and the spread everyone is born with. So with few results it stays close to anyone's. Tournaments as a yokozuna or an ozeki are left out, because they also withdraw by choice (Calc 18).
- **Still hurt:** someone absent at the end of the last tournament draws what is left of it from Calc 17, given how long it has lasted. For example, 24% of those who dropped out in that tournament miss the next, and 50% of those who then missed two more. Someone with a salary fought to the end if they have a bout on the last day, and anyone else if they have one in the last three days.
- **Soreness:** worked out from the record by the rule of Calc 17. Each absence sets it anew, and each full tournament keeps 72% of it.
- **Yokozuna and ozeki:** for these two, absences count as injuries. In generated worlds only 4% of those who drop out miss the next tournament hurt, because most withdraw by choice. In real sumo from 1986 to 2012, a yokozuna who dropped out missed all of the next one in 37% of 35 cases, and an ozeki in 22% of 67 (counted from the results of [Sumo-API](https://www.sumo-api.com)). The draw gives 24%, and a yokozuna also sits out 10% by choice (Calc 18).
- **Source:** ticket #40 and the plan of #75.
- **Assumes:** a real absence is an injury. The record gives no reason, so the diary dates such an injury to the first day of the game and says nothing about the time before.

## Calc 21: The Miss of a Forecast

- **Code:** `compareForecast` in [game/src/start/forecast.ts](../game/src/start/forecast.ts), run by [game/tools/forecast.ts](../game/tools/forecast.ts)
- **Forecast:** many worlds start from the same real list. For each wrestler it is the middle one of the places they reach, in the worlds where they are still on the list. If they are in none, it is the place they started from.
- **Miss:** the usual level of the forecast place less the usual level of the real place, without its sign, averaged over everyone really still on the list. Points of level are used because ten places mean far more at the top than at the bottom.
- **Nobody moves:** the same miss if everyone keeps their place. The answer is the first as a share of the second.
- **One world alone:** the miss of each single world, averaged. A single world is one possible future, so it is no better than "nobody moves".
- **Cancelled tournaments:** the game holds every tournament, so from January 2020 it holds one more than there really was.
- **People who cannot be matched:** the tool stops, because they would count as having left.
- **Luck in the answer:** batches of 40 worlds from January 2013 differ by 0.3 to 0.7 points (one spread), so smaller differences between two versions of the game mean nothing.
- **Source:** ticket #36 asks for a forecast that beats "nobody moves".
- **Assumes:** the last places of the list are all alike, because the scale is flat below place 480.
