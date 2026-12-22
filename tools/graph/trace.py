"""Follows a requirement down to its tests and code, or a function up to its requirements."""

import difflib
from collections.abc import Collection
from typing import Any, NamedTuple

from tools.graph.index import (
    DERIVES,
    FIXTURE,
    PLANNED,
    VERIFIED,
    Index,
    Node,
    is_code,
    is_file,
    requirement_id,
)
from tools.req.status import order

REACH = 3  # calls between a test and the function it is taken to prove


class Step(NamedTuple):
    depth: int
    label: str
    where: str  # empty for a requirement


def _step(index: Index, depth: int, node: Node, note: str = "") -> Step:
    line = str(node.get("source_location") or "").removeprefix("L")
    return Step(depth, index.title(node) + note, f"{node['source_file']}:{line}")


def _in_order(nodes: Collection[Node]) -> list[Node]:
    return sorted(
        {one["id"]: one for one in nodes}.values(),
        key=lambda one: (order(requirement_id(one) or ""), str(one["label"]), one["source_file"]),
    )


def _tests(index: Index, id: str) -> list[tuple[Node, str]]:
    planned = {one["id"] for one in index.after(id, PLANNED)}
    tests = _in_order(index.after(id, VERIFIED, PLANNED))
    return [(one, " (planned)" if one["id"] in planned else "") for one in tests]


def _family(index: Index, id: str) -> set[str]:
    """The IDs of the requirements at and below this one."""
    seen: set[str] = set()
    waiting = [id]
    while waiting:
        current = waiting.pop()
        if current not in seen:
            seen.add(current)
            waiting += [one["id"] for one in index.after(current, DERIVES)]
    return {requirement_id(index.nodes[one]) or "" for one in seen}


def _tree(index: Index, root: str, only: Collection[str] | None, reached: set[str]) -> list[Step]:
    """A requirement and what is below it, and with `only`, no other requirements.

    A requirement with several parents is opened under the one in its ID, if that is shown.
    """
    steps: list[Step] = []
    shown = _family(index, root)
    opened: set[str] = set()

    def visit(node: Node, depth: int, parent: str | None) -> None:
        name = requirement_id(node) or ""
        primary = name.rpartition(".")[0]
        title = node.get("title", "")
        if node["id"] in opened or (parent not in (None, primary) and primary in shown):
            steps.append(Step(depth, f"{name}  {title} (shown under {primary})", ""))
            return
        opened.add(node["id"])
        steps.append(Step(depth, f"{name}  {title}", ""))
        for test, note in _tests(index, node["id"]):
            if only is None:
                steps.append(_step(index, depth + 1, test, note))
                called = _in_order(index.called(test))
                steps.extend(_step(index, depth + 2, one) for one in called)
            elif test["id"] in reached:
                steps.append(_step(index, depth + 1, test, note))
        for child in _in_order(index.after(node["id"], DERIVES)):
            if only is None or child["id"] in only:
                visit(child, depth + 1, name)

    visit(index.nodes[root], 0, None)
    return steps


def down(graph: dict[str, Any], node: str) -> list[Step]:
    """The requirements below, the tests each names, and the functions those tests call."""
    return _tree(Index(graph), node, None, set())


def up(graph: dict[str, Any], node: str, calls: int = REACH) -> list[Step]:
    """Every requirement with a test that reaches this function, from its need down."""
    index = Index(graph)

    def with_users(found: set[str]) -> set[str]:
        """Adds what asks for these as fixtures, which pytest runs without a call."""
        waiting = list(found)
        while waiting:
            users = {one["id"] for one in index.before(waiting.pop(), FIXTURE)} - found
            found |= users
            waiting += users
        return found

    reached = with_users({node})
    edge = set(reached)
    for _ in range(calls):
        callers = {one["id"] for id in edge for one in index.callers(index.nodes[id])}
        edge = with_users(callers) - reached
        reached |= edge
    waiting = [one["id"] for test in reached for one in index.before(test, VERIFIED, PLANNED)]
    wanted: set[str] = set()
    while waiting:
        current = waiting.pop()
        if current not in wanted:
            wanted.add(current)
            waiting += [one["id"] for one in index.before(current, DERIVES)]
    tops = [index.nodes[one] for one in wanted if not index.before(one, DERIVES)]
    return [step for top in _in_order(tops) for step in _tree(index, top["id"], wanted, reached)]


def find(graph: dict[str, Any], name: str) -> list[Node]:
    """A requirement by its ID, or functions by name, "path::name" or "Class.name"."""
    index = Index(graph)
    if same := [one for one in index.nodes.values() if requirement_id(one) == name]:
        return same
    path, separator, function = name.partition("::")
    path = path.replace("\\", "/").removeprefix("./")
    if separator and any(one.get("source_file") == path for one in index.nodes.values()):
        return index.named(function, path)
    return index.named(name)


def full_name(graph: dict[str, Any], node: Node) -> str:
    return f"{node['source_file']}::{Index(graph).name(node)}"


def close_names(graph: dict[str, Any], name: str) -> list[str]:
    index = Index(graph)
    known = {requirement_id(one) for one in index.nodes.values()} - {None}
    known |= {index.name(one) for one in index.nodes.values() if is_code(one) and not is_file(one)}
    by_lower = {str(one).lower(): str(one) for one in known}
    wanted = name.rpartition("::")[2].removesuffix("()").lower()
    return [by_lower[one] for one in difflib.get_close_matches(wanted, by_lower)]
