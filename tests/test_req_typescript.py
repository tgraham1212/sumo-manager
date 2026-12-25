"""A TypeScript test counts as proof only if it would run, and its result is shown."""

import os
import subprocess
from datetime import date
from pathlib import Path

import pytest

from tests.req_project import Project, requirement
from tools.checks import ROOT
from tools.req.results import read_results
from tools.req.rules import check

FILE = "game/clock.test.ts"
NAME = "counts down"
RUNS = 'test("counts down", () => {});'
REPORTER = ROOT / "tools/req/node-report.mjs"


def accepts(project: Project, text: str, name: str = NAME, file: str = FILE) -> bool:
    project.write(file, text)
    named = requirement("Bouts.1", "Bouts@1", verified=f"Test: `{file}::{name}` @1")
    project.spec("bouts", named)
    return "test-exists" not in {one.rule for one in check(project.root, date(2026, 12, 25))}


@pytest.mark.parametrize(
    "text",
    [
        RUNS,
        "it('counts down', async () => { await 1; });",
        "test(`counts down`, function () {});",
        'await test("counts down", { timeout: 5 }, () => {});',
        'test("counts down", { skip: false }, () => {});',
        'test("counts down", () => {}, 1000);',
        f"import {{ test }} from 'node:test';\nconst n: number = 1;\n/* old */ {RUNS}",
    ],
)
def test_a_test_that_runs_is_accepted(project: Project, text: str):
    assert accepts(project, text)


@pytest.mark.parametrize(
    "text",
    [
        f"// {RUNS}",
        f"/*\n{RUNS}\n*/",
        'const name = "counts down";',
        f"const text = `{RUNS}`;",
        'test.skip("counts down", () => {});',
        'test.todo("counts down");',
        'test("counts down");',
        'test("counts down", { skip: true }, () => {});',
        'test("counts down", { "skip": "later" }, () => {});',
        'test("counts down", { todo: true }, () => {});',
        'test("counts down", { skip }, () => {});',
        'test("counts down", { ...options }, () => {});',
        'test("counts down", options, () => {});',
        'xit("counts down", () => {});',
        'test("counts down slowly", () => {});',
        f"if (false) {{ {RUNS} }}",
        f"function never() {{ {RUNS} }}",
        'describe("clock", () => { test("counts down", () => {}); });',
        'test("counts down", () => {',
    ],
)
def test_a_test_that_would_not_run_is_refused(project: Project, text: str):
    assert not accepts(project, text)


def test_groups_are_part_of_the_name(project: Project):
    inside = f'describe("clock", () => {{ describe("late", () => {{ {RUNS} }}); }});'
    assert accepts(project, inside, "clock::late::counts down")
    assert not accepts(project, inside, "clock::counts down")
    for off in ('describe.skip("clock", ', 'describe("clock", { skip: true }, '):
        skipped = inside.replace('describe("clock", ', off, 1)
        assert not accepts(project, skipped, "clock::late::counts down")


def test_quotes_inside_a_name(project: Project):
    assert accepts(project, r"test('a \'fast\' start', () => {});", "a 'fast' start")


@pytest.mark.parametrize("file", ["ui/a.test.tsx", "ui/a.test.mjs", "ui/a.test.js"])
def test_related_files(project: Project, file: str):
    assert accepts(project, RUNS, file=file)
    assert not accepts(project, f"// {RUNS}", file=file)


def test_a_language_the_check_cannot_read(project: Project):
    assert not accepts(project, RUNS, file="game/clock_test.gd")


def run_node(root: Path) -> None:
    command = ["node", "--test", f"--test-reporter={REPORTER.as_uri()}"]
    command += ["--test-reporter-destination=test-results/node.xml", "game/*.test.ts"]
    (root / "test-results").mkdir(exist_ok=True)
    subprocess.run(command, cwd=root, capture_output=True, check=False, timeout=60)


def test_results_from_node(project: Project):
    project.write(
        FILE,
        'import { describe, test } from "node:test";\n'
        'test("counts down", () => {});\n'
        'test("a \\"<fast>\\" & odd name", () => { throw new Error("no"); });\n'
        'test.skip("off", () => {});\n'
        'test("skips itself", (t) => { t.skip("later"); });\n'
        'describe("clock", () => {\n'
        '  test("first", () => {});\n'
        '  describe("late", () => { test("deep", () => { throw new Error("no"); }); });\n'
        '  test("last", () => {});\n'
        "});\n",
    )
    project.write("game/other.test.ts", 'import { test } from "node:test";\ntest("b", () => {});\n')
    run_node(project.root)
    assert read_results(project.root) == {
        f"{FILE}::counts down": "pass",
        f'{FILE}::a "<fast>" & odd name': "fail",
        f"{FILE}::off": "not run",
        f"{FILE}::skips itself": "not run",
        f"{FILE}::clock::first": "pass",
        f"{FILE}::clock::late::deep": "fail",
        f"{FILE}::clock::last": "pass",
        "game/other.test.ts::b": "pass",
    }


def test_a_file_that_cannot_start_proves_nothing(project: Project):
    project.write(FILE, f'import {{ test }} from "node:test";\nimport "./gone.ts";\n{RUNS}\n')
    run_node(project.root)
    assert os.path.exists(project.root / "test-results/node.xml")
    assert read_results(project.root).get(f"{FILE}::{NAME}") != "pass"
