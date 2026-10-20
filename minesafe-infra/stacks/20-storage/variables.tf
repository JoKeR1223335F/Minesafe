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

variable "cool_after_days" {
  type    = number
  default = 30
}

variable "archive_after_days" {
  type    = number
  default = 365
}
