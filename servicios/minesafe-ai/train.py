#!/usr/bin/env python3
"""
MineSafe Cloud - Entrenamiento y evaluación de la alerta temprana

Por cada gas (CO, H2S, O2 bajo) entrena dos modelos:
  1) Clasificador: probabilidad de que la REGLA de umbral se cruce en los próximos
     HORIZON minutos. Solo se entrena y evalúa sobre minutos en que el valor aún es
     seguro: lo que importa es avisar antes de que la regla se rompa.
  2) Regresor: pronóstico del valor a HORIZON minutos.

Evaluación honesta:
  * División por TIEMPO (60 % entrenamiento, 20 % validación, 20 % prueba), nunca al azar.
  * El umbral de decisión se elige en validación y se mide en prueba.
  * Métricas por EVENTO: ¿se avisó antes de que la regla cruzara? ¿con cuántos minutos?
    ¿cuántas falsas alarmas por sensor y día? Se separa por tipo de evento.
  * Referencia: la regla sola detecta el 100 % de los cruces, pero con 0 min de anticipación.

Uso:
  python train.py                        # lee data/history.csv
  python train.py --quick                # más rápido (menos precisión)
"""
import argparse
import json
import time
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier, HistGradientBoostingRegressor
from sklearn.metrics import (average_precision_score, mean_absolute_error,
                             precision_recall_curve, roc_auc_score)

from config import CONFIRM_MIN, GASES, HORIZON_MIN
from features import build_features, build_targets, crossed, is_safe, load_csv

REQUIRED = ["d30", "std15", "acc"]       # variables que exigen historia previa


# --------------------------------------------------------------------- evaluación
def evaluate_events(dft, gas, thr, horizon, confirm):
    """Métricas por evento sobre el tramo de prueba. dft: sensor_id,time,<gas>,p,ev_type."""
    events, false_alarms, sensor_days = [], 0, 0.0
    for sid, g in dft.groupby("sensor_id", sort=False):
        g = g.reset_index(drop=True)
        unsafe = crossed(g[gas], gas).to_numpy()
        p = g["p"].to_numpy()
        raw = (p >= thr) & ~unsafe & ~np.isnan(p)
        flag = pd.Series(raw.astype(int)).rolling(confirm).min().fillna(0).to_numpy() == 1

        cross_all = np.flatnonzero(unsafe[1:] & ~unsafe[:-1]) + 1
        kept, last = [], -10**9
        for c in cross_all:                       # un cruce = un evento (separados >= 20 min)
            if c - last >= 20:
                kept.append(int(c))
            last = c

        for c in kept:
            lo = max(0, c - horizon)
            win = flag[lo:c]
            det = bool(win.any())
            lead = int(c - (lo + int(np.argmax(win)))) if det else 0
            etype = g["ev_type"].iloc[c] if "ev_type" in g.columns else ""
            events.append({"sensor": sid, "time": g["time"].iloc[c], "type": etype or "otro",
                           "detected": det, "lead": lead})

        fi = np.flatnonzero(flag)                 # episodios de alarma
        if len(fi):
            for ep in np.split(fi, np.flatnonzero(np.diff(fi) > 3) + 1):
                useful = any(ep[0] < c <= ep[-1] + horizon for c in cross_all)
                false_alarms += 0 if useful else 1
        sensor_days += len(g) / 1440.0

    ev = pd.DataFrame(events)
    out = {"n_events": int(len(ev)), "false_alarms": int(false_alarms),
           "sensor_days": round(sensor_days, 1),
           "false_alarms_per_sensor_day": round(false_alarms / max(sensor_days, 1e-9), 3)}
    if len(ev):
        det = ev[ev["detected"]]
        out.update(recall=round(float(ev["detected"].mean()), 3),
                   lead_median_min=float(det["lead"].median()) if len(det) else 0.0,
                   lead_mean_min=round(float(det["lead"].mean()), 1) if len(det) else 0.0)
        out["by_type"] = {
            t: {"events": int(len(s)), "recall": round(float(s["detected"].mean()), 3),
                "lead_median_min": float(s[s["detected"]]["lead"].median()) if s["detected"].any() else 0.0}
            for t, s in ev.groupby("type")}
    return out, ev


def pick_threshold(y, p, beta=2.0):
    """Umbral que maximiza F-beta (beta=2 prioriza no perder eventos)."""
    if y.sum() == 0 or len(np.unique(y)) < 2:
        return 0.5
    prec, rec, thr = precision_recall_curve(y, p)
    prec, rec = prec[:-1], rec[:-1]
    f = (1 + beta**2) * prec * rec / np.maximum(beta**2 * prec + rec, 1e-12)
    return float(np.clip(thr[int(np.argmax(f))], 0.05, 0.95))


def plot_events(dft, ev, gas, thr, horizon, out_dir):
    try:
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
    except ImportError:
        return []
    cfg = GASES[gas]
    picks = pd.concat([ev[(ev["type"] == "gradual") & ev["detected"]].head(2),
                       ev[(ev["type"] == "abrupt") & ~ev["detected"]].head(1)])
    paths = []
    for i, r in enumerate(picks.itertuples()):
        g = dft[dft["sensor_id"] == r.sensor].reset_index(drop=True)
        c = int(g.index[g["time"] == r.time][0])
        a, b = max(0, c - 70), min(len(g), c + 25)
        w = g.iloc[a:b]
        x = np.arange(a - c, b - c)
        fig, (ax1, ax2) = plt.subplots(2, 1, figsize=(9, 5.5), sharex=True,
                                       gridspec_kw={"height_ratios": [2, 1]})
        ax1.plot(x, w[gas], color="#1f77b4", label=f"{cfg['name']} medido")
        ax1.axhline(cfg["threshold"], color="red", ls="--", label=f"umbral regla ({cfg['threshold']} {cfg['unit']})")
        ax1.axvline(0, color="red", lw=1)
        if r.detected:
            ax1.axvline(-r.lead, color="green", lw=2, label=f"aviso IA ({r.lead} min antes)")
        ax1.set_ylabel(cfg["unit"]); ax1.legend(loc="upper left", fontsize=8)
        ax1.set_title(f"{cfg['name']} - sensor {r.sensor} - evento {r.type} - "
                      f"{'detectado' if r.detected else 'NO detectado'}")
        ax2.plot(x, w["p"], color="#ff7f0e", label="probabilidad de cruce (15 min)")
        ax2.axhline(thr, color="gray", ls=":", label="umbral del modelo")
        ax2.axvline(0, color="red", lw=1)
        ax2.set_ylim(0, 1); ax2.set_xlabel("minutos respecto al cruce de la regla"); ax2.legend(fontsize=8)
        fig.tight_layout()
        path = out_dir / f"evento_{gas}_{i + 1}_{r.type}.png"
        fig.savefig(path, dpi=110); plt.close(fig)
        paths.append(str(path))
    return paths


# ------------------------------------------------------------------- entrenamiento
def run_gas(df, gas, args, masks, out_dir, models_dir):
    t0 = time.time()
    cfg = GASES[gas]
    H = args.horizon
    f = build_features(df, gas)
    t = build_targets(df, gas, H)
    v = df[gas]
    safe = is_safe(v, gas)
    ok = f[REQUIRED].notna().all(axis=1)
    m_tr, m_va, m_te = masks
    feats = list(f.columns)

    def rows(mask):
        return np.flatnonzero(mask.to_numpy())

    cls_ok = ok & safe & t["y"].notna()
    tr = rows(m_tr & cls_ok)[:: args.stride]
    va = rows(m_va & cls_ok)
    te = rows(m_te & cls_ok)

    clf = HistGradientBoostingClassifier(max_iter=args.iters, learning_rate=0.08, max_leaf_nodes=31,
                                         min_samples_leaf=50, l2_regularization=1.0, random_state=7)
    clf.fit(f.iloc[tr], t["y"].iloc[tr])
    thr = pick_threshold(t["y"].iloc[va].to_numpy(), clf.predict_proba(f.iloc[va])[:, 1], args.beta)

    p_te = clf.predict_proba(f.iloc[te])[:, 1]
    y_te = t["y"].iloc[te].to_numpy()
    sample = {"test_rows": int(len(te)), "positive_rate": round(float(y_te.mean()), 4)}
    if len(np.unique(y_te)) == 2:
        sample.update(roc_auc=round(float(roc_auc_score(y_te, p_te)), 3),
                      avg_precision=round(float(average_precision_score(y_te, p_te)), 3))
    pred = p_te >= thr
    tp, fp, fn = int((pred & (y_te == 1)).sum()), int((pred & (y_te == 0)).sum()), int((~pred & (y_te == 1)).sum())
    sample.update(precision=round(tp / max(tp + fp, 1), 3), recall=round(tp / max(tp + fn, 1), 3))

    # Evaluación por evento sobre todo el tramo de prueba
    p_full = np.full(len(df), np.nan)
    p_full[te] = p_te
    cols = ["sensor_id", "time", gas] + (["ev_type"] if "ev_type" in df.columns else [])
    dft = df.loc[m_te.to_numpy(), cols].copy()
    dft["p"] = p_full[m_te.to_numpy()]
    events, ev = evaluate_events(dft, gas, thr, H, args.confirm)

    # Pronóstico del valor a H minutos
    reg_ok = ok & t["delta"].notna()
    trr = rows(m_tr & reg_ok)[:: args.stride]
    ter = rows(m_te & reg_ok)
    reg = HistGradientBoostingRegressor(max_iter=args.iters, learning_rate=0.08, max_leaf_nodes=31,
                                        min_samples_leaf=50, l2_regularization=1.0, random_state=7)
    reg.fit(f.iloc[trr], t["delta"].iloc[trr])
    d_hat = reg.predict(f.iloc[ter])
    d_true = t["delta"].iloc[ter].to_numpy()
    pre = (t["y"].iloc[ter].to_numpy() == 1) & safe.iloc[ter].to_numpy()
    forecast = {
        "mae_model": round(float(mean_absolute_error(d_true, d_hat)), 3),
        "mae_persistence": round(float(np.abs(d_true).mean()), 3),
        "mae_model_pre_crossing": round(float(mean_absolute_error(d_true[pre], d_hat[pre])), 3) if pre.any() else None,
        "mae_persistence_pre_crossing": round(float(np.abs(d_true[pre]).mean()), 3) if pre.any() else None}

    joblib.dump({"gas": gas, "clf": clf, "reg": reg, "features": feats, "thr": thr,
                 "horizon": H, "confirm": args.confirm, "threshold_rule": cfg["threshold"]},
                models_dir / f"model_{gas}.joblib")
    plots = plot_events(dft, ev, gas, thr, H, out_dir) if len(ev) else []
    return {"decision_threshold": round(thr, 3), "sample_level": sample, "events": events,
            "forecast": forecast, "plots": plots, "seconds": round(time.time() - t0, 1)}


def main():
    ap = argparse.ArgumentParser(description="Entrena la alerta temprana de gases")
    ap.add_argument("--data", default="data/history.csv")
    ap.add_argument("--horizon", type=int, default=HORIZON_MIN)
    ap.add_argument("--confirm", type=int, default=CONFIRM_MIN)
    ap.add_argument("--stride", type=int, default=2, help="Usa 1 de cada N filas para entrenar")
    ap.add_argument("--iters", type=int, default=250)
    ap.add_argument("--beta", type=float, default=1.0,
                    help="F-beta para elegir el umbral: 1 equilibra (por defecto), 2 prioriza detectar, 0.5 reduce falsas alarmas")
    ap.add_argument("--quick", action="store_true", help="stride 4 y 120 iteraciones")
    args = ap.parse_args()
    if args.quick:
        args.stride, args.iters = 4, 120

    if not Path(args.data).exists():
        raise SystemExit(f"No existe {args.data}. Ejecuta primero: python generate_history.py")
    out_dir, models_dir = Path("reports"), Path("models")
    out_dir.mkdir(exist_ok=True)
    models_dir.mkdir(exist_ok=True)

    print(f"Cargando {args.data} ...")
    df = load_csv(args.data)
    tmin, tmax = df["time"].min(), df["time"].max()
    t1 = tmin + 0.6 * (tmax - tmin)
    t2 = tmin + 0.8 * (tmax - tmin)
    gap = pd.Timedelta(minutes=args.horizon)        # evita que las etiquetas crucen la frontera
    masks = (df["time"] < t1 - gap, (df["time"] >= t1) & (df["time"] < t2 - gap), df["time"] >= t2)
    print(f"{len(df):,} filas | {df['sensor_id'].nunique()} sensores | "
          f"entrenamiento hasta {t1:%Y-%m-%d} | prueba desde {t2:%Y-%m-%d}")

    report = {"horizon_min": args.horizon, "confirm_min": args.confirm, "gases": {}}
    for gas in GASES:
        print(f"\n== {GASES[gas]['name']} ==")
        res = run_gas(df, gas, args, masks, out_dir, models_dir)
        report["gases"][gas] = res
        e = res["events"]
        print(f"  umbral del modelo={res['decision_threshold']}  ({res['seconds']} s)")
        print(f"  eventos de prueba={e['n_events']}  detectados={e.get('recall', 0):.0%}  "
              f"anticipación mediana={e.get('lead_median_min', 0):.0f} min  "
              f"falsas alarmas/sensor-día={e['false_alarms_per_sensor_day']}")
        for tname, m in e.get("by_type", {}).items():
            print(f"    {tname:<11} n={m['events']:<3} recall={m['recall']:.0%}  anticipación mediana={m['lead_median_min']:.0f} min")
        fc = res["forecast"]
        print(f"  pronóstico +{args.horizon} min: error medio={fc['mae_model']} vs persistencia={fc['mae_persistence']}"
              f"  | antes del cruce: {fc['mae_model_pre_crossing']} vs {fc['mae_persistence_pre_crossing']}")

    (out_dir / "evaluation.json").write_text(json.dumps(report, indent=2, default=str), encoding="utf-8")
    print(f"\nModelos en {models_dir}/ | informe en {out_dir}/evaluation.json (y gráficos .png)")


if __name__ == "__main__":
    main()
