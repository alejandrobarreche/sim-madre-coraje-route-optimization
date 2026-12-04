import marimo

app = marimo.App(width="medium")


@app.cell
def _():
    import marimo as mo
    import matplotlib.pyplot as plt

    from madre_coraje.estimation.eda import interval_rates, monthly_index
    from madre_coraje.io.history import load_history
    from madre_coraje.io.network import load_containers
    from madre_coraje.theme import apply_matplotlib, token

    apply_matplotlib()
    rates = interval_rates(load_history(), load_containers())
    return interval_rates, mo, monthly_index, plt, rates, token


@app.cell
def _(mo):
    mo.md("""
    # Qué mueve el llenado (#13)

    Solo histórico de recogidas (el escenario 2 no puede ver los sensores). Índice 1 = ritmo medio del
    contenedor; las barras grises son el % de visitas desbordadas de cada mes (S-15).
    """)
    return


@app.cell
def _(monthly_index, plt, rates, token):
    fig, axes = plt.subplots(1, 3, figsize=(14, 3.8), sharey=True)
    panels = [
        ("Textil", monthly_index(rates[rates["tipo"] == "TEX"]), token("color", "waste", "TEX")),
        ("Textil · colegios", monthly_index(rates[(rates["tipo"] == "TEX") & (rates["ubicacion"] == "colegio")]),
         token("color", "trip", "4")),
        ("Aceite", monthly_index(rates[rates["tipo"] == "ACE"]), token("color", "waste", "ACE")),
    ]
    for ax, (title, table, color) in zip(axes, panels, strict=True):
        ax.bar(table["month"], table["overflow_share"], color=token("color", "neutral", "100"), label="% desbordes")
        ax.plot(table["month"], table["index"], marker="o", color=color, label="índice de ritmo")
        ax.axhline(1, color=token("color", "neutral", "500"), linewidth=0.8, linestyle="--")
        ax.set_xticks(range(1, 13), list("EFMAMJJASOND"))
        ax.set_title(title)
    axes[0].legend(loc="upper left", frameon=False)
    fig.tight_layout()
    fig
    return


@app.cell
def _(rates):
    rates.groupby(["tipo", "year"])["rate"].mean().unstack()
    return


if __name__ == "__main__":
    app.run()
