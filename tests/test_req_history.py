"""State and history follow GitHub's main branch (Project.4.6)."""

from tests.req_project import Project, requirement
from tools.req.history import Event, History
from tools.req.views import disk_source, working_view

NEW_TEXT = "The game SHALL finish a bout within 5 s."


def merge(project: Project, number: int) -> None:
    """Commits everything on a branch, and merges it as GitHub does."""
    project.git("switch", "-c", f"change-{number}")
    project.git("add", "-A")
    project.git("commit", "-m", "Work")
    project.git("switch", "main")
    message = f"Merge pull request #{number} from someone/change-{number}"
    project.git("merge", "--no-ff", f"change-{number}", "-m", message)
    project.git("update-ref", "refs/remotes/origin/main", "main")


def states(project: Project) -> dict[str, str]:
    history = History(project.root)
    found = working_view(disk_source(project.root)).requirements
    return {id: history.state(one) for id, one in found.items()}


def start(project: Project) -> None:
    project.start_git()
    project.git("commit", "--allow-empty", "-m", "Start")
    merge(project, 1)


def test_states(project: Project):
    start(project)
    assert states(project)["Bouts.1"] == "In force"

    project.change(added=(requirement("Bouts.2", "Bouts@1"),))
    assert states(project)["Bouts.2"] == "Proposed"

    merge(project, 2)
    assert states(project)["Bouts.2"] == "Approved, not built"

    project.spec("bouts", requirement("Bouts.1", "Bouts@1"), requirement("Bouts.2", "Bouts@1"))
    (project.root / "openspec/changes/trial/specs/bouts/spec.md").unlink()
    assert states(project)["Bouts.2"] == "Approved, not built"
    merge(project, 3)
    assert states(project)["Bouts.2"] == "In force"


def test_newer_revision_is_proposed_while_the_older_is_in_force(project: Project):
    start(project)
    project.change(
        modified=(requirement("Bouts.1", "Bouts@1", statement=NEW_TEXT, revision="2"),)
    )
    assert states(project)["Bouts.1"] == "Proposed"
    assert states(project)["Bouts.1.1"] == "In force"


def test_reviewed_link_does_not_change_the_state(project: Project):
    start(project)
    project.change(modified=(requirement("Bouts.1", "Bouts@7"),))
    assert states(project)["Bouts.1"] == "In force"


def test_events_name_the_pull_request(project: Project):
    start(project)
    project.spec("bouts", requirement("Bouts.1", "Bouts@1", statement=NEW_TEXT, revision="2"))
    merge(project, 12)
    today = project.git("log", "-1", "--format=%cs")
    events = History(project.root).events
    assert events["Bouts.1"] == [Event(1, today, 1), Event(2, today, 12)]
    assert events["Bouts"] == [Event(1, today, 1)]


def test_squashed_pull_request(project: Project):
    project.start_git()
    project.git("add", "-A")
    project.git("commit", "-m", "Add bouts (#34)")
    project.git("update-ref", "refs/remotes/origin/main", "main")
    assert History(project.root).events["Bouts"][0].pull_request == 34


def test_no_main_branch(project: Project):
    assert set(states(project).values()) == {"state unknown"}
    assert History(project.root).events == {}
    project.start_git()
    assert set(states(project).values()) == {"state unknown"}
