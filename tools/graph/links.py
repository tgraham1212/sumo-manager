"""Adds what Graphify does not know: which requirements are current, and what they name."""

from pathlib import Path
from typing import Any

from tools.graph.fixtures import fixture_uses
from tools.graph.index import DERIVES, FIXTURE, PLANNED, VERIFIED, Index, Node
from tools.req.views import View

OURS = "requirements"  # marks the links added here


class LinkError(ValueError):
    """Something a requirement names is not in the graph."""


def _is_heading(node: Node) -> bool:
    return str(node.get("label", "")).startswith("Requirement: ")


def _mark(index: Index, view: View) -> tuple[dict[str, str], list[str]]:
    """Marks each current requirement's entry. Gives those entries, and what was not found.

    They are matched by line, because a change can give one a new ID without repeating it.
    """
    places = {
        (one["source_file"], str(one.get("source_location"))): one
        for one in index.nodes.values()
        if _is_heading(one)
    }
    for node in index.nodes.values():
        node.pop("requirement", None)
        node.pop("title", None)
    found, missing = {}, []
    for one in view.requirements.values():
        node = places.get((one.path, f"L{one.line}"))
        if node is None:
            missing.append(f"{one.id} in {one.path}")
        else:
            node["requirement"], node["title"] = one.id, one.title
            found[one.id] = node["id"]
    return found, missing


def _test(index: Index, reference: str) -> str | None:
    path, _, name = reference.partition("::")
    if found := index.named(name, path):
        return str(found[0]["id"])
    file = None if path.endswith(".py") else index.file(path)
    return str(file["id"]) if file else None


def add_links(graph: dict[str, Any], view: View, root: Path | None = None) -> int:
    """Gives the number of links added, or raises LinkError. Adding again changes nothing."""
    graph["links"] = [one for one in graph["links"] if one.get("_origin") != OURS]
    index = Index(graph)
    entries, missing = _mark(index, view)
    wanted: dict[tuple[str, str], tuple[str, str, int]] = {}  # relation, file and line
    for one in view.requirements.values():
        place = (one.path, one.line)
        for link in one.links:
            if link.parent in entries and one.id in entries:
                wanted[entries[link.parent], entries[one.id]] = (DERIVES, *place)
        for test in one.evidence.tests if one.evidence else ():
            is_planned = one.evidence is not None and one.evidence.planned
            found = _test(index, test)
            if found and one.id in entries:
                wanted[entries[one.id], found] = (PLANNED if is_planned else VERIFIED, *place)
            elif not found and not is_planned:
                missing.append(f"{test}, named by {one.id}")
    if missing:
        raise LinkError(f"not found in the graph: {'; '.join(sorted(set(missing)))}")
    for (path, name), (other, fixture) in fixture_uses(root) if root else ():
        users, fixtures = index.named(name, path), index.named(fixture, other)
        if users and fixtures:
            wanted.setdefault((users[0]["id"], fixtures[0]["id"]), (FIXTURE, path, 1))

    # The graph holds one link for each pair, so ours replace those between the same two.
    # A heading that is not a current requirement keeps its place, but proves nothing.
    current = set(entries.values())
    old = {id for id, one in index.nodes.items() if _is_heading(one)} - current
    graph["links"] = [
        one
        for one in graph["links"]
        if (one["source"], one["target"]) not in wanted
        and (one["target"], one["source"]) not in wanted
        and not (one["source"] in old and one["relation"] == "references")
    ]
    graph["links"] += [
        {
            "source": source,
            "target": target,
            "relation": relation,
            "confidence": "EXTRACTED",
            "confidence_score": 1.0,
            "weight": 1.0,
            "source_file": path,
            "source_location": f"L{line}",
            "_origin": OURS,
        }
        for (source, target), (relation, path, line) in wanted.items()
    ]
    return len(wanted)
