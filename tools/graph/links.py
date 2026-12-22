"""Adds the links that Graphify does not make: between requirements, and to some tests."""

from typing import Any

from tools.graph.index import DERIVES, REFERENCES, Index, is_file, requirement_id
from tools.req.model import Requirement
from tools.req.views import View

OURS = "requirements"  # marks the links added here


class LinkError(ValueError):
    """Something a requirement names is not in the graph."""


def _test(index: Index, reference: str) -> str | None:
    path, _, name = reference.partition("::")
    if found := index.functions(name, path):
        return str(found[0]["id"])
    if path.endswith(".py"):
        return None
    files = [one for one in index.nodes.values() if one.get("source_file") == path and is_file(one)]
    return str(files[0]["id"]) if files else None


def add_links(graph: dict[str, Any], view: View) -> int:
    """Replaces the links added before. Gives the number added, or raises LinkError."""
    graph["links"] = [
        one
        for one in graph["links"]
        if one.get("_origin") != OURS and one["relation"] != DERIVES
    ]
    index = Index(graph)
    places = {(one.get("source_file"), requirement_id(one)): id for id, one in index.nodes.items()}
    missing: list[str] = []
    wanted: list[tuple[str, str, str, Requirement]] = []

    def place(one: Requirement) -> str:
        found = places.get((one.path, one.id))
        if found is None:
            missing.append(f"{one.id} in {one.path}")
        return found or ""

    for one in view.requirements.values():
        child = place(one)
        for link in one.links:
            if parent := view.requirements.get(link.parent):
                wanted.append((place(parent), child, DERIVES, one))
        for test in one.evidence.tests if one.evidence else ():
            found = _test(index, test)
            if found:
                wanted.append((child, found, REFERENCES, one))
            elif one.evidence and not one.evidence.planned:
                missing.append(f"{test}, named by {one.id}")
    if missing:
        raise LinkError(f"not found in the graph: {'; '.join(sorted(set(missing)))}")

    present = {(one["source"], one["target"]) for one in graph["links"]}
    count = 0
    for source, target, relation, one in wanted:
        if (source, target) not in present:
            present.add((source, target))
            count += 1
            graph["links"].append(
                {
                    "source": source,
                    "target": target,
                    "relation": relation,
                    "confidence": "EXTRACTED",
                    "confidence_score": 1.0,
                    "weight": 1.0,
                    "source_file": one.path,
                    "source_location": f"L{one.line}",
                    "_origin": OURS,
                }
            )
    return count
