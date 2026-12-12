<#
.SYNOPSIS
  Comprueba que el host y las 3 VMs se comunican como exige la arquitectura.
.EXAMPLE
  .\scripts\verificar.ps1 -Usuario estudiante
#>
param(
  [Parameter(Mandatory = $true)][string]$Usuario,
  [string]$IpVm1 = "192.168.56.10",
  [string]$IpVm2 = "192.168.56.11",
  [string]$IpVm3 = "192.168.56.12"
)

function Probar($descripcion, $ip, $puerto, $esperado) {
  $ok = (Test-NetConnection -ComputerName $ip -Port $puerto -WarningAction SilentlyContinue).TcpTestSucceeded
  $estado = if ($ok -eq $esperado) { "OK " } else { "MAL" }
  $texto = if ($ok) { "abierto" } else { "cerrado" }
  Write-Host ("[{0}] {1,-45} {2}:{3} {4}" -f $estado, $descripcion, $ip, $puerto, $texto)
}

Write-Host "== Desde el host =="
Probar "Host -> VM1 gateway (debe estar abierto)" $IpVm1 80 $true
Probar "Host -> VM1 SSH"                          $IpVm1 22 $true
Probar "Host -> VM2 SSH"                          $IpVm2 22 $true
Probar "Host -> VM3 SSH"                          $IpVm3 22 $true
Probar "Host -> VM2 Redis (debe estar CERRADO)"   $IpVm2 6379 $false
Probar "Host -> VM3 Postgres (debe estar CERRADO)" $IpVm3 5432 $false

Write-Host ""
Write-Host "== Desde la VM 1 hacia Redis y PostgreSQL =="
ssh "${Usuario}@${IpVm1}" "nc -zv -w 3 $IpVm2 6379; nc -zv -w 3 $IpVm3 5432"

Write-Host ""
Write-Host "== Salud de los servicios (a través del gateway) =="
foreach ($ruta in @("gateway/salud", "facturas/salud")) {
  try {
    $r = Invoke-RestMethod -Uri "http://$IpVm1/api/$ruta" -TimeoutSec 5
    Write-Host "[OK ] /api/$ruta"
    $r | ConvertTo-Json -Depth 5 | Write-Host
  } catch {
    Write-Host "[MAL] /api/$ruta -> $($_.Exception.Message)"
  }
}
