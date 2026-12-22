"""Builds a small project, a stand-in for GitHub, and an empty wiki for testing the wiki tool."""

import json
import os
import subprocess
from pathlib import Path

from tests.req_project import Project, need, requirement

SITE = "https://github.com/someone/game"
GUIDE = """\
# Guide

See [the rules](rules.md#fair-play), [the code](../game/bout.py) and [this](#more).

```
[not a link](../game/bout.py)
```

## More
"""


def link(place: Path, target: Path) -> None:
    if os.name == "nt":  # a junction, because a link needs administrator rights
        command = ["cmd", "/c", "mklink", "/J", str(place), str(target)]
        subprocess.run(command, check=True, capture_output=True)
    else:
        place.symlink_to(target)


class WikiProject(Project):
    """Bouts.1 is in force and has a child, Bouts.1.1. Bouts.2 has 2 parents."""

    def __init__(self, folder: Path):
        root = folder / "a project"
        root.mkdir(parents=True)
        super().__init__(root)
        self.github = folder / "github.git"
        self.wiki = folder / "a wiki"
        self.spec("needs", need(title="Fair bouts"), need("Saves", title="Saves are safe"))
        self.spec(
            "bouts",
            requirement("Bouts.1", "Bouts@1", extra="**Rationale:** Bouts are short."),
            requirement("Bouts.1.1", "Bouts.1@1", verified="Analysis: every bout ends @1"),
            requirement("Bouts.2", "Bouts@1; Saves@1", title="A bout | is saved"),
            requirement("Saves.1", "Saves@1"),
        )
        self.write("game/bout.py", "x = 1\n")
        self.write("docs/guide.md", GUIDE)
        self.write("docs/rules.md", "# Rules\n\n## Fair play\n\nText.\n")
        self.write(".github/notes.md", "# A template\n")
        self.start_git()
        subprocess.run(["git", "init", "-q", "--bare", "-b", "main", str(self.github)], check=True)
        self.git("remote", "add", "origin", str(self.github))
        self.publish("Start (#1)")
        settings = {"enabledCssSnippets": ["mine"], "accentColor": "#123456"}
        self.note(".obsidian/appearance.json", json.dumps(settings))

    def publish(self, message: str = "Change") -> str:
        """Commits everything, and merges it on the stand-in for GitHub."""
        self.git("add", "-A")
        self.git("commit", "--allow-empty", "-m", message)
        self.git("push", "-q", "origin", "HEAD:main")
        return self.git("rev-parse", "HEAD")

    def note(self, path: str, text: str | bytes) -> Path:
        file = self.wiki / path
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_bytes(text if isinstance(text, bytes) else text.encode())
        return file
