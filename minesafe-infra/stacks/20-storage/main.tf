data "aws_caller_identity" "current" {}

data "terraform_remote_state" "network" {
  backend = "s3"
  config = {
    bucket = "${var.project}-tfstate-${data.aws_caller_identity.current.account_id}"
    key    = "10-network.tfstate"
    region = var.region
  }
}

locals {
  name = "${var.project}-${var.env}"
  net  = data.terraform_remote_state.network.outputs
}

# ---------- S3: data lake con clases Hot / Cool / Archive ----------
resource "aws_s3_bucket" "datalake" {
  bucket = "${local.name}-datalake-${data.aws_caller_identity.current.account_id}"
}

resource "aws_s3_bucket_versioning" "datalake" {
  bucket = aws_s3_bucket.datalake.id
  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "datalake" {
  bucket = aws_s3_bucket.datalake.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_public_access_block" "datalake" {
  bucket                  = aws_s3_bucket.datalake.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_lifecycle_configuration" "datalake" {
  bucket = aws_s3_bucket.datalake.id

  rule {
    id     = "telemetry-hot-cool-archive"
    status = "Enabled"
    filter {
      prefix = "telemetry/"
    }
    transition {
      days          = var.cool_after_days
      storage_class = "STANDARD_IA"
    }
    transition {
      days          = var.archive_after_days
      storage_class = "GLACIER"
    }
  }

  rule {
    id     = "cleanup"
    status = "Enabled"
    filter {}
    abort_incomplete_multipart_upload {
      days_after_initiation = 7
    }
    noncurrent_version_expiration {
      noncurrent_days = 90
    }
  }

  depends_on = [aws_s3_bucket_versioning.datalake]
}

# ---------- EFS: archivos compartidos entre pods (modelos de IA) ----------
resource "aws_security_group" "efs" {
  name        = "${local.name}-efs"
  description = "NFS desde la VPC"
  vpc_id      = local.net.vpc_id
  ingress {
    from_port   = 2049
    to_port     = 2049
    protocol    = "tcp"
    cidr_blocks = [local.net.vpc_cidr]
  }
  tags = { Name = "${local.name}-efs" }
}

resource "aws_efs_file_system" "shared" {
  encrypted        = true
  performance_mode = "generalPurpose"
  throughput_mode  = "elastic"
  tags             = { Name = "${local.name}-efs" }
}

resource "aws_efs_mount_target" "shared" {
  count           = length(local.net.data_subnet_ids)
  file_system_id  = aws_efs_file_system.shared.id
  subnet_id       = local.net.data_subnet_ids[count.index]
  security_groups = [aws_security_group.efs.id]
}

resource "aws_efs_access_point" "models" {
  file_system_id = aws_efs_file_system.shared.id
  posix_user {
    uid = 1000
    gid = 1000
  }
  root_directory {
    path = "/models"
    creation_info {
      owner_uid   = 1000
      owner_gid   = 1000
      permissions = "0755"
    }
  }
  tags = { Name = "${local.name}-models" }
}
