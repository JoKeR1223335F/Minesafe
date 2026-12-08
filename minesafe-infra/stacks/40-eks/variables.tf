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

variable "kubernetes_version" {
  type        = string
  default     = "1.33"
  description = "Verifica las versiones vigentes: aws eks describe-cluster-versions"
}

variable "node_instance_types" {
  type    = list(string)
  default = ["t3.large"]
}

variable "node_desired_size" {
  type    = number
  default = 2
}

variable "node_min_size" {
  type    = number
  default = 2
}

variable "node_max_size" {
  type    = number
  default = 4
}

variable "api_allowed_cidrs" {
  type        = list(string)
  default     = ["0.0.0.0/0"]
  description = "Quien puede llegar al API de Kubernetes. Restringelo a tu IP publica (x.x.x.x/32)."
}
