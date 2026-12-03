import marimo

app = marimo.App(width="medium")


@app.cell
def _():
    import marimo as mo

    from madre_coraje.io.history import load_history
    from madre_coraje.io.network import load_containers
    from madre_coraje.theme import apply_matplotlib

    apply_matplotlib()
    return load_containers, load_history, mo


@app.cell
def _(load_containers, load_history):
    containers = load_containers()
    history = load_history()
    return containers, history


@app.cell
def _(containers, mo):
    waste = mo.ui.dropdown(["TEX", "ACE"], value="TEX", label="Residuo")
    barrio = mo.ui.dropdown(sorted(containers["barrio"].unique()), label="Barrio")
    mo.hstack([waste, barrio])
    return barrio, waste


@app.cell
def _(barrio, containers, history, waste):
    ids = containers.query("tipo == @waste.value")
    if barrio.value:
        ids = ids.query("barrio == @barrio.value")
    subset = history[history["id"].isin(ids["id"])]
    subset.groupby("estado_observado").size().plot.bar(title=f"Estado observado · {waste.value}")
    return


if __name__ == "__main__":
    app.run()
