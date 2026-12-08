output "iot_endpoint" {
  value = data.aws_iot_endpoint.data.endpoint_address
}

output "telemetry_stream_name" {
  value = aws_kinesis_stream.telemetry.name
}

output "alerts_stream_name" {
  value = aws_kinesis_stream.alerts.name
}

output "edge_thing_name" {
  value = aws_iot_thing.edge.name
}

# El certificado y la llave privada quedan en el estado remoto (cifrado). Extraelos asi:
#   terraform output -raw edge_certificate_pem > edge.pem
output "edge_certificate_pem" {
  value     = aws_iot_certificate.edge.certificate_pem
  sensitive = true
}

output "edge_private_key" {
  value     = aws_iot_certificate.edge.private_key
  sensitive = true
}
