#!/usr/bin/env python3
"""Piloto offline sobre history.csv sintético; no identifica materiales.

Desde la raíz:
    python -B comun/experimentos/evaluar_gpr_kmeans.py

Requiere las dependencias de minesafe-ai. Escribe solo el reporte indicado;
no carga ni reemplaza los modelos del servicio.
"""
import argparse
import hashlib
import json
import platform
import sys
import warnings
from datetime import datetime, timezone
from pathlib import Path
from time import perf_counter

import numpy as np
import pandas as pd
import scipy
import sklearn
from sklearn.cluster import KMeans
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.gaussian_process import GaussianProcessRegressor
from sklearn.gaussian_process.kernels import ConstantKernel, Matern, RBF, WhiteKernel
from sklearn.metrics import adjusted_rand_score, silhouette_score
from sklearn.preprocessing import StandardScaler
from threadpoolctl import threadpool_limits

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "servicios" / "minesafe-ai"))
from config import GASES, HORIZON_MIN  # noqa: E402
from features import build_features, build_targets, load_csv  # noqa: E402

SEED = 20261208
PURGE_MIN = 60
GPR_FEATURES = [
    "v", "d5", "d15", "mean15", "nb_max", "nb_mean",
    "temp", "hum", "hsin", "hcos",
]


def sample_indices(indices, size, seed=SEED):
    indices = np.asarray(indices)
    rng = np.random.default_rng(seed)
    return np.sort(rng.choice(indices, min(size, len(indices)), replace=False))


def describe_rows(df, indices):
    rows = df.loc[indices]
    return {
        "rows": len(rows),
        "start_utc": rows.time.min().isoformat(),
        "end_utc": rows.time.max().isoformat(),
        "sensors": int(rows.sensor_id.nunique()),
    }


def regression_metrics(y, pred, before_crossing, std=None):
    results = {}
    for name, mask in (
        ("all", np.ones(len(y), dtype=bool)),
        ("safe_now_crosses_within_15min", before_crossing),
    ):
        count = int(mask.sum())
        row = {"rows": count}
        if count:
            error = pred[mask] - y[mask]
            row.update(
                mae=float(np.mean(np.abs(error))),
                rmse=float(np.sqrt(np.mean(error ** 2))),
            )
            if std is not None:
                sigma = np.maximum(std[mask], 1e-12)
                row.update(
                    coverage_95=float(np.mean(np.abs(error) <= 1.96 * sigma)),
                    mean_width_95=float(np.mean(3.92 * sigma)),
                    gaussian_nll=float(np.mean(
                        0.5 * np.log(2 * np.pi * sigma ** 2)
                        + error ** 2 / (2 * sigma ** 2)
                    )),
                )
        results[name] = row
    return results


def predict_gp(model, x):
    """Limita memoria en la predicción de varianza."""
    parts = [model.predict(x[i:i + 512], return_std=True)
             for i in range(0, len(x), 512)]
    return tuple(np.concatenate([part[j] for part in parts]) for j in (0, 1))


def evaluate_gpr(df, splits, sensor_id, train_limit):
    results = {}
    for gas, cfg in GASES.items():
        print(f"GPR: {gas}, sensor {sensor_id}", flush=True)
        x = build_features(df, gas)[GPR_FEATURES]
        target = build_targets(df, gas)
        valid = (
            df.sensor_id.eq(sensor_id)
            & np.isfinite(x).all(axis=1)
            & np.isfinite(target).all(axis=1)
        )
        indices = {name: df.index[valid & mask].to_numpy()
                   for name, mask in splits.items()}
        if min(map(len, indices.values())) < 20:
            raise ValueError("El sensor no tiene suficientes datos en cada bloque.")
        train = sample_indices(indices["train"], train_limit)
        validation = sample_indices(indices["validation"], 2000)
        test = indices["test"]
        scaler = StandardScaler().fit(x.loc[train])
        xt, xv, xe = [scaler.transform(x.loc[idx])
                      for idx in (train, validation, test)]
        yt = target.loc[train, "delta"].to_numpy()
        yv = target.loc[validation, "delta"].to_numpy()
        candidates, fitted = [], []
        for name, base in (
            ("matern_1.5", Matern(length_scale=1.0, nu=1.5)),
            ("rbf", RBF(length_scale=1.0)),
        ):
            kernel = (
                ConstantKernel(1.0, (1e-3, 1e3)) * base
                + WhiteKernel(0.1, (1e-5, 1e2))
            )
            model = GaussianProcessRegressor(
                kernel=kernel, alpha=1e-8, normalize_y=True,
                n_restarts_optimizer=0, random_state=SEED,
            )
            start = perf_counter()
            with warnings.catch_warnings(record=True) as caught:
                warnings.simplefilter("always")
                model.fit(xt, yt)
            seconds = perf_counter() - start
            validation_pred, _ = predict_gp(model, xv)
            candidates.append({
                "kernel_family": name,
                "fitted_kernel": str(model.kernel_),
                "validation_mae": float(np.mean(np.abs(yv - validation_pred))),
                "fit_seconds": seconds,
                "warnings": sorted({str(item.message) for item in caught}),
            })
            fitted.append(model)
        best = min(range(len(candidates)),
                   key=lambda i: candidates[i]["validation_mae"])
        start = perf_counter()
        delta, std = predict_gp(fitted[best], xe)
        prediction_seconds = perf_counter() - start
        current = df.loc[test, gas].to_numpy()
        future = current + target.loc[test, "delta"].to_numpy()
        unsafe_now = current < cfg["threshold"] if cfg["op"] == "lt" else (
            current >= cfg["threshold"]
        )
        before_crossing = (
            ~unsafe_now & target.loc[test, "y"].eq(1).to_numpy()
        )
        models = {
            "persistence": regression_metrics(future, current, before_crossing),
            "gpr": regression_metrics(future, current + delta, before_crossing, std),
        }
        # Dos comparadores nuevos, sin utilizar bundles de producción.
        for name, fit_rows in (
            ("hgb_same_sample", train), ("hgb_full_sensor_train", indices["train"])
        ):
            model = HistGradientBoostingRegressor(
                max_iter=150, max_leaf_nodes=15, learning_rate=0.08,
                min_samples_leaf=10, l2_regularization=1.0,
                early_stopping=False, random_state=SEED,
            )
            start = perf_counter()
            model.fit(x.loc[fit_rows], target.loc[fit_rows, "delta"])
            seconds = perf_counter() - start
            pred = current + model.predict(x.loc[test])
            models[name] = regression_metrics(future, pred, before_crossing)
            models[name].update(train_rows=len(fit_rows), fit_seconds=seconds)
        results[gas] = {
            "unit": cfg["unit"],
            "threshold": cfg["threshold"],
            "threshold_operator": "<" if cfg["op"] == "lt" else ">=",
            "available_splits": {name: describe_rows(df, idx)
                                 for name, idx in indices.items()},
            "sampled_train_rows": len(train),
            "sampled_validation_rows": len(validation),
            "candidates": candidates,
            "selected_kernel": candidates[best]["kernel_family"],
            "test_prediction_seconds": prediction_seconds,
            "models": models,
        }
    return {
        "sensor_id": sensor_id,
        "features": GPR_FEATURES,
        "target": "gas(t+15min) - gas(t)",
        "selection": "Lowest validation MAE; test is not used for selection.",
        "interval": (
            "Uncalibrated Gaussian predictive interval, mean +/- 1.96*std; "
            "includes fitted WhiteKernel noise, treats inputs as exact."
        ),
        "results": results,
    }


def evaluate_kmeans(df, splits):
    print("K-means: patrones de gases, todos los sensores", flush=True)
    gases = list(GASES)
    x = df[gases].copy()
    for gas in gases:
        x[f"{gas}_d5"] = df.groupby("sensor_id", sort=False)[gas].diff(5)
    valid = np.isfinite(x).all(axis=1)
    indices = {name: df.index[valid & mask].to_numpy()
               for name, mask in splits.items()}
    train = sample_indices(indices["train"], 30000)
    validation = sample_indices(indices["validation"], 2000)
    test = indices["test"]
    scaler = StandardScaler().fit(x.loc[train])
    xt, xv, xe = [scaler.transform(x.loc[idx])
                  for idx in (train, validation, test)]
    candidates, fitted = [], []
    for k in range(2, 7):
        start = perf_counter()
        model = KMeans(n_clusters=k, n_init=10, random_state=SEED).fit(xt)
        fit_seconds = perf_counter() - start
        labels = model.predict(xv)
        score = (float(silhouette_score(xv, labels))
                 if 1 < len(np.unique(labels)) < len(labels) else None)
        candidates.append({
            "k": k, "validation_silhouette": score,
            "train_inertia": float(model.inertia_), "fit_seconds": fit_seconds,
        })
        fitted.append(model)
    eligible = [i for i, candidate in enumerate(candidates)
                if candidate["validation_silhouette"] is not None]
    if not eligible:
        raise ValueError("Ningún candidato permite calcular silhouette.")
    best = max(eligible, key=lambda i: candidates[i]["validation_silhouette"])
    model = fitted[best]
    labels = model.predict(xe)
    train_labels = model.labels_
    train_dist = np.linalg.norm(xt - model.cluster_centers_[train_labels], axis=1)
    thresholds = np.array([
        np.quantile(train_dist[train_labels == c], 0.99)
        for c in range(model.n_clusters)
    ])
    test_dist = np.linalg.norm(xe - model.cluster_centers_[labels], axis=1)
    stability = []
    for seed in (SEED + 1, SEED + 2):
        other = KMeans(
            n_clusters=model.n_clusters, n_init=10, random_state=seed,
        ).fit(xt)
        stability.append(float(adjusted_rand_score(
            model.predict(xv), other.predict(xv),
        )))
    centers = scaler.inverse_transform(model.cluster_centers_)
    profiles = []
    for c in range(model.n_clusters):
        rows = df.loc[test[labels == c]]
        profiles.append({
            "cluster_id": c,
            "test_rows": len(rows),
            "test_fraction": float(len(rows) / len(test)),
            "train_centroid_original_units": dict(zip(x.columns, centers[c].tolist())),
            "test_gas_medians": {g: float(rows[g].median()) if len(rows) else None
                                 for g in gases},
            "test_synthetic_event_types": {
                str(k): int(v) for k, v in rows.ev_type.replace("", "background")
                .fillna("background").value_counts().items()
            },
        })
    silhouette_rows = sample_indices(np.arange(len(test)), 2000)
    test_labels = labels[silhouette_rows]
    score = (float(silhouette_score(xe[silhouette_rows], test_labels))
             if 1 < len(np.unique(test_labels)) < len(test_labels) else None)
    return {
        "features": list(x.columns),
        "available_splits": {name: describe_rows(df, idx)
                             for name, idx in indices.items()},
        "sampled_train_rows": len(train),
        "sampled_validation_rows": len(validation),
        "candidates": candidates,
        "selection": "Highest validation silhouette; exploratory criterion only.",
        "selected_k": model.n_clusters,
        "test_silhouette_sample_2000": score,
        "seed_stability_validation_ari": stability,
        "distance_p99_train_per_cluster": thresholds.tolist(),
        "test_fraction_over_train_distance_p99": float(
            np.mean(test_dist > thresholds[labels])
        ),
        "profiles": profiles,
        "material_identification": "Not evaluated: no mineral labels.",
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", type=Path,
                        default=ROOT / "servicios/minesafe-ai/data/history.csv")
    parser.add_argument("--out", type=Path,
                        default=Path(__file__).with_name("resultado_gpr_kmeans.json"))
    parser.add_argument("--sensor", default="S01")
    parser.add_argument("--gpr-train", type=int, default=1000)
    args = parser.parse_args()
    if args.gpr_train < 20:
        parser.error("--gpr-train debe ser al menos 20")
    df = load_csv(args.data)
    if df.duplicated(["sensor_id", "time"]).any():
        raise ValueError("Hay timestamps duplicados por sensor.")
    steps = df.groupby("sensor_id", sort=False).time.diff().dropna()
    if not steps.eq(pd.Timedelta(minutes=1)).all():
        raise ValueError("El piloto exige grilla continua de 1 minuto; no imputa huecos.")
    if not np.isfinite(df[["co", "h2s", "o2", "temp", "hum"]]).all().all():
        raise ValueError("El piloto exige mediciones finitas.")
    times = np.sort(df.time.unique())
    b1, b2 = times[int(len(times) * 0.6)], times[int(len(times) * 0.8)]
    purge = pd.Timedelta(minutes=PURGE_MIN)
    splits = {
        "train": df.time < b1 - purge,
        "validation": (df.time >= b1) & (df.time < b2 - purge),
        "test": df.time >= b2,
    }
    # Purga mayor que el máximo lookback usado más el horizonte.
    assert PURGE_MIN >= 35 + HORIZON_MIN
    assert not (splits["train"] & splits["validation"]).any()
    assert not (splits["validation"] & splits["test"]).any()
    with args.data.open("rb") as source:
        sha256 = hashlib.file_digest(source, "sha256").hexdigest()
    report = {
        "experiment": "minesafe_gpr_kmeans_pilot_v1",
        "executed_at_utc": datetime.now(timezone.utc).isoformat(),
        "seed": SEED,
        "data": {
            "filename": args.data.name, "sha256": sha256,
            **describe_rows(df, df.index),
            "synthetic": True,
        },
        "versions": {
            "python": platform.python_version(), "numpy": np.__version__,
            "pandas": pd.__version__, "scipy": scipy.__version__,
            "scikit_learn": sklearn.__version__,
        },
        "split": {
            "method": "Global timestamp 60/20/20, before sampling.",
            "validation_start_utc": b1.isoformat(),
            "test_start_utc": b2.isoformat(),
            "purged_origin_minutes_before_boundaries": PURGE_MIN,
        },
        "limitations": [
            "Synthetic data only; no operations, measured positions or material labels.",
            "GPR uses one fixed sensor and a uniform training subsample.",
            "GPR neighbors are contemporaneous zonal statistics, not spatial distances.",
            "No sector-held-out test, blocked confidence intervals or event-level scoring.",
            "Clustering seed stability is not temporal or geological validity.",
            "No hybrid GPR+K-means model or production integration is evaluated.",
        ],
    }
    with threadpool_limits(limits=1):
        report["gpr"] = evaluate_gpr(df, splits, args.sensor, args.gpr_train)
        report["kmeans"] = evaluate_kmeans(df, splits)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(
        json.dumps(report, ensure_ascii=False, indent=2, allow_nan=False) + "\n",
        encoding="utf-8",
    )
    print(f"Reporte: {args.out}", flush=True)


if __name__ == "__main__":
    main()
