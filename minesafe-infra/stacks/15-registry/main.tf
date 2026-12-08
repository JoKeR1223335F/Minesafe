locals {
  apps = ["shp-iot", "shp-api", "shp-data", "shp-ai", "shp-web", "shp-sim"]
}

# Un repositorio por Deployment. Etiquetas inmutables: cada version se sube con una etiqueta nueva.
resource "aws_ecr_repository" "apps" {
  for_each             = toset(local.apps)
  name                 = "${var.project}/${each.key}"
  image_tag_mutability = "IMMUTABLE"
  force_delete         = var.force_delete

  image_scanning_configuration {
    scan_on_push = true
  }

  encryption_configuration {
    encryption_type = "AES256"
  }
}

resource "aws_ecr_lifecycle_policy" "apps" {
  for_each   = aws_ecr_repository.apps
  repository = each.value.name
  policy = jsonencode({
    rules = [{
      rulePriority = 1
      description  = "Conservar las ultimas ${var.keep_last_images} imagenes"
      selection = {
        tagStatus   = "any"
        countType   = "imageCountMoreThan"
        countNumber = var.keep_last_images
      }
      action = { type = "expire" }
    }]
  })
}
