output "alb_dns_name" {
  value = aws_lb.public.dns_name
}

output "alb_arn_suffix" {
  value = aws_lb.public.arn_suffix
}

output "api_invoke_url" {
  value = aws_api_gateway_stage.main.invoke_url
}

output "api_key_value" {
  value     = aws_api_gateway_api_key.main.value
  sensitive = true
}
