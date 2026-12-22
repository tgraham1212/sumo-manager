"""The generated pages show what is on main, and all of it (Project.6.1 to Project.6.3)."""

import re
import time
from pathlib import Path
from urllib.parse import unquote

import pytest

from tests.req_project import requirement
from tests.wiki_project import SITE, WikiProject
from tools.wiki.pages import pages
from tools.wiki.update import read_main

NEW = "The game SHALL finish a bout within 5 s."
PAGE = "generated/requirements/{}.md"


@pytest.fixture
def project(tmp_path: Path) -> WikiProject:
    return WikiProject(tmp_path)


def made(project: WikiProject, tmp_path: Path) -> dict[str, str]:
    project.git("fetch", "-q", "origin")
    copy = tmp_path / f"copy {time.monotonic_ns()}"
    return pages(read_main(project.root, "origin/main", copy, SITE))


def links(text: str) -> set[str]:
    """Where the wiki links lead."""
    return {one.replace("\\", "") for one in re.findall(r"\[\[([^\]|]+)", text)}


def row(page: str, name: str) -> str:
    return next(line for line in page.splitlines() if line.startswith(f"| {name} |"))


def test_page_for_each_requirement(project: WikiProject, tmp_path: Path):
    found = made(project, tmp_path)
    folder = PAGE.format("*").rsplit("/", 1)[0]
    ids = {"Bouts", "Saves", "Bouts.1", "Bouts.1.1", "Bouts.2", "Saves.1"}
    assert {path for path in found if path.startswith(folder)} == {PAGE.format(id) for id in ids}

    page = found[PAGE.format("Bouts.2")]
    assert {PAGE.format("Bouts"), PAGE.format("Saves")} <= links(row(page, "parent"))
    for parent in ("Bouts", "Saves"):
        assert PAGE.format("Bouts.2") in links(row(found[PAGE.format(parent)], "children"))
    assert r"A bout \| is saved" not in page.split("---")[1]  # only tables need the mark
    assert "The game SHALL finish a bout within 60 s." in row(page, "text")
    assert f"[test_same_seed]({SITE}/blob/main/tests/test_bout.py)" in row(page, "verify")
    assert "not run" not in page
    assert "In force" in row(page, "history")
    assert f"[pull request #1]({SITE}/pull/1)" in row(page, "history")
    assert "- **WHEN** it starts\n- **THEN** it ends\n" in page
    assert "Bouts are short." in found[PAGE.format("Bouts.1")]


def test_properties_fill_the_table(project: WikiProject, tmp_path: Path):
    found = made(project, tmp_path)
    properties = found[PAGE.format("Bouts.1.1")].split("---")[1]
    for line in (
        'id: "Bouts.1.1"',
        'need: "Bouts"',
        'state: "In force"',
        'criticality: "Medium"',
        'evidence: "analysis"',
        'links: "link reviewed"',
        "cssclasses: [requirement-card]",
    ):
        assert line in properties.splitlines()
    used = set(re.findall(r"note\.(\w+)", found["generated/Requirements.base"]))
    assert used <= set(re.findall(r"^(\w+):", properties, re.MULTILINE))
    ids = ("Bouts", "Bouts.1", "Bouts.1.1", "Bouts.2", "Saves", "Saves.1")
    orders = [re.search(r"order: (\d+)", found[PAGE.format(id)])[1] for id in ids]
    assert orders == sorted(orders, key=int)


def test_need_lists_everything_below_it(project: WikiProject, tmp_path: Path):
    page = made(project, tmp_path)[PAGE.format("Bouts")]
    below = page.split("## Everything below it")[1]
    assert links(below) == {PAGE.format(id) for id in ("Bouts.1", "Bouts.1.1", "Bouts.2")}


def test_second_parent_does_not_move_a_requirement(project: WikiProject, tmp_path: Path):
    project.spec(
        "saves",
        requirement("Saves.2", "Saves@1"),
        requirement("Saves.3", "Saves@1"),
        requirement("Saves.3.1", "Saves.3@1; Saves.2@1"),
    )
    project.publish()
    below = made(project, tmp_path)[PAGE.format("Saves")].split("## Everything below it")[1]
    lines = below.replace("[[generated/requirements/", "").splitlines()
    names = [line.split(".md|")[0] for line in lines]
    assert names[2:] == ["- Bouts.2", "- Saves.1", "- Saves.2", "- Saves.3", "  - Saves.3.1"]


def test_approved_change_is_shown_beside_the_text_in_force(project: WikiProject, tmp_path: Path):
    project.change(
        "quicker",
        modified=(requirement("Bouts.1", "Bouts@1", statement=NEW, revision="2"),),
        added=(requirement("Bouts.1.2", "Bouts.1@2", verified="Planned: Test: `t.py::a`"),),
        removed=("Bouts.2 A bout | is saved",),
    )
    project.publish("Plan (#2)")
    found = made(project, tmp_path)
    in_force, approved = found[PAGE.format("Bouts.1")].split("## Approved, not built")
    assert "within 60 s." in row(in_force, "text")
    assert NEW not in in_force
    assert NEW in approved
    assert "generated/documents/openspec/changes/quicker/proposal.md" in links(approved)
    assert PAGE.format("Bouts.1.2") in links(row(in_force, "children"))
    assert 'state: "Approved, not built"' in found[PAGE.format("Bouts.1.2")]
    assert "removes it" in found[PAGE.format("Bouts.2")].split("## Approved, not built")[1]
    assert "## Approved, not built" not in found[PAGE.format("Bouts.1.1")]


def test_drafts_stay_out(project: WikiProject, tmp_path: Path):
    before = made(project, tmp_path)
    project.git("switch", "-q", "-c", "draft")
    project.spec("saves", requirement("Saves.2", "Saves@1", statement=NEW))
    project.write("docs/guide.md", "# Draft\n")
    project.write("docs/new.md", "# Draft\n")
    assert made(project, tmp_path) == before  # not committed
    project.git("add", "-A")
    project.git("commit", "-m", "Draft")
    assert made(project, tmp_path) == before
    project.git("switch", "-q", "main")
    project.git("commit", "--allow-empty", "-m", "Not merged on GitHub")
    assert made(project, tmp_path) == before


def test_copy_of_each_document(project: WikiProject, tmp_path: Path):
    project.write("docs/with properties.md", "---\nname: x\n---\n\n# Named\n")
    project.publish()
    found = made(project, tmp_path)
    tracked = project.git("ls-files", "*.md").splitlines()
    wanted = {f"generated/documents/{path}" for path in tracked if not path.startswith(".")}
    assert {path for path in found if path.startswith("generated/documents/")} == wanted
    assert not any(".github" in path for path in found)
    named = found["generated/documents/docs/with properties.md"]
    assert named.startswith("---\nname: x\n---\n")


def test_links_still_lead_somewhere(project: WikiProject, tmp_path: Path):
    found = made(project, tmp_path)
    guide = found["generated/documents/docs/guide.md"]
    assert "[the rules](rules.md#Fair%20play)" in guide
    assert f"[the code]({SITE}/blob/main/game/bout.py)" in guide
    assert "[this](#More)" in guide
    assert "[not a link](../game/bout.py)" in guide
    notes = {"wiki/index.md", "generated/Status.md"}  # one is the owner's, one is the update's
    for path, text in found.items():
        for target in links(text) - notes:
            assert unquote(target) in found, f"{path} leads to {target}"
    home = links(found["generated/Home.md"])
    assert "generated/Requirements.base" in links(found["generated/Requirements.md"])
    assert {"generated/Requirements.md", "wiki/index.md", PAGE.format("Bouts")} <= home
    assert "generated/documents/docs/guide.md" in home


def test_this_project(tmp_path: Path):
    """The real documents, as they are here."""
    from tools.checks import ROOT

    found = pages(read_main(ROOT, "HEAD", tmp_path / "copy", SITE))
    for path, text in found.items():
        for target in links(text) - {"wiki/index.md", "generated/Status.md"}:
            if path.startswith("generated/documents/"):
                continue  # a document may show such a link as an example
            assert unquote(target) in found, f"{path} leads to {target}"


def test_a_thousand_requirements(project: WikiProject, tmp_path: Path):
    many = [requirement(f"Saves.2.{number}", "Saves.2@1") for number in range(1, 1000)]
    project.spec("saves", requirement("Saves.2", "Saves@1"), *many)
    project.publish()
    began = time.monotonic()
    assert len(made(project, tmp_path)) > 1000
    assert time.monotonic() - began < 30
