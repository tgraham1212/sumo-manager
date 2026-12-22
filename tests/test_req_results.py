"""Test results reach the requirement they prove (Project.4.7)."""

import os
import tomllib

from tests.req_project import Project
from tools.checks import ROOT
from tools.req.results import read_results

TEST = "tests/test_bout.py::test_same_seed"
PASS = ""
FAIL = "<failure message='no'/>"
ERROR = "<error message='no'/>"
SKIP = "<skipped/>"


def report(
    project: Project, *cases: tuple[str, str], name: str = "pytest", later: int = 10
) -> None:
    """Writes a report dated some seconds after the test file."""
    body = "".join(
        f'<testcase classname="tests.test_bout" name="{case}">{result}</testcase>'
        for case, result in cases
    )
    file = project.write(
        f"test-results/{name}.xml", f"<testsuites><testsuite>{body}</testsuite></testsuites>"
    )
    when = (project.root / "tests/test_bout.py").stat().st_mtime + later
    os.utime(file, (when, when))


def test_results_reach_the_requirement(project: Project):
    report(project, *((f"test_same_seed[{n}]", FAIL if n == 3 else PASS) for n in range(5)))
    assert read_results(project.root) == {TEST: "fail"}
    report(project, *((f"test_same_seed[{n}]", PASS) for n in range(5)))
    assert read_results(project.root) == {TEST: "pass"}


def test_error_is_a_failure(project: Project):
    report(project, ("test_same_seed", ERROR))
    assert read_results(project.root) == {TEST: "fail"}


def test_skipped(project: Project):
    report(project, ("test_same_seed[1]", SKIP), ("test_same_seed[2]", SKIP))
    assert read_results(project.root) == {TEST: "not run"}
    report(project, ("test_same_seed[1]", SKIP), ("test_same_seed[2]", PASS))
    assert read_results(project.root) == {TEST: "pass"}


def test_similar_names_stay_apart(project: Project):
    report(project, ("test_same_seed", PASS), ("test_same_seed_twice", FAIL))
    assert read_results(project.root)[TEST] == "pass"


def test_report_older_than_the_test(project: Project):
    report(project, ("test_same_seed", PASS), later=-10)
    assert read_results(project.root) == {TEST: "not run"}


def test_latest_report_wins(project: Project):
    report(project, ("test_same_seed", FAIL), name="a-new", later=20)
    report(project, ("test_same_seed", PASS), name="z-old", later=10)
    assert read_results(project.root) == {TEST: "fail"}


def test_test_in_a_class(project: Project):
    project.write(
        "test-results/r.xml",
        '<testsuite><testcase classname="tests.test_bout.TestSeed" name="test_a"/></testsuite>',
    )
    assert read_results(project.root) == {"tests/test_bout.py::TestSeed::test_a": "pass"}


def test_another_languages_report(project: Project):
    project.write("ui/clock.test.ts", 'test("counts [down]", () => {})')
    project.write(
        "test-results/ui.xml",
        '<testsuite><testcase file="ui/clock.test.ts" name="counts [down]"/></testsuite>',
    )
    assert read_results(project.root) == {"ui/clock.test.ts::counts [down]": "pass"}


def test_no_reports(project: Project):
    assert read_results(project.root) == {}


def test_damaged_report_is_ignored(project: Project):
    report(project, ("test_same_seed", PASS))
    project.write("test-results/half.xml", "<testsuites><testsuite>")
    assert read_results(project.root) == {TEST: "pass"}


def test_pytest_writes_a_report():
    settings = tomllib.loads((ROOT / "pyproject.toml").read_text(encoding="utf-8"))
    options = settings["tool"]["pytest"]["ini_options"]["addopts"]
    assert "--junitxml=test-results/pytest.xml" in options
    assert "test-results/" in (ROOT / ".gitignore").read_text(encoding="utf-8").splitlines()
