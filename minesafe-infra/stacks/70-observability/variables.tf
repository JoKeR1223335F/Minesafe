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

variable "log_retention_days" {
  type    = number
  default = 30
}

variable "alert_email" {
  type        = string
  default     = ""
  description = "Correo para las alarmas (vacio = sin suscripcion)."
}
