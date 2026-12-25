"""Finds the tests in a TypeScript or JavaScript file that would really run.

When it cannot tell, it says no: a test that is wrongly refused is noticed, and proof that does
not exist is not.
"""

from collections.abc import Iterator

import tree_sitter_typescript
from tree_sitter import Language, Node, Parser

TYPESCRIPT = Language(tree_sitter_typescript.language_typescript())
TSX = Language(tree_sitter_typescript.language_tsx())
LANGUAGES = {
    ".ts": TYPESCRIPT,
    ".mts": TYPESCRIPT,
    ".cts": TYPESCRIPT,
    ".tsx": TSX,
    ".js": TSX,
    ".mjs": TSX,
    ".cjs": TSX,
    ".jsx": TSX,
}
TESTS = {"test", "it"}
GROUPS = {"describe", "suite"}
FUNCTIONS = {"arrow_function", "function_expression"}
STOPS = {"skip", "todo"}  # options that keep a test from running


def _text(node: Node | None) -> str:
    return node.text.decode("utf-8") if node and node.text else ""


def _string(node: Node) -> str | None:
    """A plain string's value. None if part of it is worked out while running."""
    if node.type not in ("string", "template_string"):
        return None
    value = ""
    for part in node.named_children:
        if part.type == "string_fragment":
            value += _text(part)
        elif part.type == "escape_sequence" and _text(part)[1:] in ("'", '"', "`", "\\"):
            value += _text(part)[1:]
        else:
            return None
    return value


def _may_stop(options: Node) -> bool:
    for entry in options.named_children:
        if entry.type == "comment":
            continue
        if entry.type != "pair":  # `...others` and `skip` alone hide their value
            return True
        key, value = entry.child_by_field_name("key"), entry.child_by_field_name("value")
        name = _string(key) if key and key.type == "string" else _text(key)
        if name is None or name.startswith("[") or (name in STOPS and _text(value) != "false"):
            return True
    return False


def _calls(block: Node) -> Iterator[tuple[str, str, Node]]:
    """Each call written directly in this block, as its function, its name and its body."""
    for statement in block.named_children:
        if statement.type != "expression_statement" or not statement.named_children:
            continue
        call = statement.named_children[0]
        if call.type == "await_expression" and call.named_children:
            call = call.named_children[0]
        function, given = (call.child_by_field_name(one) for one in ("function", "arguments"))
        if call.type != "call_expression" or not function or not given:
            continue
        if function.type != "identifier" or given.type != "arguments":
            continue
        first, *others = [one for one in given.named_children if one.type != "comment"] or [None]
        name = _string(first) if first else None
        bodies = [one for one in others if one.type in FUNCTIONS]
        options = [one for one in others if one.type == "object"]
        known = len(bodies) + len(options) + sum(one.type == "number" for one in others)
        if name is None or len(bodies) != 1 or known != len(others):
            continue
        if not any(_may_stop(one) for one in options):
            yield _text(function), name, bodies[0]


def has_test(source: str, suffix: str, names: list[str]) -> bool:
    """Whether the file has this test, given as the groups around it and then its own name."""
    root = Parser(LANGUAGES[suffix]).parse(source.encode("utf-8")).root_node
    if root.has_error:
        return False
    *groups, test = names
    blocks = [root]
    for group in groups:
        bodies = (
            body.child_by_field_name("body")
            for block in blocks
            for function, name, body in _calls(block)
            if function in GROUPS and name == group
        )
        blocks = [one for one in bodies if one]
    calls = (call for block in blocks for call in _calls(block))
    return any(function in TESTS and name == test for function, name, _ in calls)
