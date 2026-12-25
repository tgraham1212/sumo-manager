# Calculations

Every formula in the game has a section here. A change to a formula changes its section in the same pull request. The tuned numbers are in [game/settings.json](../game/settings.json), and nowhere else.

Numbers 1 to 10 are the ones planned for [the thin world](../openspec/changes/thin-world/design.md), and each arrives with its code.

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
