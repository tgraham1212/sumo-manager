// Writes the results of Node's test runner in the JUnit format, for test-results/.
// Node's own JUnit report leaves out each test's file, so a requirement could not find its result.
// docs/requirements.md has the command.

import { relative } from "node:path";

const escape = (text) =>
  text
    .replace(/[^\t\n\r\u0020-\uFFFD]/g, "?")
    .replace(/[&<>"\t\n\r]/g, (sign) => `&#${sign.charCodeAt(0)};`);

export default async function* report(events) {
  const names = []; // the test that is running, below the groups around it
  yield '<?xml version="1.0" encoding="utf-8"?>\n<testsuites>\n';
  for await (const { type, data } of events) {
    if (type === "test:start") {
      names.length = data.nesting;
      names.push(data.name);
    }
    if ((type !== "test:pass" && type !== "test:fail") || !data.file) continue;
    if (data.details?.type === "suite") continue; // a group: its tests are reported one by one
    const file = relative(process.cwd(), data.file).replaceAll("\\", "/");
    const name = [...names.slice(0, data.nesting), data.name].join("::");
    // `skip` and `todo` hold the reason, which can be empty.
    const isOff = data.skip !== undefined || data.todo !== undefined;
    const result = isOff ? "<skipped/>" : type === "test:fail" ? "<failure/>" : "";
    yield `<testcase file="${escape(file)}" name="${escape(name)}">${result}</testcase>\n`;
  }
  yield "</testsuites>\n";
}
