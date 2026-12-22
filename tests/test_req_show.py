"""Cards, impact and lists for people (Project.4 and Project.4.4)."""

import io
import os

import pytest

from tests.req_project import Project, need, requirement
from tools.req.__main__ import main
from tools.req.cards import WIDTH, use_color
from tools.req.lock import write_lock

NEW_TEXT = "The game SHALL finish a bout within 5 s."


def results(project: Project, **outcomes: bool) -> None:
    cases = "".join(
        f'<testcase classname="tests.test_bout" name="{name}">'
        f"{'' if passed else '<failure/>'}</testcase>"
        for name, passed in outcomes.items()
    )
    file = project.write("test-results/pytest.xml", f"<testsuite>{cases}</testsuite>")
    later = (project.root / "tests/test_bout.py").stat().st_mtime + 10
    os.utime(file, (later, later))


def run(project: Project, capsys: pytest.CaptureFixture[str], *arguments: str) -> str:
    assert main(list(arguments), project.root) == 0
    return capsys.readouterr().out


def rows(card: str) -> dict[str, str]:
    """Each row's text, with its continued lines joined."""
    found: dict[str, str] = {}
    name = ""
    for line in card.splitlines()[2:]:
        name = line[:11].strip() or name
        found[name] = f"{found.get(name, '')} {line[11:].strip()}".strip()
    return found


def in_doubt(project: Project) -> None:
    """Bouts.1 is at revision 2, and neither its evidence nor its child was reviewed."""
    project.change(
        modified=(requirement("Bouts.1", "Bouts@1", statement=NEW_TEXT, revision="2"),)
    )


def test_card_has_every_field(project: Project, capsys: pytest.CaptureFixture[str]):
    results(project, test_same_seed=True)
    project.start_git()
    project.git("add", "-A")
    project.git("commit", "-m", "Add bouts (#7)")
    project.git("update-ref", "refs/remotes/origin/main", "main")
    today = project.git("log", "-1", "--format=%cs")
    assert run(project, capsys, "show", "Bouts.1") == (
        "THE REQUIREMENT, STRUCTURED\n"
        "\n"
        "id         Bouts.1\n"
        "text       The game SHALL finish a bout within 60 s.\n"
        "parent     Bouts    derives · reviewed at rev 1\n"
        "children   Bouts.1.1\n"
        "verify     Test: test_same_seed    pass · re-opens on change\n"
        "critical   Medium\n"
        f"history    rev 1 · In force · {today}, pull request #7\n"
    )


def test_card_of_a_need(project: Project, capsys: pytest.CaptureFixture[str]):
    card = rows(run(project, capsys, "show", "Bouts"))
    assert card["parent"] == "none"
    assert card["verify"].startswith("Children")
    assert card["history"] == "rev 1 · state unknown"


def test_card_shows_what_is_in_doubt(project: Project, capsys: pytest.CaptureFixture[str]):
    in_doubt(project)
    results(project, test_same_seed=True)
    changed = rows(run(project, capsys, "show", "Bouts.1"))
    assert "pass · RE-OPENED: confirmed at rev 1, now rev 2" in changed["verify"]
    assert "1 link to review" in changed["children"]
    child = rows(run(project, capsys, "show", "Bouts.1.1"))
    assert "SUSPECT: reviewed at rev 1, now rev 2" in child["parent"]


def test_card_shows_an_upstream_suspect(project: Project, capsys: pytest.CaptureFixture[str]):
    project.change(capability="needs", modified=(need(statement=NEW_TEXT, revision="2"),))
    assert "upstream suspect" in rows(run(project, capsys, "show", "Bouts.1.1"))["parent"]


def test_card_with_several_parents_and_tests(
    project: Project, capsys: pytest.CaptureFixture[str]
):
    project.change(
        added=(
            requirement(
                "Bouts.2",
                "Bouts@1; Bouts.1@1",
                verified="Test: `tests/test_bout.py::test_same_seed`, `::test_other` @1",
                criticality="High",
            ),
        )
    )
    results(project, test_same_seed=True, test_other=False)
    card = run(project, capsys, "show", "Bouts.2")
    assert "parent     Bouts    derives · reviewed at rev 1\n" in card
    assert "           Bouts.1    also traces to · reviewed at rev 1\n" in card
    assert "verify     Test: test_same_seed    pass" in card
    assert "           Test: test_other    fail" in card
    assert "critical   High    change needs the owner's approval\n" in card


def test_card_shows_planned_evidence_and_open_items(
    project: Project, capsys: pytest.CaptureFixture[str]
):
    planned = "Planned: Test: `tests/test_bout.py::test_later`"
    gap = requirement(
        "Bouts.3", "Bouts@1", verified="Gap: a trial", extra="**TBR:** 2999-01-31 the limit"
    )
    project.change(added=(requirement("Bouts.2", "Bouts@1", verified=planned), gap))
    assert "test_later    planned" in run(project, capsys, "show", "Bouts.2")
    card = rows(run(project, capsys, "show", "Bouts.3"))
    assert card["verify"].startswith("Gap: a trial")
    assert card["open"] == "2999-01-31 the limit"


def test_card_shows_when_a_checklist_row_was_checked(
    project: Project, capsys: pytest.CaptureFixture[str]
):
    project.write(
        "openspec/inspection-checklist.md",
        "| Row | Requirement | How | Last checked | Result |\n|---|---|---|---|---|\n"
        "| Ring size | Bouts.2@1 | Look | 2026-12-01 | Passed |\n",
    )
    looked = requirement("Bouts.2", "Bouts@1", verified='Inspection: "Ring size" @1')
    project.change(added=(looked,))
    verify = rows(run(project, capsys, "show", "Bouts.2"))["verify"]
    assert verify == 'Inspection: "Ring size" checked 2026-12-01 · re-opens on change'


def test_long_text_wraps(project: Project, capsys: pytest.CaptureFixture[str]):
    text = "The game SHALL " + "finish every bout in good order and " * 8 + "stop within 60 s."
    tests = ", ".join(f"`::test_{'long_name_' * 7}{n}`" for n in range(2))
    project.change(
        added=(
            requirement(
                "Bouts.2",
                "Bouts@1",
                statement=text,
                verified=f"Test: `tests/test_bout.py::test_same_seed`, {tests} @1",
            ),
            *(requirement(f"Bouts.2.{n}", "Bouts.2@1") for n in range(1, 20)),
        )
    )
    card = run(project, capsys, "show", "Bouts.2")
    assert rows(card)["text"] == text
    assert rows(card)["children"] == ", ".join(f"Bouts.2.{n}" for n in range(1, 20))
    long = [line for line in card.splitlines() if len(line) > WIDTH]
    assert all("long_name" in line and "not run" not in line for line in long)


class Terminal(io.StringIO):
    def isatty(self) -> bool:
        return True


def test_no_color_when_not_a_terminal(
    project: Project, capsys: pytest.CaptureFixture[str], monkeypatch: pytest.MonkeyPatch
):
    monkeypatch.delenv("NO_COLOR", raising=False)
    assert "\x1b" not in run(project, capsys, "show", "Bouts.1")
    assert not use_color(io.StringIO())
    assert use_color(Terminal())
    terminal = Terminal()
    monkeypatch.setattr("sys.stdout", terminal)
    main(["show", "Bouts.1"], project.root)
    assert "\x1b" in terminal.getvalue()
    monkeypatch.setenv("NO_COLOR", "1")
    assert not use_color(Terminal())


@pytest.mark.parametrize("command", ["show", "impact"])
def test_unknown_id_suggests_close_ones(
    project: Project, capsys: pytest.CaptureFixture[str], command: str
):
    assert main([command, "bouts.1.2"], project.root) == 2
    message = capsys.readouterr().err
    assert "bouts.1.2" in message
    assert "Bouts.1.1" in message


def test_impact_lists_both_directions(project: Project, capsys: pytest.CaptureFixture[str]):
    results(project, test_same_seed=True)
    text = run(project, capsys, "impact", "Bouts.1")
    above, below = text.split("BELOW")
    assert "Bouts " in above.split("ABOVE")[1]
    line = next(line for line in below.splitlines() if "Bouts.1.1" in line)
    assert "pass" in line
    assert "link reviewed" in line

    in_doubt(project)
    below = run(project, capsys, "impact", "Bouts").split("BELOW")[1]
    lines = {line.split()[0]: line for line in below.splitlines() if line.startswith("  ")}
    assert "re-opened" in lines["Bouts.1"]
    assert "link suspect" in lines["Bouts.1.1"]


def test_impact_with_nothing_above_or_below(
    project: Project, capsys: pytest.CaptureFixture[str]
):
    assert run(project, capsys, "impact", "Bouts").count("none") == 1
    assert run(project, capsys, "impact", "Bouts.1.1").count("none") == 1


def listed(project: Project, capsys: pytest.CaptureFixture[str], *filters: str) -> list[str]:
    lines = run(project, capsys, "list", *filters).splitlines()
    return [line.split()[0] for line in lines if line.startswith(("Bouts", "Money"))]


def test_list_filters(project: Project, capsys: pytest.CaptureFixture[str]):
    project.spec("needs", need(), need("Money"))
    project.spec(
        "money",
        requirement("Money.1", "Money@1", criticality="High", verified="Analysis: sums @1"),
        requirement("Money.10", "Money@1", criticality="High"),
        requirement("Money.9", "Money@1"),
    )
    in_doubt(project)
    everything = ["Bouts", "Bouts.1", "Bouts.1.1", "Money", "Money.1", "Money.9", "Money.10"]
    assert listed(project, capsys) == everything
    assert listed(project, capsys, "--criticality", "high") == ["Money.1", "Money.10"]
    assert listed(project, capsys, "--need", "Money") == everything[3:]
    assert listed(project, capsys, "--method", "analysis") == ["Money.1"]
    assert listed(project, capsys, "--doubt") == ["Bouts.1", "Bouts.1.1"]
    assert listed(project, capsys, "--state", "unknown") == everything
    assert listed(project, capsys, "--state", "in-force") == []
    both = ("--criticality", "High", "--method", "Test", "--need", "Money")
    assert listed(project, capsys, *both) == ["Money.10"]


def test_list_with_no_matches_says_so(project: Project, capsys: pytest.CaptureFixture[str]):
    assert "No requirements match" in run(project, capsys, "list", "--criticality", "Low")


def test_list_filters_by_state(project: Project, capsys: pytest.CaptureFixture[str]):
    project.start_git()
    project.git("add", "-A")
    project.git("commit", "-m", "Start")
    project.git("update-ref", "refs/remotes/origin/main", "main")
    project.change(added=(requirement("Bouts.2", "Bouts@1"),))
    assert listed(project, capsys, "--state", "proposed") == ["Bouts.2"]
    assert listed(project, capsys, "--state", "in-force") == ["Bouts", "Bouts.1", "Bouts.1.1"]


def test_list_rejects_an_unknown_need(project: Project, capsys: pytest.CaptureFixture[str]):
    assert main(["list", "--need", "Bout"], project.root) == 2
    assert "Bouts" in capsys.readouterr().err


def test_check_and_lock_commands(project: Project, capsys: pytest.CaptureFixture[str]):
    write_lock(project.root)
    project.spec("other", requirement("Bouts.2", "Bouts@1"))
    assert main(["check"], project.root) == 1
    assert "[lock-record]" in capsys.readouterr().out
    assert "4 requirements" in run(project, capsys, "lock")
    assert "0 breaks" in run(project, capsys, "check")

    in_doubt(project)
    listed_only = run(project, capsys, "check")
    assert "0 breaks, 2 to settle" in listed_only
    assert "[settled]" in listed_only

    project.spec("bouts", requirement("Bouts.1", "Bouts@1", statement="It ends."))
    assert main(["lock"], project.root) == 1
    assert "[one-shall]" in capsys.readouterr().out
