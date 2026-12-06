import typer

app = typer.Typer(
    no_args_is_help=True,
    help="Track house build progress and expenses.",
)


@app.callback()
def main() -> None:
    """Track house build progress and expenses."""


@app.command()
def version() -> None:
    """Print the package version."""
    from importlib.metadata import version as pkg_version

    typer.echo(pkg_version("house-build-monitor"))


def run() -> None:
    app()
