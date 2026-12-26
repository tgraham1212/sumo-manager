"""Finds files that hold real wrestlers in what git would commit or publish (Project.1.6).

Real names and records stay on the owner's PC. Everything the game writes about real people carries
the same short mark, and this check looks for it:

    python -m tools.checks.real_people              everything, including past commits
    python -m tools.checks.real_people --staged     only the commit being made

It gives the file's name and nothing from inside it. A list of real names would be no better: the
list itself would then be in the repository. Compressed files are not opened.
"""

import sys
from pathlib import Path

from tools.checks import ROOT
from tools.gitread import file_contents, past_files, staged_files

# The game writes the same text, from game/src/start/mark.ts. Neither file holds it in one piece,
# or this check would refuse them.
MARK = "sumo-manager" + "/real-wrestlers"
FORMS = tuple(MARK.encode(code) for code in ("utf-8", "utf-16-le", "utf-16-be"))


def _marked(root: Path, files: list[tuple[str, bytes]]) -> list[str]:
    """The names of the files with the mark, each once."""
    contents = file_contents(root, (blob for _, blob in files))
    found = {
        path
        for (path, _), content in zip(files, contents, strict=True)
        if content is not None and any(form in content for form in FORMS)
    }
    return sorted(found)


def marked_now(root: Path) -> list[str]:
    return _marked(root, staged_files(root))


def marked_before(root: Path, revision: str = "HEAD") -> list[str]:
    return _marked(root, past_files(root, revision))


def main(arguments: list[str], root: Path = ROOT) -> int:
    match arguments:
        case []:
            found = marked_now(root)
            found += [f"earlier version of {name}" for name in marked_before(root)]
        case ["--staged"]:
            found = marked_now(root)
        case _:
            print("Usage: real_people [--staged]")
            return 2
    for name in found:
        shown = name.encode("ascii", "backslashreplace").decode()
        print(f"{shown}: holds real wrestlers, so it must stay out of this repository")
    print(f"Real wrestlers check: {len(found)} found")
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
