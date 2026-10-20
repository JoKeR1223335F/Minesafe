output "repository_urls" {
  value = { for k, r in aws_ecr_repository.apps : k => r.repository_url }
}

output "registry" {
  value = split("/", values(aws_ecr_repository.apps)[0].repository_url)[0]
}
