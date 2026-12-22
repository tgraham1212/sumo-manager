"""Finds the pytest fixtures that tests ask for, which Graphify does not follow."""

import ast
from collections.abc import Iterator
from pathlib import Path, PurePosixPath

Function = ast.FunctionDef | ast.AsyncFunctionDef
Found = tuple[str, str]  # a file, and a function's full name in it


def _functions(body: list[ast.stmt], within: str = "") -> Iterator[tuple[str, Function]]:
    for one in body:
        if isinstance(one, Function):
            yield within + one.name, one
        elif isinstance(one, ast.ClassDef):
            yield from _functions(one.body, f"{within}{one.name}.")


def _fixture_name(name: str, function: Function) -> str | None:
    for mark in function.decorator_list:
        call = mark if isinstance(mark, ast.Call) else None
        if ast.unparse(call.func if call else mark) in ("pytest.fixture", "fixture"):
            renamed = [one.value for one in call.keywords if one.arg == "name"] if call else []
            if renamed and isinstance(renamed[0], ast.Constant):
                return str(renamed[0].value)
            return name.rpartition(".")[2]
    return None


def _wanted(function: Function) -> set[str]:
    """Names of fixtures asked for by an argument or by `usefixtures`."""
    arguments = function.args
    names = {one.arg for one in [*arguments.posonlyargs, *arguments.args, *arguments.kwonlyargs]}
    for mark in function.decorator_list:
        if isinstance(mark, ast.Call) and ast.unparse(mark.func).endswith("mark.usefixtures"):
            names |= {str(one.value) for one in mark.args if isinstance(one, ast.Constant)}
    return names


def fixture_uses(root: Path) -> list[tuple[Found, Found]]:
    """Each test or fixture with each fixture it asks for, taken from the nearest file."""
    files: dict[str, list[tuple[str, Function]]] = {}
    for file in sorted(root.rglob("*.py")):
        path = file.relative_to(root).as_posix()
        if file.name == "conftest.py" or file.name.startswith("test_") or "_test." in file.name:
            try:
                files[path] = list(_functions(ast.parse(file.read_bytes()).body))
            except (SyntaxError, ValueError):
                continue
    fixtures = {
        (path, fixture): name
        for path, functions in files.items()
        for name, function in functions
        if (fixture := _fixture_name(name, function))
    }
    uses = []
    for path, functions in files.items():
        nearest = [path, *(str(folder / "conftest.py") for folder in PurePosixPath(path).parents)]
        for name, function in functions:
            for wanted in sorted(_wanted(function)):
                for place in nearest:
                    found = fixtures.get((place, wanted))
                    if found and (place, found) != (path, name):  # one may extend its namesake
                        uses.append(((path, name), (place, found)))
                        break
    return uses
