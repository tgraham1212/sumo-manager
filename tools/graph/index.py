"""Finds entries in the graph and the links between them."""

from collections import defaultdict
from typing import Any

Node = dict[str, Any]
DERIVES = "derives"  # from a parent to its child
VERIFIED = "verified_by"  # from a requirement to a test named as its evidence
PLANNED = "planned_by"  # the same, for evidence that is only planned
FIXTURE = "uses_fixture"  # from a test, or a fixture, to a pytest fixture it asks for
CALLS = ("calls", "indirect_call")


def requirement_id(node: Node) -> str | None:
    """Only current requirements have this mark, which links.py adds."""
    return node.get("requirement")


def is_code(node: Node) -> bool:
    return bool(node.get("source_file")) and node.get("file_type", "code") == "code"


def is_file(node: Node) -> bool:
    return node.get("label") == str(node.get("source_file")).rsplit("/", 1)[-1]


def is_function(node: Node) -> bool:
    return is_code(node) and str(node["label"]).endswith("()")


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

    def owner(self, node: Node) -> Node | None:
        """The class or function that holds this one."""
        holders = self.before(node["id"], "method", "contains")
        return next((one for one in holders if is_code(one) and not is_file(one)), None)

    def name(self, node: Node) -> str:
        """Its name, after those of the classes and functions that hold it."""
        parts: list[str] = []
        current: Node | None = node
        while current is not None and len(parts) < 20:
            parts.insert(0, str(current["label"]).removesuffix("()").lstrip("."))
            current = self.owner(current)
        return ".".join(parts)

    def title(self, node: Node) -> str:
        return self.name(node) + ("()" if is_function(node) else "")

    def named(self, name: str, path: str | None = None) -> list[Node]:
        """Those with this name, or whose full name ends with it, as "Ring.reset" does.

        In a given file, an exact name comes first, as it does for pytest.
        """
        wanted = name.removesuffix("()").replace("::", ".")
        exact, partly = [], []
        for node in self.nodes.values():
            if is_code(node) and not is_file(node) and path in (None, node["source_file"]):
                full = self.name(node)
                if full == wanted:
                    exact.append(node)
                elif full.endswith(f".{wanted}"):
                    partly.append(node)
        return exact if path is not None and exact else exact + partly

    def file(self, path: str) -> Node | None:
        files = (one for one in self.nodes.values() if one.get("source_file") == path)
        return next((one for one in files if is_file(one)), None)

    def callers(self, node: Node) -> list[Node]:
        """What runs this with a call of its own."""
        found = self.before(node["id"], *CALLS)
        owner = self.owner(node)
        if owner is not None and is_function(owner):
            found.append(owner)  # a function inside another
        if owner is not None and node["label"] == ".__init__()":
            found += self.before(owner["id"], *CALLS)
        # Graphify does not list tests such as `test("counts down", ...)`, so their file
        # stands in for them, and what it imports for what they call.
        found += [one for one in self.before(node["id"], "imports") if self.is_evidence(one)]
        return found

    def is_evidence(self, node: Node) -> bool:
        return bool(self.before(node["id"], VERIFIED, PLANNED))

    def called(self, node: Node) -> list[Node]:
        relations = ("imports",) if is_file(node) else (*CALLS, FIXTURE)
        return [one for one in self.after(node["id"], *relations) if is_code(one)]
