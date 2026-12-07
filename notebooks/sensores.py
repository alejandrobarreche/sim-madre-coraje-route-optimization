import marimo

app = marimo.App(width="medium")


@app.cell
def _():
    import marimo as mo
    import matplotlib.pyplot as plt
    import numpy as np
    import pandas as pd

    from madre_coraje.io.network import load_containers
    from madre_coraje.io.sensors import load_sensor_readings
    from madre_coraje.params import load_params
    from madre_coraje.selection.sensors import daily_grid, emptying_starts, fit_sensor_model
    from madre_coraje.theme import apply_matplotlib, token

    apply_matplotlib()
    return (
        daily_grid,
        emptying_starts,
        fit_sensor_model,
        load_containers,
        load_params,
        load_sensor_readings,
        mo,
        np,
        pd,
        plt,
        token,
    )


@app.cell
def _(fit_sensor_model, load_containers, load_params, load_sensor_readings, pd):
    params = load_params()
    at = pd.Timestamp(f"{params.planning.date} {params.planning.sensor_reading_time}")
    readings = load_sensor_readings()
    model = fit_sensor_model(readings, load_containers(), at, params)
    return at, model, params, readings


@app.cell
def _(mo, model):
    ids = sorted(model.states.index)
    picker = mo.ui.multiselect(ids, value=["TEX-028", "TEX-021", "ACE-012"], label="Contenedores (#7)")
    picker
    return (picker,)


@app.cell
def _(at, daily_grid, emptying_starts, model, np, params, picker, plt, readings, token):
    grid = daily_grid(readings, at)
    sigma = params.sensors.accuracy_pct_points / params.sensor_model.noise_coverage_sigmas
    threshold = params.sensor_model.drop_threshold_sigmas * np.sqrt(2) * sigma
    fig, axes = plt.subplots(len(picker.value), 1, figsize=(10, 2.8 * len(picker.value)), squeeze=False)
    for ax, cid in zip(axes[:, 0], picker.value, strict=True):
        levels = grid[cid].to_numpy(dtype=float)
        starts = emptying_starts(levels, threshold)
        state = model.states.loc[cid]
        ax.plot(grid.index, levels, marker="o", markersize=3, color=token("color", "trip", "1"))
        for day in grid.index[starts]:
            ax.axvline(day, color=token("color", "fill", "overflow"), linestyle=":")
        ax.axhline(100, color=token("color", "neutral", "500"), linewidth=0.8)
        ax.set_title(
            f"{cid} · {state['rate_pct_day']:.2f} %/día ({state['rate_kg_day']:.1f} kg/día) · "
            f"nivel 23-nov {state['level_pct']:.0f} % ({state['level_source']})"
        )
        ax.set_ylim(-5, 110)
    fig.tight_layout()
    fig
    return


@app.cell
def _(model):
    model.states.sort_values("rate_kg_day", ascending=False)
    return


if __name__ == "__main__":
    app.run()
