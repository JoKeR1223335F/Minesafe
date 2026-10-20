data "aws_caller_identity" "current" {}
data "aws_region" "current" {}

locals {
  name = "${var.project}-${var.env}"
  rule = "${var.project}_${var.env}"
}

# ---------- Streams de Kinesis (separados: las alertas no compiten con la telemetria) ----------
resource "aws_kinesis_stream" "telemetry" {
  name             = "${local.name}-telemetry"
  retention_period = 24
  stream_mode_details {
    stream_mode = "ON_DEMAND"
  }
}

resource "aws_kinesis_stream" "alerts" {
  name             = "${local.name}-alerts"
  retention_period = 24
  stream_mode_details {
    stream_mode = "ON_DEMAND"
  }
}

# ---------- Rol que usa IoT Core para escribir en Kinesis ----------
data "aws_iam_policy_document" "iot_assume" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["iot.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "iot_rule" {
  name               = "${local.name}-iot-rule"
  assume_role_policy = data.aws_iam_policy_document.iot_assume.json
}

data "aws_iam_policy_document" "iot_rule" {
  statement {
    actions   = ["kinesis:PutRecord", "kinesis:PutRecords"]
    resources = [aws_kinesis_stream.telemetry.arn, aws_kinesis_stream.alerts.arn]
  }
}

resource "aws_iam_role_policy" "iot_rule" {
  name   = "put-kinesis"
  role   = aws_iam_role.iot_rule.id
  policy = data.aws_iam_policy_document.iot_rule.json
}

# ---------- Reglas: topic MQTT -> Kinesis ----------
resource "aws_iot_topic_rule" "telemetry" {
  name        = "${local.rule}_telemetry"
  enabled     = true
  sql         = "SELECT *, topic() AS mqtt_topic, timestamp() AS ingest_ts FROM 'shp/mina/+/+'"
  sql_version = "2016-03-23"
  kinesis {
    role_arn      = aws_iam_role.iot_rule.arn
    stream_name   = aws_kinesis_stream.telemetry.name
    partition_key = "$${topic(4)}"
  }
}

resource "aws_iot_topic_rule" "alerts" {
  name        = "${local.rule}_alerts"
  enabled     = true
  sql         = "SELECT *, topic() AS mqtt_topic, timestamp() AS ingest_ts FROM 'shp/mina/alerts'"
  sql_version = "2016-03-23"
  kinesis {
    role_arn      = aws_iam_role.iot_rule.arn
    stream_name   = aws_kinesis_stream.alerts.name
    partition_key = "$${newuuid()}"
  }
}

# ---------- Gateway del edge: thing + certificado + politica ----------
resource "aws_iot_thing" "edge" {
  name = var.edge_thing_name
}

resource "aws_iot_certificate" "edge" {
  active = true
}

data "aws_iam_policy_document" "iot_edge" {
  statement {
    actions   = ["iot:Connect"]
    resources = ["arn:aws:iot:${data.aws_region.current.name}:${data.aws_caller_identity.current.account_id}:client/$${iot:Connection.Thing.ThingName}"]
  }
  statement {
    actions   = ["iot:Publish"]
    resources = ["arn:aws:iot:${data.aws_region.current.name}:${data.aws_caller_identity.current.account_id}:topic/shp/mina/*"]
  }
  statement {
    actions   = ["iot:Subscribe"]
    resources = ["arn:aws:iot:${data.aws_region.current.name}:${data.aws_caller_identity.current.account_id}:topicfilter/shp/mina/cloud/*"]
  }
  statement {
    actions   = ["iot:Receive"]
    resources = ["arn:aws:iot:${data.aws_region.current.name}:${data.aws_caller_identity.current.account_id}:topic/shp/mina/cloud/*"]
  }
}

resource "aws_iot_policy" "edge" {
  name   = "${local.name}-edge"
  policy = data.aws_iam_policy_document.iot_edge.json
}

resource "aws_iot_policy_attachment" "edge" {
  policy = aws_iot_policy.edge.name
  target = aws_iot_certificate.edge.arn
}

resource "aws_iot_thing_principal_attachment" "edge" {
  thing     = aws_iot_thing.edge.name
  principal = aws_iot_certificate.edge.arn
}

data "aws_iot_endpoint" "data" {
  endpoint_type = "iot:Data-ATS"
}
