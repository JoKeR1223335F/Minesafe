output "redis_endpoint" {
  value = aws_elasticache_replication_group.redis.primary_endpoint_address
}

output "redis_replication_group_id" {
  value = aws_elasticache_replication_group.redis.id
}
