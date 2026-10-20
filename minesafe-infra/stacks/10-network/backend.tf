# Configuracion parcial: bucket, key y region las pasa scripts/tf.sh
terraform {
  backend "s3" {
    encrypt      = true
    use_lockfile = true
  }
}
