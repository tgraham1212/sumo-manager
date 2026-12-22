"""The wiki is outside the repository, and setup leaves other settings alone (Project.6.10)."""

import json
import os
import subprocess
from pathlib import Path

import pytest

from tests.wiki_project import WikiProject, link
from tools.wiki.place import PlaceError, setup, wiki_of


@pytest.fixture
def project(tmp_path: Path) -> WikiProject:
    return WikiProject(tmp_path)


def vault(folder: Path) -> Path:
    (folder / ".obsidian").mkdir(parents=True)
    return folder


def test_folder_in_the_repository_is_refused(project: WikiProject, tmp_path: Path):
    tree = tmp_path / "a tree"
    project.git("worktree", "add", "-b", "helper", str(tree))
    inside = vault(project.root / "notes")
    link(tmp_path / "a link", inside)
    other = tmp_path / "another repository"
    vault(other / "notes")
    subprocess.run(["git", "init", "-q", str(other)], check=True)
    bare = tmp_path / "bare.git"
    subprocess.run(["git", "init", "-q", "--bare", str(bare)], check=True)
    vault(tmp_path)  # it holds the repository
    (project.root / ".obsidian").mkdir()
    for folder, reason in {
        project.root: "inside this repository",
        inside: "inside this repository",
        vault(tree / "notes"): "inside this repository",
        vault(project.root / ".git/notes"): "inside this repository",
        tmp_path / "a link": "inside this repository",
        other / "notes": "inside another repository",
        vault(bare / "notes"): "inside another repository",
        tmp_path: "holds this repository",
    }.items():
        with pytest.raises(PlaceError, match=reason):
            setup(project.root, folder)
        assert not (folder / ".obsidian/snippets").exists()
    assert wiki_of(project.root) is None


@pytest.mark.skipif(os.name != "nt", reason="only Windows has these paths")
def test_other_spellings_of_the_repository_are_refused(project: WikiProject):
    vault(project.root / "notes")
    (project.root / ".obsidian").mkdir()
    for folder in (project.root, project.root / "notes"):
        for spelling in (f"\\\\?\\{folder}", str(folder).upper()):
            with pytest.raises(PlaceError, match="inside this repository|holds this"):
                setup(project.root, Path(spelling))


def test_moved_wiki_is_checked_again(project: WikiProject):
    """The setting can be changed without setup."""
    inside = vault(project.root / "notes")
    project.git("config", "sumo-manager.wiki", str(inside))
    with pytest.raises(PlaceError, match="repository"):
        wiki_of(project.root)
    project.git("config", "sumo-manager.wiki", str(project.wiki / "gone"))
    with pytest.raises(PlaceError, match="gone"):
        wiki_of(project.root)


def test_folder_that_is_not_a_wiki_is_refused(project: WikiProject, tmp_path: Path):
    (tmp_path / "photos").mkdir()
    for name in ("photos", "missing"):
        with pytest.raises(PlaceError, match=name):
            setup(project.root, tmp_path / name)


def test_other_settings_are_kept(project: WikiProject):
    setup(project.root, project.wiki)
    setup(project.root, project.wiki)
    settings = json.loads((project.wiki / ".obsidian/appearance.json").read_text("utf-8"))
    assert settings == {
        "enabledCssSnippets": ["mine", "requirement-card"],
        "accentColor": "#123456",
    }
    assert (project.wiki / ".obsidian/snippets/requirement-card.css").exists()


def test_every_worktree_finds_the_wiki(project: WikiProject, tmp_path: Path):
    project.git("worktree", "add", "-b", "helper", str(tmp_path / "a tree"))
    setup(project.root, project.wiki)
    assert wiki_of(tmp_path / "a tree") == wiki_of(project.root) == project.wiki.resolve()
