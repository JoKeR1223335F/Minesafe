output "datalake_bucket" {
  value = aws_s3_bucket.datalake.bucket
}

output "datalake_bucket_arn" {
  value = aws_s3_bucket.datalake.arn
}

output "efs_id" {
  value = aws_efs_file_system.shared.id
}

output "efs_models_access_point_id" {
  value = aws_efs_access_point.models.id
}
