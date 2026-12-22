"""Finds entries in the graph and the links between them."""

from collections import defaultdict
from typing import Any

Node = dict[str, Any]
HEADING = "Requirement: "
DERIVES = "derives"  # from a parent to its child
REFERENCES = "references"  # from a requirement to its test; Graphify's own relation
CALLS = ("calls", "indirect_call")


def requirement_id(node: Node) -> str | None:
    label = str(node.get("label", ""))
    return label.removeprefix(HEADING).split(" ")[0] if label.startswith(HEADING) else None


def is_test(node: Node) -> bool:
    """A test, or the file of tests that stands in for one Graphify does not list."""
    name = str(node.get("label", "")).lstrip(".")
    return is_code(node) and (name.startswith("test") or (is_file(node) and "test" in name))


def is_code(node: Node) -> bool:
    return bool(node.get("source_file")) and node.get("file_type", "code") == "code"


def is_file(node: Node) -> bool:
    return node.get("label") == str(node.get("source_file")).rsplit("/", 1)[-1]


class Index:
    def __init__(self, graph: dict[str, Any]):
        self.nodes: dict[str, Node] = {one["id"]: one for one in graph["nodes"]}
        self._out: dict[str, list[tuple[str, str]]] = defaultdict(list)
        self._in: dict[str, list[tuple[str, str]]] = defaultdict(list)
        for link in graph["links"]:
            self._out[link["source"]].append((link["relation"], link["target"]))
            self._in[link["target"]].append((link["relation"], link["source"]))

    def after(self, id: str, *relations: str) -> list[Node]:
        return [self.nodes[other] for kind, other in self._out[id] if kind in relations]

    def before(self, id: str, *relations: str) -> list[Node]:
        return [self.nodes[other] for kind, other in self._in[id] if kind in relations]

    def name(self, node: Node) -> str:
        """A function's name, after its class's name if it has one."""
        label = str(node["label"]).removesuffix("()")
        if not label.startswith("."):
            return label
        owners = [str(one["label"]) for one in self.before(node["id"], "method")]
        return f"{owners[0]}{label}" if owners else label[1:]

    def functions(self, name: str, path: str | None = None) -> list[Node]:
        """Those with this name. "Ring.reset" and "Ring::reset" both name a method."""
        wanted = name.removesuffix("()").replace("::", ".")
        found = []
        for node in self.nodes.values():
            if is_code(node) and not is_file(node) and path in (None, node["source_file"]):
                full = self.name(node)
                if wanted == full or ("." not in wanted and wanted == full.rpartition(".")[2]):
                    found.append(node)
        return found
