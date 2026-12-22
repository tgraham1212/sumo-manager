"""Knows where the owner's wiki is. The place is a local git setting, so it is never published."""

import json
import os
import subprocess
from pathlib import Path

from tools.background import git_path
from tools.files import replace_file
from tools.gitread import as_text, git

SETTING = "sumo-manager.wiki"
STYLE = "requirement-card"


class PlaceError(ValueError):
    """The folder cannot be used as the wiki."""


def _is_within(folder: Path, other: Path) -> bool:
    """Asks the operating system, because one folder can be written in several ways."""
    if not other.exists():
        return False
    return any(os.path.samefile(one, other) for one in (folder, *folder.parents) if one.exists())


def _check(root: Path, folder: Path) -> Path:
    """Gives the wiki's full path, with links followed.

    A git command in a repository could publish or delete notes that are inside it.
    """
    if not folder.is_dir():
        raise PlaceError(f"there is no folder {folder}")
    place = folder.resolve()
    listing = as_text(git(root, "worktree", "list", "--porcelain", "-z")).split("\0")
    ours = [Path(one[9:]).resolve() for one in listing if one.startswith("worktree ")]
    ours.append(git_path(root, "--git-common-dir").resolve())
    if any(_is_within(place, one) for one in ours):
        raise PlaceError(f"{folder} is inside this repository")
    if any(_is_within(one, place) for one in ours):
        raise PlaceError(f"{folder} holds this repository")
    is_bare = any((one / "HEAD").is_file() and (one / "objects").is_dir() for one in place.parents)
    if is_bare or any((one / ".git").exists() for one in place.parents):
        raise PlaceError(f"{folder} is inside another repository")
    if not (place / ".obsidian").is_dir():
        raise PlaceError(f"{folder} is not an Obsidian wiki, because it has no .obsidian folder")
    return place


def chosen_folder(root: Path) -> Path | None:
    """What setup saved, which may no longer be usable."""
    try:
        found = as_text(git(root, "config", "--get", SETTING)).strip()
    except subprocess.CalledProcessError:
        return None
    return Path(found) if found else None


def wiki_of(root: Path) -> Path | None:
    """The wiki, or None where there is none, as on GitHub."""
    folder = chosen_folder(root)
    return _check(root, folder) if folder else None


def setup(root: Path, folder: Path) -> None:
    """Connects the repository to the wiki, and adds the card's style to it."""
    place = _check(root, folder)
    settings_file = place / ".obsidian/appearance.json"
    settings = {}
    if settings_file.exists():
        settings = json.loads(settings_file.read_text(encoding="utf-8"))
    styles = settings.setdefault("enabledCssSnippets", [])
    snippets = place / ".obsidian/snippets"
    snippets.mkdir(exist_ok=True)
    replace_file(snippets / f"{STYLE}.css", (Path(__file__).parent / f"{STYLE}.css").read_bytes())
    if STYLE not in styles:
        styles.append(STYLE)
        replace_file(settings_file, (json.dumps(settings, indent=2) + "\n").encode())
    git(root, "config", "--local", SETTING, str(place))
