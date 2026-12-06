---
name: CLI Alembic skeleton
overview: Turn the uv starter into a Typer CLI with SQLAlchemy Base, Alembic, local SQLite, and pre-commit (ruff + ty). No expense tables, no Compose, no tests.
todos:
  - id: task-1
    content: Replace gitignore, drop stray root venv files, add tool config and dependencies in pyproject.toml
    status: completed
  - id: task-2
    content: Add SQLAlchemy Base, engine, and session helpers for a local SQLite file
    status: completed
  - id: task-3
    content: Add Alembic config that targets Base.metadata with an empty versions directory
    status: completed
  - id: task-4
    content: Replace the hello main with a Typer CLI entry point
    status: in_progress
  - id: task-5
    content: Add pre-commit with ruff and ty. Document run steps in README
    status: pending
isProject: false
---

# CLI and Alembic skeleton implementation plan

**Goal:** Give the house build monitor a runnable Typer CLI, an empty SQLAlchemy metadata graph, Alembic, a gitignored local SQLite file, and pre-commit hooks for ruff and ty.

**Architecture:** The host process is a Typer CLI installed as `house-build-monitor`. SQLAlchemy owns `Base`. Alembic imports `Base.metadata` and writes schema to `data/house.db`. FastAPI stays in dependencies with no app object and no routes. Expense tables stay out of this plan.

**Architecture Diagram:**

```mermaid
graph TD
  user[User] --> cli[Typer CLI house-build-monitor]
  user --> alembicCmd[alembic CLI]
  cli --> dbpkg[house_build_monitor.db]
  alembicCmd --> env[alembic/env.py]
  env --> dbpkg
  dbpkg --> sqlite[data/house.db SQLite file]
  precommit[pre-commit] --> ruff[ruff lint and format]
  precommit --> ty[ty type check]
```

**Tech Stack:** Python 3.15, uv, Typer, SQLAlchemy 2, Alembic, FastAPI (dependency only), ruff, ty, pre-commit, SQLite file.

**Relevant Forgetful memories:** Skipped. Forgetful MCP is not available in this session (`user-forgetful` namespace missing). Retriever subagent type is also missing.

Execute this plan with `/executing-plans`. Review it first with `/review-plan .cursor/plans/cli-alembic-skeleton.plan.md`.

## Agreed decisions

- Local SQLite file. Gitignore the file. Do not add Docker Compose.
- Empty SQLAlchemy `Base` only. No `Expense` table and no first data revision.
- Keep the FastAPI dependency. Add no HTTP routes.
- Do not add tests in this plan.
- Keep Python `>=3.15` and the existing package name `house-build-monitor`.

## Data model first

No tables in this plan.

- `house_build_monitor.db.base.Base`: `sqlalchemy.orm.DeclarativeBase` subclass. Future mapped classes inherit from this class.
- `Base.metadata`: the only Alembic `target_metadata`.
- SQLite file path: `data/house.db` relative to the process working directory.
- Connection URL: `sqlite:///data/house.db`. Override with env var `HOUSE_BUILD_MONITOR_DATABASE_URL`.

Do not add amount, currency, vendor, or category columns yet.

## External impact

None. This is a new local CLI. No HTTP API, no events, no queued jobs.

## Rejected alternatives

- Docker Compose SQLite or Postgres: the user chose a host SQLite file and no Compose.
- First `Expense` table in Alembic: the user chose empty Base only.
- Drop FastAPI from `pyproject.toml`: the user chose to keep the dependency.

## Risk / rollback

- `.gitignore` is currently `*`. That hides the whole tree from git. The new ignore file must list `.venv/`, `data/`, `*.db`, and `__pycache__/`. It must not ignore `src/`, `pyproject.toml`, or Alembic files.
- Root `Lib/`, `Scripts/`, and `pyvenv.cfg` look like a venv created in the project root. Delete them. Do not delete `.venv/`.
- Rollback: revert the branch. Delete `data/house.db` if a local file was created.

## Non-goals

- Expense CLI commands
- FastAPI app factory or routes
- Docker
- pytest
- Alembic wrapped as Typer subcommands (use the `alembic` binary)

---

### Task 1: Project files and tool config

**Files:**
- Modify: `.gitignore`
- Modify: `pyproject.toml`
- Delete: root `Lib/`, `Scripts/`, `pyvenv.cfg`, `CACHEDIR.TAG` if they sit next to `src/` (not under `.venv/`)
- Keep: `.python-version` (`3.15`), `src/house_build_monitor/` layout, `uv.lock` (refresh with uv)

- [ ] **Step 1: Replace `.gitignore`**

Replace the single `*` with:

```
.venv/
__pycache__/
*.py[cod]
*.egg-info/
dist/
build/
data/
*.db
*.db-journal
.ruff_cache/
.ty_cache/
```

- [ ] **Step 2: Update `pyproject.toml`**

Keep runtime deps: `fastapi`, `pydantic`, `sqlalchemy`, `typer`.

Move Alembic from `dependency-groups.dev` into `[project].dependencies` so `uv run alembic` works after `uv sync`.

Set the script to the new CLI module (created in Task 4; keep `house_build_monitor:main` until Task 4 if you apply tasks in order — Task 4 changes this line):

```toml
[project.scripts]
house-build-monitor = "house_build_monitor.cli:run"
```

Add tool config and dev deps:

```toml
[dependency-groups]
dev = [
    "pre-commit>=4.0.0",
    "ruff>=0.14.0",
    "ty>=0.0.5",
]

[tool.ruff]
target-version = "py315"
src = ["src"]
line-length = 100

[tool.ruff.lint]
select = ["E", "F", "I", "UP", "B"]

[tool.ty.src]
include = ["src"]
```

If the installed `ty` version rejects `[tool.ty.src]`, use the config key from that version's docs. Do not invent extra ty sections.

Keep `[build-system]` as `uv_build`.

- [ ] **Step 3: Sync the environment**

Run: `uv lock` then `uv sync --group dev`

Expected: lock file lists ruff, ty, pre-commit, alembic. `uv run ruff --version` prints a version.

**Verification:** `uv run ruff --version` succeeds. `.gitignore` no longer contains a lone `*`.

---

### Task 2: SQLAlchemy Base and engine

**Files:**
- Create: `src/house_build_monitor/db/__init__.py`
- Create: `src/house_build_monitor/db/base.py`
- Create: `src/house_build_monitor/db/session.py`
- Modify: `src/house_build_monitor/__init__.py` (remove `main` once Task 4 lands; in this task leave `__init__.py` exporting nothing or only `Base`)

- [ ] **Step 1: Add Base**

`src/house_build_monitor/db/base.py`:

```python
from sqlalchemy.orm import DeclarativeBase


class Base(DeclarativeBase):
    """Declarative base for all mapped tables."""
```

- [ ] **Step 2: Add engine and session factory**

`src/house_build_monitor/db/session.py`:

```python
import os
from collections.abc import Generator
from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

DEFAULT_SQLITE_URL = "sqlite:///data/house.db"
ENV_DATABASE_URL = "HOUSE_BUILD_MONITOR_DATABASE_URL"


def database_url() -> str:
    return os.environ.get(ENV_DATABASE_URL, DEFAULT_SQLITE_URL)


def _ensure_sqlite_parent(url: str) -> None:
    prefix = "sqlite:///"
    if not url.startswith(prefix):
        return
    db_path = Path(url.removeprefix(prefix))
    if db_path.parent.parts:
        db_path.parent.mkdir(parents=True, exist_ok=True)


def create_db_engine(url: str | None = None) -> Engine:
    resolved = url or database_url()
    _ensure_sqlite_parent(resolved)
    connect_args: dict[str, bool] = {}
    if resolved.startswith("sqlite:"):
        connect_args["check_same_thread"] = False
    return create_engine(resolved, connect_args=connect_args)


engine = create_db_engine()
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, class_=Session)


def get_session() -> Generator[Session, None, None]:
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()
```

`src/house_build_monitor/db/__init__.py`:

```python
from house_build_monitor.db.base import Base
from house_build_monitor.db.session import SessionLocal, engine, get_session

__all__ = ["Base", "SessionLocal", "engine", "get_session"]
```

Do not import FastAPI here.

**Verification:** `uv run python -c "from house_build_monitor.db import Base; print(list(Base.metadata.tables))"`

Expected: `[]`

---

### Task 3: Alembic against empty metadata

**Files:**
- Create: `alembic.ini`
- Create: `alembic/env.py`
- Create: `alembic/script.py.mako`
- Create: `alembic/versions/.gitkeep`
- Do not create a revision under `alembic/versions/` (no tables)

- [ ] **Step 1: Add `alembic.ini`**

Minimal file. Set:

```
[alembic]
script_location = alembic
prepend_sys_path = .
sqlalchemy.url = sqlite:///data/house.db
```

Keep the default logging section from `alembic init` output if you generate the tree with `uv run alembic init alembic`. Prefer `uv run alembic init alembic` then edit `env.py`. If `alembic/` already exists, do not run init again.

- [ ] **Step 2: Point `env.py` at `Base.metadata`**

Use the sync template. Import `Base` and `database_url`. Do not use `alembic.ini` as the only URL source.

```python
from logging.config import fileConfig

from alembic import context
from sqlalchemy import engine_from_config, pool

from house_build_monitor.db.base import Base
from house_build_monitor.db.session import database_url

config = context.config
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

config.set_main_option("sqlalchemy.url", database_url())
target_metadata = Base.metadata


def run_migrations_offline() -> None:
    url = config.get_main_option("sqlalchemy.url")
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        render_as_batch=True,
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )
    with connectable.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            render_as_batch=True,
        )
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
```

`render_as_batch=True` prepares SQLite ALTER TABLE for later revisions.

- [ ] **Step 3: Run upgrade with no revisions**

Run: `uv run alembic upgrade head`

Expected: Alembic creates `data/house.db` and the `alembic_version` table. Current revision is empty (`None`). Autogenerate must also be empty:

Run: `uv run alembic revision --autogenerate -m "should_be_empty"`

Expected: message that no changes were detected, **or** a revision with empty `upgrade()` / `downgrade()`. If Alembic writes an empty revision file, delete that file. Do not keep a no-op revision.

**Verification:** `uv run alembic current` exits 0. `data/house.db` exists on disk and is gitignored.

---

### Task 4: Typer CLI entry point

**Files:**
- Create: `src/house_build_monitor/cli.py`
- Modify: `src/house_build_monitor/__init__.py`
- Modify: `pyproject.toml` `[project.scripts]` (if Task 1 left the old target)

- [ ] **Step 1: Add the Typer app**

`src/house_build_monitor/cli.py`:

```python
import typer

app = typer.Typer(
    no_args_is_help=True,
    help="Track house build progress and expenses.",
)


@app.command()
def version() -> None:
    """Print the package version."""
    from importlib.metadata import version as pkg_version

    typer.echo(pkg_version("house-build-monitor"))


def run() -> None:
    app()
```

No expense subcommands. No database commands.

- [ ] **Step 2: Clear `__init__.py`**

Replace `main()` with a package docstring only:

```python
"""House build monitor CLI package."""
```

Point `[project.scripts]` at `house_build_monitor.cli:run`.

**Verification:** `uv run house-build-monitor --help`

Expected: Typer help with a `version` command. `uv run house-build-monitor version` prints `0.1.0`.

---

### Task 5: pre-commit and README

**Files:**
- Create: `.pre-commit-config.yaml`
- Modify: `README.md`

- [ ] **Step 1: Add hooks**

`.pre-commit-config.yaml`:

```yaml
repos:
  - repo: https://github.com/astral-sh/ruff-pre-commit
    rev: v0.14.8
    hooks:
      - id: ruff
        args: [--fix]
      - id: ruff-format
  - repo: https://github.com/astral-sh/ty-pre-commit
    rev: 0.0.5
    hooks:
      - id: ty
```

At implement time, replace `rev` with the latest tags that support Python 3.15. If `ty-pre-commit` tag `0.0.5` does not exist, pin the current release tag from https://github.com/astral-sh/ty-pre-commit. If that repo is missing, use a local hook:

```yaml
  - repo: local
    hooks:
      - id: ty
        name: ty
        entry: uv run ty check
        language: system
        pass_filenames: false
        types: [python]
```

- [ ] **Step 2: Install and run**

Run:

1. `uv run pre-commit install`
2. `uv run pre-commit run --all-files`
3. `uv run ruff check src`
4. `uv run ruff format --check src`
5. `uv run ty check src`

Expected: all pass. Fix any ruff or ty findings in the new modules before you stop.

- [ ] **Step 3: Document the skeleton**

`README.md` content (replace the stub):

```markdown
# house-build-monitor

Local CLI for house build tracking. This tree is a skeleton. Expense commands are not implemented.

## Setup

1. `uv sync --group dev`
2. `uv run pre-commit install`
3. `uv run alembic upgrade head`

SQLite file: `data/house.db` (gitignored). Override URL with `HOUSE_BUILD_MONITOR_DATABASE_URL`.

## Commands

- `uv run house-build-monitor --help`
- `uv run house-build-monitor version`
- `uv run alembic upgrade head`
- `uv run alembic revision --autogenerate -m "message"`
```

Do not document Docker.

**Verification:** `uv run pre-commit run --all-files` exits 0. `uv run house-build-monitor version` still prints `0.1.0`.

---

## Forgetful Memory (post-implementation)

Skip persistence until Forgetful MCP is available.

Candidate facts after a later successful update:

- The app uses a host SQLite file at `data/house.db`, not Docker Compose.
- Alembic `target_metadata` is `house_build_monitor.db.base.Base.metadata`.
- FastAPI is a declared dependency with no routes in the skeleton.
- Expense tables are intentionally absent.

Provenance: `source_repo` `house_build_monitor`, `source_files` `src/house_build_monitor/db/base.py`, `alembic/env.py`, `pyproject.toml`, `confidence` high.

Do not call `create_memory` during planning.
