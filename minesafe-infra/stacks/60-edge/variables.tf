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

variable "waf_rate_limit" {
  type        = number
  default     = 2000
  description = "Peticiones por IP en 5 minutos antes de bloquear."
}

variable "web_health_path" {
  type    = string
  default = "/"
}

variable "api_health_path" {
  type    = string
  default = "/"
}
