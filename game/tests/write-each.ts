// Writes one file of each kind that holds real wrestlers, and prints their paths. The wrestlers here
// are invented. tests/test_real_people.py looks for the mark in each file.
//
//   node game/tests/write-each.ts FOLDER
import { buildStart } from "../tools/build-start.ts";
import { invented, writeLists } from "./invented.ts";

const folder = process.argv[2];
if (!folder) throw new Error("Give a folder outside any repository");
const { lists } = invented(3);
writeLists(folder, lists);
console.log(buildStart(folder, "2027-01", () => {}));
