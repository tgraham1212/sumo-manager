from pathlib import Path

import pytest
from tools.graph.refresh import refresh

from tests.graph_project import graph_project
from tests.req_project import Project


@pytest.fixture
def project(tmp_path: Path) -> Project:
    return Project(tmp_path)


@pytest.fixture(scope="session")
def built(tmp_path_factory: pytest.TempPathFactory) -> Project:
    """A project with a finished graph. Tests share it, so they must not change it."""
    project = graph_project(tmp_path_factory.mktemp("graph") / "with a space")
    refresh(project.root)
    return project
