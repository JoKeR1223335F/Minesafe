variable "region" {
  type    = string
  default = "us-east-1"
}

variable "project" {
  type    = string
  default = "minesafe"
}

variable "env" {
  type    = string
  default = "dev"
}

variable "node_type" {
  type    = string
  default = "cache.t4g.micro"
}

variable "num_cache_clusters" {
  type        = number
  default     = 1
  description = "1 = sin replica (barato). 2 = replica + failover automatico."
}
