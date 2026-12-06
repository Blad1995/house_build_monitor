import typer

app = typer.Typer(
    no_args_is_help=True,
    help="Track house build progress and expenses.",
)


@app.callback()
def main() -> None:
    """Track house build progress and expenses."""


def run() -> None:
    app()
