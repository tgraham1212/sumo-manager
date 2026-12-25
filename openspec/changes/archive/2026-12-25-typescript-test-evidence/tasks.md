# Tasks

No design document is needed. No calculations or feature docs are affected. No requirement is edited, so there are no children to review.

## 1. A named TypeScript test must really run

- [x] 1.1 Write tests for skipped, commented-out, unfinished and similar tests, and see them fail. Verify: each fails because the check accepts it.
- [x] 1.2 Read TypeScript and JavaScript with a parser in `tools/req/typescript.py`, and refuse languages the check cannot read. Verify: the tests of 1.1 pass, and tests that would run are still accepted.
- [x] 1.3 Say in `docs/requirements.md` how a TypeScript test is named and which forms count. Verify: its example is one the tests accept.

## 2. Node's results reach the requirement

- [x] 2.1 Write a test that runs real TypeScript tests with Node and reads the results, and see it fail. Verify: it fails because the reporter is missing.
- [x] 2.2 Add the reporter `tools/req/node-report.mjs`, and its command in `docs/requirements.md`. Verify: passing, failing, skipped and grouped tests each show the right result.

## 3. Finish

- [x] 3.1 Repeat the ticket's steps in a trial copy. Verify: the check now reports `test-exists`.
- [x] 3.2 Verify that all project checks pass.
