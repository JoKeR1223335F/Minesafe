param([int]$Port = 0)
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
if (-not (Test-Path ".venv\Scripts\python.exe")) {
    py -3.12 -m venv .venv
}
& .\.venv\Scripts\python.exe -m pip show psycopg-binary *> $null
if ($LASTEXITCODE -ne 0) {
    & .\.venv\Scripts\python.exe -m pip install -r requirements.txt
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}
Write-Host "Esperando TimescaleDB..."
& .\.venv\Scripts\python.exe -m minesafe_api.wait_database
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
if (-not (Test-Path "artifacts\models.joblib")) {
    Write-Host "No hay modelos entrenados; entrenando una vez con el histórico sintético..."
    & .\.venv\Scripts\python.exe -m minesafe_api.ml.train --horizons 5 10 15
    if ($LASTEXITCODE -ne 0) {
        Write-Warning "No se pudieron entrenar los modelos; la API arrancará sin inferencia."
    }
}
if ($Port -gt 0) { $env:MINESAFE_PORT = $Port }
& .\.venv\Scripts\python.exe -m minesafe_api
