"""Entrena bundles propios y evaluados, sin sobrescribir minesafe-ai/models.

python -m minesafe_api.ml.train --horizons 15
"""
import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import platform
import time
import warnings

import joblib
import numpy as np
import pandas as pd
import sklearn
from sklearn.cluster import KMeans
from sklearn.ensemble import HistGradientBoostingClassifier, HistGradientBoostingRegressor, IsolationForest, RandomForestClassifier
from sklearn.gaussian_process import GaussianProcessRegressor
from sklearn.gaussian_process.kernels import ConstantKernel, Matern, RBF, WhiteKernel
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, brier_score_loss, mean_absolute_error, precision_recall_curve, silhouette_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from threadpoolctl import threadpool_limits

from ..settings import BASE, ROOT
from .features import GASES, LOOKBACK, VERSION, WarningTracker, features, prepare, profiles, safe, targets

SEED = 20261208


def sample(indices, limit, seed=SEED):
    indices = np.asarray(indices)
    return np.sort(np.random.default_rng(seed).choice(indices, min(len(indices), limit), replace=False))


def classify_metrics(y, p):
    return {"rows": len(y), "brier": float(brier_score_loss(y, p)),
            "average_precision": float(average_precision_score(y, p)) if np.sum(y) else None}


def event_metrics(rows, gas, probability, threshold, horizon):
    events = detected = false_alarms = 0
    leads = []
    sensor_minutes = 0
    for _, indexes in rows.groupby("_segment", sort=False).groups.items():
        group = rows.loc[indexes]
        p = probability.loc[indexes].to_numpy()
        safe_now = safe(group[gas], gas).to_numpy()
        tracker = WarningTracker(threshold)
        flags = np.array([tracker.step(t, v, bool(s)) for t, v, s in zip(group.time, p, safe_now)])
        crossings = np.flatnonzero(~safe_now[1:] & safe_now[:-1]) + 1
        events += len(crossings)
        for crossing in crossings:
            start = max(0, crossing - horizon)
            hits = np.flatnonzero(flags[start:crossing])
            if len(hits):
                detected += 1
                leads.append(crossing - start - int(hits[0]))
        starts = np.flatnonzero(flags & ~np.r_[False, flags[:-1]])
        for start in starts:
            end = start
            while end + 1 < len(flags) and flags[end + 1]:
                end += 1
            if not np.any((crossings > start) & (crossings <= end + horizon)):
                false_alarms += 1
        sensor_minutes += len(group)
    return {"events": events, "detected": detected, "recall": detected / events if events else None,
            "lead_median_min": float(np.median(leads)) if leads else None,
            "false_alarms_per_sensor_day": false_alarms / max(sensor_minutes / 1440, 1)}


def gp_predict(model, x):
    parts = [model.predict(x[i:i + 256], return_std=True) for i in range(0, len(x), 256)]
    return np.concatenate([p[0] for p in parts]), np.concatenate([p[1] for p in parts])


def train(args):
    started = time.perf_counter()
    df = prepare(pd.read_csv(args.data))
    times = np.sort(df.time.unique())
    boundaries = [pd.Timestamp(times[int(len(times) * part)]) for part in (0.6, 0.7, 0.8)]
    purge = pd.Timedelta(minutes=max(60, max(args.horizons) + LOOKBACK))
    masks = {
        "train": df.time < boundaries[0] - purge,
        "validation": (df.time >= boundaries[0] + purge) & (df.time < boundaries[1] - purge),
        "calibration": (df.time >= boundaries[1] + purge) & (df.time < boundaries[2] - purge),
        "test": df.time >= boundaries[2] + purge,
    }
    metadata = {
        "version": datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ"),
        "feature_version": VERSION, "synthetic": True, "horizons": args.horizons,
        "dataset_sha256": hashlib.sha256(args.data.read_bytes()).hexdigest(),
        "versions": {"python": platform.python_version(), "sklearn": sklearn.__version__, "numpy": np.__version__, "pandas": pd.__version__},
        "split": "global chronological 60/10/10/20; purged boundaries; no interpolation",
        "purge_minutes": purge.total_seconds() / 60, "boundaries": [t.isoformat() for t in boundaries],
        "input_domain": "fixed sensor, 31 consecutive closed minutes, CO/H2S/O2",
        "material_identification": "not_evaluated",
    }
    bundle = {"metadata": metadata, "models": {}}
    report = {"metadata": metadata, "forecast": {}}
    for gas in GASES:
        x = features(df, gas)
        valid_x = np.isfinite(x).all(axis=1)
        for horizon in args.horizons:
            print(f"Entrenando {gas} +{horizon} min", flush=True)
            y = targets(df, gas, horizon)
            valid = valid_x & y.notna().all(axis=1)
            indexes = {name: df.index[mask & valid].to_numpy() for name, mask in masks.items()}
            if min(map(len, indexes.values())) < 50:
                raise ValueError("Historial insuficiente en alguna partición temporal.")
            tr = sample(indexes["train"], args.train_rows)
            va = sample(indexes["validation"], 5000)
            ca = sample(indexes["calibration"], 5000)
            te = sample(indexes["test"], 10000)
            safe_now = safe(df[gas], gas)
            trc, vac, cac, tec = [idx[safe_now.iloc[idx].to_numpy()] for idx in (tr, va, ca, te)]
            if len(np.unique(y.hit.iloc[trc])) < 2:
                raise ValueError(f"No hay ambas clases de anticipación para {gas}.")
            classifiers = {
                "boosting": HistGradientBoostingClassifier(max_iter=120, max_leaf_nodes=15, early_stopping=False, random_state=SEED),
                "logistic": make_pipeline(StandardScaler(), LogisticRegression(max_iter=500)),
                "random_forest": RandomForestClassifier(n_estimators=80, min_samples_leaf=8, n_jobs=2, random_state=SEED),
            }
            comparisons, validation_scores = {}, {}
            for name, classifier in classifiers.items():
                classifier.fit(x.iloc[trc], y.hit.iloc[trc])
                comparisons[name] = classify_metrics(y.hit.iloc[tec], classifier.predict_proba(x.iloc[tec])[:, 1])
                validation_scores[name] = classify_metrics(y.hit.iloc[vac], classifier.predict_proba(x.iloc[vac])[:, 1])
            # Selección solo en validación; test permanece exclusivamente evaluativo.
            champion = max(validation_scores, key=lambda name: validation_scores[name]["average_precision"] or 0)
            clf = classifiers[champion]
            calibrator = None
            if len(np.unique(y.hit.iloc[cac])) == 2:
                logits = np.log(np.clip(clf.predict_proba(x.iloc[cac])[:, 1], 1e-6, 1 - 1e-6) /
                                np.clip(1 - clf.predict_proba(x.iloc[cac])[:, 1], 1e-6, 1))
                calibrator = LogisticRegression().fit(logits.reshape(-1, 1), y.hit.iloc[cac])

            def probabilities(rows):
                p = clf.predict_proba(x.iloc[rows])[:, 1]
                if calibrator is not None:
                    p = calibrator.predict_proba(np.log(np.clip(p, 1e-6, 1 - 1e-6) / np.clip(1 - p, 1e-6, 1)).reshape(-1, 1))[:, 1]
                return p

            precision, recall, thresholds = precision_recall_curve(y.hit.iloc[vac], probabilities(vac))
            f1 = 2 * precision[:-1] * recall[:-1] / np.maximum(precision[:-1] + recall[:-1], 1e-12)
            decision = float(np.clip(thresholds[np.argmax(f1)], 0.05, 0.95)) if len(thresholds) else 0.5
            reg = HistGradientBoostingRegressor(max_iter=120, max_leaf_nodes=15, early_stopping=False, random_state=SEED)
            reg.fit(x.iloc[tr], y.delta.iloc[tr])
            # La mitad del presupuesto del GP representa transiciones del train.
            transitions = tr[(y.hit.iloc[tr].eq(1) | y.delta.iloc[tr].abs().gt(y.delta.iloc[tr].abs().quantile(.9))).to_numpy()]
            selected = sample(transitions, args.gpr_rows // 2)
            gptr = np.unique(np.r_[selected, sample(np.setdiff1d(tr, selected), args.gpr_rows - len(selected))])
            scaler = StandardScaler().fit(x.iloc[gptr])
            gp_candidates = []
            for family, kernel in (("matern", Matern(nu=1.5)), ("rbf", RBF())):
                gp = GaussianProcessRegressor(
                    kernel=ConstantKernel(1, (1e-3, 1e3)) * kernel + WhiteKernel(.1, (1e-5, 1e2)),
                    normalize_y=True, alpha=1e-8, random_state=SEED,
                )
                with warnings.catch_warnings():
                    warnings.simplefilter("ignore")
                    gp.fit(scaler.transform(x.iloc[gptr]), y.delta.iloc[gptr])
                pred, _ = gp_predict(gp, scaler.transform(x.iloc[va]))
                gp_candidates.append((float(mean_absolute_error(y.delta.iloc[va], pred)), family, gp))
            _, family, gp = min(gp_candidates, key=lambda item: item[0])
            capred, castd = gp_predict(gp, scaler.transform(x.iloc[ca]))
            # Factor conformal de validación separado del ajuste/selección de kernel.
            scores = np.abs(y.delta.iloc[ca].to_numpy() - capred) / np.maximum(castd, 1e-6)
            interval_factor = float(np.quantile(scores, min(1, np.ceil((len(scores) + 1) * .95) / len(scores)), method="higher"))
            pred, sigma = gp_predict(gp, scaler.transform(x.iloc[te]))
            delta = y.delta.iloc[te].to_numpy()
            pre = safe_now.iloc[te].to_numpy() & y.hit.iloc[te].eq(1).to_numpy()
            width = 2 * interval_factor * sigma
            details = {}
            for name, mask in (("all", np.ones(len(te), dtype=bool)), ("before_crossing", pre)):
                details[name] = {"rows": int(mask.sum())}
                if mask.any():
                    details[name].update(
                        gpr_mae=float(np.mean(np.abs(delta[mask] - pred[mask]))),
                        boosting_mae=float(np.mean(np.abs(delta[mask] - reg.predict(x.iloc[te[mask]])))),
                        persistence_mae=float(np.mean(np.abs(delta[mask]))),
                        coverage95=float(np.mean(np.abs(delta[mask] - pred[mask]) <= width[mask] / 2)),
                        mean_width95=float(width[mask].mean()),
                    )
            key = f"{gas}:{horizon}"
            bundle["models"][key] = {
                "gas": gas, "horizon": horizon, "features": list(x.columns),
                "classifier": clf, "classifier_name": champion, "calibrator": calibrator, "regressor": reg,
                "gpr": gp, "scaler": scaler, "interval_factor": interval_factor,
                "threshold": GASES[gas][0], "decision_threshold": decision, "confirm": 2,
            }
            event_idx = indexes["test"]
            event_p = pd.Series(probabilities(event_idx), index=event_idx)
            report["forecast"][key] = {
                "classifiers": comparisons, "validation_classifiers": validation_scores, "selected_classifier": champion,
                "selected_calibrated": classify_metrics(y.hit.iloc[tec], probabilities(tec)),
                "decision_threshold": decision, "gpr_kernel": family, "gpr_train_rows": len(gptr),
                "forecast": details, "events": event_metrics(df.loc[event_idx], gas, event_p, decision, horizon),
            }
    print("Entrenando perfiles K-means e Isolation Forest", flush=True)
    px = profiles(df)
    valid = np.isfinite(px).all(axis=1)
    tr = sample(df.index[valid & masks["train"]], 30000)
    va = sample(df.index[valid & masks["validation"]], 2000)
    ca = sample(df.index[valid & masks["calibration"]], 5000)
    te = sample(df.index[valid & masks["test"]], 2000)
    scaler = StandardScaler().fit(px.loc[tr])
    xt, xv, xc, xe = [scaler.transform(px.loc[idx]) for idx in (tr, va, ca, te)]
    candidates = []
    for k in range(2, 7):
        km = KMeans(n_clusters=k, n_init=10, random_state=SEED).fit(xt)
        labels = km.predict(xv)
        score = float(silhouette_score(xv, labels)) if len(np.unique(labels)) > 1 else -1.0
        candidates.append((score, km))
    score, km = max(candidates, key=lambda item: item[0])
    distances = km.transform(xc)
    ca_labels = km.predict(xc)
    limits = [float(np.quantile(distances[ca_labels == c, c], .99)) if np.any(ca_labels == c) else float("inf") for c in range(km.n_clusters)]
    isolation = IsolationForest(n_estimators=150, contamination="auto", random_state=SEED, n_jobs=2).fit(xt)
    anomaly_limit = float(np.quantile(-isolation.score_samples(xc), .99))
    centers = scaler.inverse_transform(km.cluster_centers_)
    bundle["profiles"] = {"scaler": scaler, "kmeans": km, "distance_limits": limits,
                          "isolation": isolation, "anomaly_limit": anomaly_limit,
                          "features": list(px.columns), "centers": centers}
    report["profiles"] = {"k": km.n_clusters, "validation_silhouette": score,
                          "test_silhouette": float(silhouette_score(xe, km.predict(xe))),
                          "centers": [dict(zip(px.columns, center.tolist())) for center in centers],
                          "isolation_threshold": anomaly_limit, "anomaly_labels": "unavailable; no supervised accuracy claimed"}
    report["seconds"] = round(time.perf_counter() - started, 2)
    bundle["report"] = report
    args.output.parent.mkdir(parents=True, exist_ok=True)
    temporary = args.output.with_suffix(".tmp")
    joblib.dump(bundle, temporary, compress=3)
    temporary.replace(args.output)
    args.output.with_suffix(".report.json").write_text(json.dumps(report, indent=2, allow_nan=False), encoding="utf-8")
    print(f"Bundle: {args.output} · {report['seconds']} s", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", type=Path, default=ROOT / "servicios/minesafe-ai/data/history.csv")
    parser.add_argument("--output", type=Path, default=BASE / "artifacts/models.joblib")
    parser.add_argument("--horizons", nargs="+", type=int, choices=[5, 10, 15], default=[15])
    parser.add_argument("--train-rows", type=int, default=60000)
    parser.add_argument("--gpr-rows", type=int, default=500)
    args = parser.parse_args()
    with threadpool_limits(limits=2):
        train(args)


if __name__ == "__main__":
    main()
