"""Situaciones observadas durante la inferencia automática."""


def detected_situations(result, device):
    if result["status"] != "ready":
        return {}

    profile = result["profile"]
    predictions = result["predictions"]
    base = {
        "deviceId": result["deviceId"], "zoneId": result["zoneId"], "source": device.get("source"),
        "modelVersion": result["modelVersion"], "sampleAt": predictions[0]["updatedAt"],
        "syntheticTraining": predictions[0]["syntheticTraining"],
    }
    reports = {}
    for prediction in predictions:
        if not prediction["currentlySafe"]:
            kind = "threshold_exceeded"
            algorithm = "Umbral del modelo"
        elif prediction["confirmed"]:
            kind = "forecast_crossing"
            algorithm = prediction["classifier"]
        else:
            continue
        gas = prediction["gas"]
        reports[f"{kind}:{gas}"] = {
            **base, "kind": kind, "algorithm": algorithm, "prediction": prediction, "profile": None,
        }
    for kind, flag, algorithm in (
        ("anomaly", "anomaly", "Isolation Forest"),
        ("out_of_profile", "outOfProfile", "K-means"),
    ):
        if profile[flag]:
            reports[kind] = {**base, "kind": kind, "algorithm": algorithm, "prediction": None, "profile": profile}
    return reports
