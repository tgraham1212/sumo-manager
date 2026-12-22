"""Works out families of requirements and what a change puts in doubt."""

from collections.abc import Callable, Iterable

from tools.req.model import Requirement
from tools.req.views import View


def order(id: str) -> tuple[str, tuple[int, ...]]:
    """Sorts Bouts.10 after Bouts.9."""
    need, *numbers = id.split(".")
    return need, tuple(int(number) if number.isdecimal() else -1 for number in numbers)


def children(view: View, id: str) -> list[Requirement]:
    """Every requirement with a link to this one, whether or not it is the primary parent."""
    found = [
        one
        for one in view.requirements.values()
        if any(link.parent == id for link in one.links)
    ]
    return sorted(found, key=lambda one: order(one.id))


def parents(view: View, id: str) -> list[Requirement]:
    links = view.requirements[id].links
    return [view.requirements[link.parent] for link in links if link.parent in view.requirements]


def _walk(
    id: str, following: Callable[[str], Iterable[Requirement]]
) -> list[tuple[int, Requirement]]:
    """Each relative once, with its distance, a branch at a time."""
    seen = {id}
    found = []

    def visit(current: str, depth: int) -> None:
        for one in following(current):
            if one.id not in seen:
                seen.add(one.id)
                found.append((depth, one))
                visit(one.id, depth + 1)

    visit(id, 1)
    return found


def ancestors(view: View, id: str) -> list[tuple[int, Requirement]]:
    return _walk(id, lambda one: parents(view, one))


def descendants(view: View, id: str) -> list[tuple[int, Requirement]]:
    return _walk(id, lambda one: children(view, one))


def _is_behind(view: View, reviewed: int | None, parent: str) -> bool:
    found = view.requirements.get(parent)
    return (
        found is not None
        and found.revision is not None
        and reviewed is not None
        and found.revision > reviewed
    )


def suspect_parents(view: View, id: str) -> list[str]:
    """The parents that changed since this requirement's links to them were reviewed."""
    links = view.requirements[id].links
    return [link.parent for link in links if _is_behind(view, link.reviewed, link.parent)]


def is_upstream_suspect(view: View, id: str) -> bool:
    return any(suspect_parents(view, one.id) for _, one in ancestors(view, id))


def is_reopened(view: View, id: str) -> bool:
    """Whether the evidence was confirmed against older text.

    A need has no evidence of its own, so it is re-opened while a child's link to it is suspect.
    """
    one = view.requirements[id]
    if one.is_need:
        return any(id in suspect_parents(view, child.id) for child in children(view, id))
    evidence = one.evidence
    return (
        evidence is not None
        and evidence.confirmed is not None
        and one.revision is not None
        and one.revision > evidence.confirmed
    )
