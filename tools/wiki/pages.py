"""Turns what is on main into wiki pages. It writes nothing.

Each kind of page is one Section, which also gives its part of the home page. A new kind,
such as a page for each game system, is one more function in SECTIONS.
"""

import json
import re
from collections.abc import Callable, Iterable
from pathlib import Path
from typing import NamedTuple

from tools.req import cards, status
from tools.req.facts import Facts, Project
from tools.req.lock import fingerprint
from tools.wiki import GENERATED
from tools.wiki.documents import copy_of, find_documents

STATUS = f"{GENERATED}/Status.md"
NOTICE = f"![[{STATUS}]]"  # shows the status note in place
TABLE = f"{GENERATED}/Requirements.base"
TABLE_MARK = "# Each update of the wiki replaces this file.\n"
PULL_REQUEST = re.compile(r"pull request #(\d+)")
CHANGE = re.compile(r"openspec/changes/(archive/)?([^/]+)/proposal\.md")

Pages = dict[str, str]  # each file's path in the wiki, and its text


class Main(NamedTuple):
    """The project as it is on GitHub's main branch."""

    copy: Path  # its files
    in_force: Project
    approved: Project  # with every change that is approved but not built
    site: str  # the repository's address on GitHub


class Section(NamedTuple):
    heading: str
    lines: list[str]
    pages: Pages


def _wiki_link(path: str, name: str, in_table: bool = False) -> str:
    """Full, because an ID such as Project.1 could be read as a file ending."""
    return f"[[{path}{chr(92) if in_table else ''}|{name}]]"


def _requirement_link(id: str, in_table: bool = False) -> str:
    return _wiki_link(f"{GENERATED}/requirements/{id}.md", id, in_table)


def _document_link(path: str, name: str) -> str:
    return _wiki_link(f"{GENERATED}/documents/{path}", name)


def _cell(text: str) -> str:
    return text.replace("|", r"\|")


def _with_pull_requests(text: str, site: str) -> str:
    return PULL_REQUEST.sub(lambda one: f"[{one[0]}]({site}/pull/{one[1]})", text)


def _table(rows: Iterable[tuple[str, list[tuple[str, str]]]]) -> list[str]:
    lines = ["| The requirement, structured | |", "|---|---|"]
    for name, entries in rows:
        shown = [f"{value} *{note}*" if note else value for value, note in entries]
        lines.append(f"| {name} | {'<br>'.join(shown)} |")
    return lines


def _card(main: Main, project: Project, facts: Facts, children: list[str]) -> list[str]:
    """The same rows as the card in the terminal, with links.

    Test results are left out, because they belong to the files on this PC and not to main.
    """
    known = {*main.in_force.ids, *main.approved.ids}
    evidence = facts.requirement.evidence
    tests = evidence.tests if evidence else ()
    rows = []
    for name, entries in cards.fields(project, facts.requirement.id, with_results=False):
        entries = [(_cell(value), _cell(note)) for value, note in entries]
        if name == "parent":
            entries = [
                (_requirement_link(value, True) if value in known else value, note)
                for value, note in entries
            ]
        elif name == "children":
            linked = ", ".join(_requirement_link(id, True) for id in children)
            entries = [(linked or "none", entries[0][1])]
        elif name == "verify" and tests:
            entries = [
                (f"Test: [{test.partition('::')[2]}]({main.site}/blob/main/{path})", note)
                for test, (_, note) in zip(tests, entries, strict=True)
                for path in [test.partition("::")[0]]
            ]
        elif name == "history":
            entries = [(_with_pull_requests(value, main.site), note) for value, note in entries]
        rows.append((name, entries))
    return _table(rows)


def _details(facts: Facts, level: str) -> list[str]:
    one = facts.requirement
    lines = [f"**Why:** {one.rationale}", ""] if one.rationale else []
    for scenario in one.scenarios:
        steps = scenario.text.replace(" - **", "\n- **")  # they were read as one line
        lines += [f"{level} Scenario: {scenario.name}", "", steps, ""]
    return lines


def _evidence(facts: Facts) -> str:
    evidence = facts.requirement.evidence
    if evidence is None:
        return "none"
    found = "planned" if evidence.planned else evidence.method.lower()
    return f"{found}, re-opened" if facts.is_reopened else found


def _children(main: Main, id: str) -> list[str]:
    views = (main.in_force.view, main.approved.view)
    found = {one.id for view in views for one in status.children(view, id)}
    return sorted(found, key=status.order)


def _requirement_page(main: Main, id: str, order: int) -> str:
    is_in_force = id in main.in_force.view.requirements
    project = main.in_force if is_in_force else main.approved
    facts = project.facts(id)
    one = facts.requirement
    children = _children(main, id)
    properties = {
        "id": one.id,
        "title": one.title,
        "need": one.id.split(".")[0],
        "state": facts.state,
        "criticality": one.criticality,
        "evidence": _evidence(facts),
        "links": cards.link_status(facts),
    }
    lines = [
        "---",
        *(f"{name}: {json.dumps(text, ensure_ascii=False)}" for name, text in properties.items()),
        f"order: {order}",
        "cssclasses: [requirement-card]",
        "---",
        NOTICE,
        "",
        f"# {one.heading}",
        "",
        *_card(main, project, facts, children),
        "",
        *_details(facts, "##"),
        f"Written in {_document_link(one.path, one.path)}.",
    ]
    if is_in_force:
        lines += _coming_change(main, id, children)
    if one.is_need:
        lines += ["", "## Everything below it", "", *_below(main, id)]
    return "\n".join(lines) + "\n"


def _coming_change(main: Main, id: str, children: list[str]) -> list[str]:
    """What an approved change will do to a requirement that is in force."""
    now = main.in_force.view.requirements[id]
    later = main.approved.view.requirements.get(id)
    if later is None:
        return ["", "## Approved, not built", "", "An approved change removes it."]
    if (later.heading, fingerprint(later)) == (now.heading, fingerprint(now)):
        return []
    facts = main.approved.facts(id)
    proposal = f"openspec/changes/{later.change}/proposal.md"
    return [
        "",
        "## Approved, not built",
        "",
        f"The change {_document_link(proposal, str(later.change))} makes it: **{later.heading}**",
        "",
        *_card(main, main.approved, facts, children),
        "",
        *_details(facts, "###"),
    ]


def _below(main: Main, id: str) -> list[str]:
    """Each requirement once, under its primary parent where that is also below this one."""
    lines = []
    views = (main.in_force.view, main.approved.view)
    family = {id, *(one.id for view in views for _, one in status.descendants(view, id))}
    seen = {id}

    def visit(current: str, depth: int) -> None:
        for child in _children(main, current):
            primary = child.rpartition(".")[0]
            if child not in seen and (primary == current or primary not in family):
                seen.add(child)
                view = main.in_force.view if child in main.in_force.ids else main.approved.view
                title = view.requirements[child].title
                lines.append(f"{'  ' * depth}- {_requirement_link(child)} {title}")
                visit(child, depth + 1)

    visit(id, 0)
    return lines or ["Nothing yet."]


def _view(name: str, rule: str | None = None) -> str:
    chosen = f"    filters:\n      and:\n        - '{rule}'\n" if rule else ""
    columns = ("title", "state", "criticality", "evidence", "links")
    return (
        f'  - type: table\n    name: "{name}"\n{chosen}    order:\n      - file.name\n'
        + "".join(f"      - note.{column}\n" for column in columns)
        + "    sort:\n      - property: note.order\n        direction: ASC\n"
    )


def _requirements(main: Main) -> Section:
    ids = sorted({*main.in_force.ids, *main.approved.ids}, key=status.order)
    made = {
        f"{GENERATED}/requirements/{id}.md": _requirement_page(main, id, order)
        for order, id in enumerate(ids, 1)
    }
    names = ("title", "state", "criticality", "evidence", "links")
    made[f"{GENERATED}/Requirements.md"] = f"{NOTICE}\n\n# All requirements\n\n![[{TABLE}]]\n"
    made[TABLE] = (
        TABLE_MARK
        + f'filters:\n  and:\n    - file.inFolder("{GENERATED}/requirements")\n'
        + "properties:\n  file.name:\n    displayName: ID\n"
        + "".join(f"  note.{name}:\n    displayName: {name.capitalize()}\n" for name in names)
        + "views:\n"
        + _view("All")
        + _view("High criticality", 'note.criticality == "High"')
        + _view("Not built yet", 'note.state != "In force"')
        + _view("Links to review", 'note.links != "link reviewed" && note.links != "-"')
    )
    lines = [f"- {_wiki_link(f'{GENERATED}/Requirements.md', 'Table of all requirements')}"]
    for id in (one for one in ids if "." not in one):
        project = main.in_force if id in main.in_force.ids else main.approved
        lines.append(f"- {_requirement_link(id)} {project.view.requirements[id].title}")
    return Section("Requirements", lines, made)


def _documents(main: Main) -> Section:
    found = find_documents(main.copy)
    made = {
        f"{GENERATED}/documents/{path}": copy_of(path, found, main.site, NOTICE) for path in found
    }
    lines = [
        f"- {_document_link(path, path)}" for path in found if not path.startswith("openspec/ch")
    ]
    changes = {path: CHANGE.fullmatch(path) for path in found}
    for heading, is_done in (("Approved changes, not built", False), ("Finished changes", True)):
        named = [
            f"- {_document_link(path, change[2])}"
            for path, change in changes.items()
            if change and bool(change[1]) == is_done
        ]
        if named:
            lines += ["", f"### {heading}", "", *named]
    return Section("Project documents", lines, made)


SECTIONS: tuple[Callable[[Main], Section], ...] = (_requirements, _documents)


def pages(main: Main) -> Pages:
    made: Pages = {}
    home = [
        NOTICE,
        "",
        "# Sumo Manager",
        "",
        "## Your notes",
        "",
        f"- {_wiki_link('wiki/index.md', 'Research, decisions and ideas')}",
        f"- [Tickets]({main.site}/issues) and [board]({main.site}/projects) on GitHub",
    ]
    for section in (make(main) for make in SECTIONS):
        made |= section.pages
        home += ["", f"## {section.heading}", "", *section.lines]
    return {f"{GENERATED}/Home.md": "\n".join(home) + "\n", **made}
