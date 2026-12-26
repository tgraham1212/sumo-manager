// The world report as one web page that needs nothing else: no script, font or picture from outside.
//
// The answers are drawn like a tournament's star chart, where a white star is a win and a black star
// a loss. As on a banzuke, what matters most is written largest: here, the facts that fail.

import type { Told } from "../stories/tell.ts";
import { type FactRow, RECORD } from "./facts.ts";
import type { Answer } from "./verdict.ts";
import type { Version } from "./version.ts";

export interface Report {
  rows: FactRow[];
  last: Version | null; // what the changes are measured from
  careers: Told[];
  about: {
    seeds: number[];
    years: number; // that each world ran, the start-up years included
    startUpYears: number;
    drift: number | null; // points of level
    wrestlers: number; // on average
    mostTitles: number[]; // of one wrestler, in each fifty years
  };
}

const MOST_DRIFT = 3; // Realism.3

/** The answers, those that need attention first. */
const ANSWERS: { answer: Answer; mark: string; word: string; meaning: string }[] = [
  {
    answer: "fail",
    mark: "black",
    word: "Fail",
    meaning: "Outside the wider limits, even after allowing for luck.",
  },
  {
    answer: "not enough evidence",
    mark: "open",
    word: "Too little evidence",
    meaning: "Luck alone could have moved it across a limit. More worlds would settle it.",
  },
  {
    answer: "warning",
    mark: "half",
    word: "Warning",
    meaning: "Inside the wider limits, but not where real sumo most likely lies.",
  },
  {
    answer: "not simulated yet",
    mark: "none",
    word: "Not simulated yet",
    meaning: "The game does not do this yet, or its number never changes.",
  },
  { answer: "pass", mark: "white", word: "Pass", meaning: "Where real sumo most likely lies." },
];

export function reportPage({ rows, last, careers, about }: Report): string {
  const facts = inOrder(rows.filter(({ mustPass }) => mustPass));
  const checks = inOrder(rows.filter(({ mustPass }) => !mustPass));
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>World report</title>
<style>${STYLE}</style>
</head>
<body>
<header><h1>World report</h1></header>
<main>
${summary(facts, about)}
<section>
<h2>The must-pass facts</h2>
<p class="note">Each one compares the simulated worlds with real sumo. Those that need attention come first.${last ? sinceText(last, about) : ""}</p>
${table(facts, true, last !== null)}
</section>
<section class="quiet">
<h2>Extra checks</h2>
<p class="note">These can only warn. They never stop a world from being accepted.</p>
${table(checks, false, last !== null)}
</section>
<section>
<h2>Three careers</h2>
<p class="note">Told from the diaries and results of one simulated world. Every name is invented.</p>
${careers.length > 0 ? careers.map(career).join("\n") : "<p>The world ran too short for a whole career after its start-up years.</p>"}
</section>
</main>
</body>
</html>
`;
}

const inOrder = (rows: readonly FactRow[]): FactRow[] =>
  ANSWERS.flatMap(({ answer }) => rows.filter((row) => row.answer === answer));

function summary(facts: readonly FactRow[], about: Report["about"]): string {
  const { seeds, years, startUpYears, wrestlers } = about;
  const counts = ANSWERS.map((one) => ({
    ...one,
    count: facts.filter(({ answer }) => answer === one.answer).length,
  }));
  const passed = counts.find(({ answer }) => answer === "pass")?.count ?? 0;
  const said = counts.map(({ count, word }) => `${word}: ${count}`).join(", ");
  return `<section class="summary">
<p class="lead">${passed} of the ${facts.length} must&#8209;pass facts ${passed === 1 ? "passes" : "pass"}.</p>
<div class="stars" role="img" aria-label="${safe(said)}" style="--stars: ${facts.length}">
${facts.map(({ answer }) => star(answer)).join("")}
</div>
<ul class="answers">
${counts.map(({ answer, count, word, meaning }) => `<li>${star(answer)}<strong>${count}</strong> <span><b>${word}.</b> ${meaning}</span></li>`).join("\n")}
</ul>
<div class="text">
<p>${seeds.length === 1 ? "One world" : `${seeds.length} worlds`} ran for ${years} years${seeds.length === 1 ? "" : " each"}, from ${seeds.length === 1 ? "seed" : "seeds"} ${seeds.join(", ")}. The first ${startUpYears} years are left out, because an invented start needs time to settle. On average ${Math.round(wrestlers)} wrestlers were active.</p>
<p>${driftText(about.drift)}</p>
<p>${titlesText(about.mostTitles)}</p>
<p>${usesText(facts)}</p>
</div>
</section>`;
}

/** What the changes are measured from. */
function sinceText({ name, seeds, years }: Version, about: Report["about"]): string {
  const isSame = years === about.years && seeds.join() === about.seeds.join();
  const caution = isSame ? "" : " It was measured in other worlds, so part of each change is luck.";
  return ` Changes are since the version “${safe(name)}”.${caution} Facts whose change is in bold moved by more than luck explains.`;
}

function titlesText(most: readonly number[]): string {
  if (most.length === 0) return "How many championships one wrestler can win was not measured, because these worlds ran too short.";
  const average = most.reduce((sum, titles) => sum + titles, 0) / most.length;
  return `The best wrestler of each fifty years won ${Math.round(average)} championships on average, from ${Math.min(...most)} to ${Math.max(...most)}. The real record is ${RECORD}.`;
}

/** Facts we tune to come right by themselves, so the others are counted apart. */
function usesText(facts: readonly FactRow[]): string {
  const share = (use: FactRow["use"]) => {
    const own = facts.filter((row) => row.use === use);
    return `${own.filter(({ answer }) => answer === "pass").length} of ${own.length}`;
  };
  return `Of the facts we tune the settings to, ${share("tuned to")} pass. Of those we only judge by, ${share("judged by")} pass, and only these show whether the world is right for the right reasons.`;
}

function driftText(drift: number | null): string {
  if (drift === null) return "Whether sumo gets stronger or weaker over a century was not measured, because these worlds ran too short.";
  const size = Math.abs(drift).toFixed(1);
  const way = drift < 0 ? "fell" : "rose";
  const verdict = Math.abs(drift) <= MOST_DRIFT ? "The worlds do not drift" : "The worlds drift";
  return `${verdict}: over a century the average level of the top division ${way} by ${size} points, and up to ${MOST_DRIFT} is accepted. A wrestler 20 points above another wins about 73% of their bouts.`;
}

function table(rows: readonly FactRow[], hasLimits: boolean, hasChanges: boolean): string {
  const heads = [
    "Answer", "What it measures", "Simulated", ...(hasChanges ? ["Change"] : []), "Real sumo", "Passes within",
    ...(hasLimits ? ["Fails outside"] : []),
  ];
  return `<table>
<thead><tr>${heads.map((head) => `<th scope="col">${head}</th>`).join("")}</tr></thead>
<tbody>
${rows.map((row, index) => factRow(row, rows[index - 1]?.answer, hasLimits, hasChanges)).join("\n")}
</tbody>
</table>`;
}

function factRow(row: FactRow, above: Answer | undefined, hasLimits: boolean, hasChanges: boolean): string {
  const { mark, word } = kind(row.answer);
  const isFirst = above !== undefined && above !== row.answer;
  const cell = (label: string, text: string) => `<td data-label="${label}">${text}</td>`;
  const simulated =
    row.answer === "not simulated yet"
      ? safe(row.simulated)
      : `<b>${safe(row.simulated)}</b> <span class="margin">${safe(row.margin)}</span>`;
  return `<tr class="fact ${mark}${isFirst ? " tier" : ""}">
<td class="answer">${star(row.answer)}${word}${row.use ? `<span class="use">${row.use === "tuned to" ? "Tuned to" : "Judged by"}</span>` : ""}</td>
<th scope="row"><span class="name">${safe(row.name)}</span> <span class="about">${safe(row.about)}</span></th>
${cell("Simulated", `${simulated} <span class="unit">${safe(row.unit)}</span>`)}
${hasChanges ? cell("Change", row.isClear ? `<b>${safe(row.change)}</b>` : safe(row.change)) : ""}
${cell("Real sumo", safe(row.today))}
${cell("Passes within", safe(row.narrow))}
${hasLimits ? cell("Fails outside", safe(row.wide)) : ""}
</tr>`;
}

function career({ title, sentences }: Told): string {
  const [first, ...rest] = sentences;
  const paragraphs = Math.max(1, Math.round(rest.length / 5));
  const size = Math.ceil(rest.length / paragraphs);
  const parts = Array.from({ length: paragraphs }, (_, i) => rest.slice(i * size, (i + 1) * size));
  return `<article>
<h3>${safe(title)}</h3>
<div>
<p class="opening">${safe(first ?? "")}</p>
${parts.map((part) => `<p>${safe(part.join(" "))}</p>`).join("\n")}
</div>
</article>`;
}

function kind(answer: Answer): (typeof ANSWERS)[number] {
  const found = ANSWERS.find((one) => one.answer === answer);
  if (!found) throw new Error(`Unknown answer: ${answer}`);
  return found;
}

const star = (answer: Answer): string => `<i class="star ${kind(answer).mark}"></i>`;

const safe = (text: string): string =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

// The purple is that of the curtain above the ring. On a dark page a black star stays black.
const STYLE = `
:root {
  color-scheme: light dark;
  --paper: #f8f9f7; --ink: #1a1a1a; --soft: #595b58; --line: #d3d6d0; --curtain: #4b2a7b;
  --loss: #fbe6e4; --loss-ink: #96121c; --black: currentColor; --white: transparent;
  --brush: "Iowan Old Style", Charter, "Bitstream Charter", Constantia, Cambria, Georgia, serif;
  --plain: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
}
@media (prefers-color-scheme: dark) {
  :root {
    --paper: #181818; --ink: #ecece8; --soft: #a9aba6; --line: #3b3c3a; --curtain: #43256f;
    --loss: #3b1f20; --loss-ink: #ffaea6; --black: #000; --white: currentColor;
  }
}
* { box-sizing: border-box; }
body { margin: 0; background: var(--paper); color: var(--ink); font: 1rem/1.5 var(--plain); }
header, main { padding-inline: max(1rem, (100% - 68rem) / 2); }
header { background: var(--curtain); color: #fff; padding-block: 1.25rem; }
h1, h2, h3, p, ul { margin: 0; }
h1, h2, h3, .lead, .name { font-family: var(--brush); font-weight: 700; line-height: 1.2; text-wrap: balance; }
h1 { font-size: 1.5rem; }
h2 { font-size: 1.75rem; }
section { margin-top: 4rem; }
section:last-child { margin-bottom: 5rem; }
.note { color: var(--soft); margin: 0.35rem 0 1.25rem; max-width: 42rem; }

.summary { margin-top: 2.5rem; }
.lead { font-size: clamp(2rem, 6vw, 3.25rem); }
.star {
  display: inline-block; width: 1em; height: 1em; flex: none; border: 0.13em solid; border-radius: 50%;
  print-color-adjust: exact; -webkit-print-color-adjust: exact;
}
.star.black { background: linear-gradient(var(--black), var(--black)); }
.star.white { background: linear-gradient(var(--white), var(--white)); }
.star.half { background: linear-gradient(90deg, var(--black) 50%, var(--white) 50%); }
.star.open { border-style: dotted; }
.star.none { border-color: transparent; background: linear-gradient(currentColor, currentColor) center / 80% 0.14em no-repeat; }
.stars {
  display: grid; grid-template-columns: repeat(var(--stars), minmax(0, 2.5rem)); gap: clamp(0.2rem, 1vw, 0.6rem);
  margin: 1.5rem 0 2rem; padding-block: 1rem; border-block: 3px solid;
}
.stars .star { width: 100%; height: auto; aspect-ratio: 1; border-width: clamp(2px, 0.4vw, 4px); }
.stars .none { background-size: 80% clamp(2px, 0.4vw, 4px); }
.answers { list-style: none; padding: 0; display: grid; gap: 0.6rem 2.5rem; grid-template-columns: repeat(auto-fit, minmax(min(100%, 19rem), 1fr)); }
.answers li { display: grid; grid-template-columns: 1.1rem 1.2rem 1fr; gap: 0.5rem; align-items: baseline; font-size: 0.9375rem; }
.answers .star { align-self: start; margin-top: 0.2em; }
.answers strong { text-align: right; font-variant-numeric: tabular-nums; }
.answers span { color: var(--soft); }
.answers b { color: var(--ink); }
.text { max-width: 42rem; margin-top: 2rem; display: grid; gap: 0.75rem; }

table { width: 100%; border-collapse: collapse; border-block: 3px solid; font-variant-numeric: tabular-nums; }
th, td { text-align: left; vertical-align: baseline; padding: 0.7rem 1.25rem 0.7rem 0; font-weight: 400; }
td.answer, td[data-label="Real sumo"], td[data-label="Passes within"] { white-space: nowrap; }
td[data-label="Simulated"] { min-width: 11rem; }
td[data-label="Change"], td[data-label="Fails outside"] { min-width: 6.5rem; }
tbody th { width: 30%; }
thead th { font-size: 0.875rem; color: var(--soft); white-space: nowrap; }
tbody tr { border-top: 1px solid var(--line); }
tbody tr:first-child, tbody tr.tier { border-top: 2px solid var(--ink); }
.answer { font-weight: 600; }
td.answer, thead th:first-child { padding-left: 0.6rem; }
.answer .star { margin-right: 0.5rem; vertical-align: -0.12em; }
.use { display: block; margin-left: 1.5rem; font-size: 0.875rem; font-weight: 400; color: var(--soft); }
.name { display: block; font-size: 1.0625rem; }
.about, .unit { display: block; font-size: 0.875rem; color: var(--soft); }
.about { max-width: 26rem; }
.margin { color: var(--soft); }
.fact.black { background: var(--loss); }
.fact.black .name { font-size: 1.375rem; }
.fact.black .answer { color: var(--loss-ink); }
.fact.half .name, .fact.open .name { font-size: 1.1875rem; }
.quiet h2 { font-size: 1.25rem; }
.quiet table { border-block-width: 1px; font-size: 0.9375rem; }
.quiet .fact .name { font-size: 1rem; font-weight: 600; }

article { border-top: 1px solid var(--line); padding: 1.75rem 0; font-family: var(--brush); }
article p { font-size: 1.125rem; line-height: 1.65; max-width: 38rem; text-wrap: pretty; }
article p + p { margin-top: 1em; }
article .opening { font-size: 1.375rem; line-height: 1.45; }
h3 { font-size: 1.5rem; margin-bottom: 0.75rem; }

@media (min-width: 60rem) {
  article { display: grid; grid-template-columns: 17rem 1fr; gap: 3rem; }
}
@media (max-width: 59.99rem) {
  thead { position: absolute; display: block; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  table, tbody { display: block; }
  tbody tr { display: grid; grid-template-columns: repeat(auto-fit, minmax(8.5rem, 1fr)); gap: 0.75rem 1rem; padding: 1rem 0.6rem; }
  tbody tr:first-child { border-top: 0; }
  tbody th, tbody td, tbody td.answer { width: auto; padding: 0; }
  tbody td, tbody td.answer { white-space: normal; min-width: 0; }
  .use { display: inline; margin-left: 0.5rem; }
  tbody th, tbody td.answer { grid-column: 1 / -1; }
  tbody td.answer { margin-bottom: -0.4rem; }
  td[data-label]::before { content: attr(data-label); display: block; font-size: 0.8125rem; color: var(--soft); }
}
`;
