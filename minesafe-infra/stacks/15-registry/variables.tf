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

variable "keep_last_images" {
  type    = number
  default = 10
}

variable "force_delete" {
  type        = bool
  default     = true
  description = "Permite destruir repositorios que aun tienen imagenes (util en el curso)."
}
