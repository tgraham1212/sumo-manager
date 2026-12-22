"""Follows a requirement down to its tests and code, or a function up to its requirements."""

import difflib
from collections.abc import Collection
from typing import Any, NamedTuple

from tools.graph.index import (
    CALLS,
    DERIVES,
    HEADING,
    REFERENCES,
    Index,
    Node,
    is_code,
    is_file,
    is_test,
    requirement_id,
)
from tools.req.status import order

REACH = 3  # calls between a test and the function it is taken to prove


class Step(NamedTuple):
    depth: int
    label: str
    where: str  # empty for a requirement


def _step(depth: int, node: Node) -> Step:
    line = str(node.get("source_location") or "").removeprefix("L")
    return Step(depth, str(node["label"]), f"{node['source_file']}:{line}")


def _in_order(nodes: Collection[Node]) -> list[Node]:
    return sorted(
        {one["id"]: one for one in nodes}.values(),
        key=lambda one: (order(requirement_id(one) or ""), str(one["label"]), one["source_file"]),
    )


def _tests(index: Index, id: str) -> list[Node]:
    return _in_order([one for one in index.after(id, REFERENCES) if is_test(one)])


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
        text = str(node["label"]).removeprefix(HEADING)
        title = text.removeprefix(name).strip()
        if node["id"] in opened or (parent not in (None, primary) and primary in shown):
            steps.append(Step(depth, f"{name}  {title} (shown under {primary})", ""))
            return
        opened.add(node["id"])
        steps.append(Step(depth, f"{name}  {title}", ""))
        for test in _tests(index, node["id"]):
            if only is None:
                steps.append(_step(depth + 1, test))
                called = [one for one in index.after(test["id"], *CALLS) if is_code(one)]
                steps.extend(_step(depth + 2, one) for one in _in_order(called))
            elif test["id"] in reached:
                steps.append(_step(depth + 1, test))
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
    reached = {node}
    edge = {node}
    for _ in range(calls):
        edge = {one["id"] for id in edge for one in index.before(id, *CALLS)} - reached
        reached |= edge
    waiting = [
        one["id"]
        for test in reached
        if is_test(index.nodes[test])
        for one in index.before(test, REFERENCES)
        if requirement_id(one)
    ]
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
    same = [one for one in index.nodes.values() if requirement_id(one) == name]
    if same:  # a change may hold newer text, and only the newer one is linked
        ids = {one["id"] for one in same}
        linked = [id for id in ids if index.after(id, DERIVES) or index.before(id, DERIVES)]
        return [index.nodes[(linked or sorted(ids))[0]]]
    path, separator, function = name.partition("::")
    if separator and any(one.get("source_file") == path for one in index.nodes.values()):
        return index.functions(function, path)
    return index.functions(name)


def full_name(graph: dict[str, Any], node: Node) -> str:
    return f"{node['source_file']}::{Index(graph).name(node)}"


def close_names(graph: dict[str, Any], name: str) -> list[str]:
    index = Index(graph)
    known = {requirement_id(one) for one in index.nodes.values()} - {None}
    known |= {index.name(one) for one in index.nodes.values() if is_code(one) and not is_file(one)}
    by_lower = {str(one).lower(): str(one) for one in known}
    wanted = name.rpartition("::")[2].removesuffix("()").lower()
    return [by_lower[one] for one in difflib.get_close_matches(wanted, by_lower)]
