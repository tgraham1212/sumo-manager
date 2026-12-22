"""Main specs and active changes are combined into views."""

from tests.req_project import Project, requirement
from tools.req.views import change_views, disk_source, git_source, main_view, working_view


def test_main_view_ignores_changes(project: Project):
    project.change(added=(requirement("Bouts.2", "Bouts@1"),))
    assert sorted(main_view(disk_source(project.root)).requirements) == [
        "Bouts",
        "Bouts.1",
        "Bouts.1.1",
    ]


def test_change_view_applies_every_kind_of_edit(project: Project):
    project.spec(
        "bouts",
        requirement("Bouts.1", "Bouts@1", title="Old name"),
        requirement("Bouts.2", "Bouts@1", title="Going"),
        requirement("Bouts.3", "Bouts@1", title="Staying"),
    )
    project.change(
        added=(requirement("Bouts.4", "Bouts@1"),),
        modified=(requirement("Bouts.1", "Bouts@1", title="New name", revision="2"),),
        removed=("Bouts.2 Going",),
        renamed=(("Bouts.1 Old name", "Bouts.1 New name"),),
    )
    (view,) = change_views(disk_source(project.root))
    assert view.change == "trial"
    assert sorted(view.requirements) == ["Bouts", "Bouts.1", "Bouts.3", "Bouts.4"]
    changed = view.requirements["Bouts.1"]
    assert (changed.title, changed.revision, changed.change) == ("New name", 2, "trial")
    assert view.requirements["Bouts.3"].change is None


def test_rename_can_give_a_new_id(project: Project):
    project.change(renamed=(("Bouts.1.1 A title", "Bouts.2 A title"),))
    (view,) = change_views(disk_source(project.root))
    assert sorted(view.requirements) == ["Bouts", "Bouts.1", "Bouts.2"]
    assert view.requirements["Bouts.2"].id == "Bouts.2"


def test_parent_removed_while_its_child_moves(project: Project):
    project.change(
        removed=("Bouts.1 A title",),
        renamed=(("Bouts.1.1 A title", "Bouts.2 A title"),),
        modified=(requirement("Bouts.2", "Bouts@1"),),
    )
    (view,) = change_views(disk_source(project.root))
    assert sorted(view.requirements) == ["Bouts", "Bouts.2"]
    assert view.requirements["Bouts.2"].links[0].parent == "Bouts"


def test_archived_changes_are_ignored(project: Project):
    project.change("archive/2026-01-01-old", added=(requirement("Bouts.9", "Bouts@1"),))
    assert change_views(disk_source(project.root)) == []


def test_each_change_has_its_own_view(project: Project):
    project.change("one", added=(requirement("Bouts.2", "Bouts@1"),))
    project.change("two", added=(requirement("Bouts.3", "Bouts@1"),))
    one, two = change_views(disk_source(project.root))
    assert "Bouts.3" not in one.requirements
    assert "Bouts.2" not in two.requirements
    assert {"Bouts.2", "Bouts.3"} <= set(working_view(disk_source(project.root)).requirements)


def test_two_changes_adding_one_id(project: Project):
    project.change("one", added=(requirement("Bouts.2", "Bouts@1"),))
    project.change("two", added=(requirement("Bouts.2", "Bouts@1"),))
    duplicates = working_view(disk_source(project.root)).duplicates
    assert [(one.id, one.change) for one in duplicates] == [("Bouts.2", "two")]


def test_one_id_twice_in_the_main_specs(project: Project):
    project.spec("other", requirement("Bouts.1", "Bouts@1", title="Again"))
    duplicates = main_view(disk_source(project.root)).duplicates
    assert [one.id for one in duplicates] == ["Bouts.1"]


def test_git_source_reads_a_revision(project: Project):
    project.start_git()
    project.git("add", ".")
    project.git("commit", "-m", "One")
    project.spec("bouts", requirement("Bouts.7", "Bouts@1"))
    then = main_view(git_source(project.root, "HEAD")).requirements
    now = main_view(disk_source(project.root)).requirements
    assert sorted(then) == ["Bouts", "Bouts.1", "Bouts.1.1"]
    assert sorted(now) == ["Bouts", "Bouts.7"]
