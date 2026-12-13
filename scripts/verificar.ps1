<#
.SYNOPSIS
  Comprueba que el host y las 3 VMs se comunican como exige la arquitectura.
.EXAMPLE
  .\scripts\verificar.ps1 -Usuario estudiante
#>
# Parámetros: usuario de SSH de las VMs (obligatorio) e IPs (con valores por defecto de la red Host-Only).
param(
  [Parameter(Mandatory = $true)][string]$Usuario,
  [string]$IpVm1 = "192.168.56.10",
  [string]$IpVm2 = "192.168.56.11",
  [string]$IpVm3 = "192.168.56.12"
)

# Prueba si un puerto TCP responde y lo compara con lo esperado:
# $esperado = $true  → debe estar abierto (gateway, SSH)
# $esperado = $false → debe estar CERRADO desde el host (Redis, PostgreSQL: solo la VM 1 puede entrar)
function Probar($descripcion, $ip, $puerto, $esperado) {
  # Test-NetConnection intenta abrir la conexión TCP; TcpTestSucceeded es true si respondió.
  $ok = (Test-NetConnection -ComputerName $ip -Port $puerto -WarningAction SilentlyContinue).TcpTestSucceeded
  $estado = if ($ok -eq $esperado) { "OK " } else { "MAL" }
  $texto = if ($ok) { "abierto" } else { "cerrado" }
  # Imprime una línea alineada: [OK ] o [MAL], descripción, IP:puerto y abierto/cerrado.
  Write-Host ("[{0}] {1,-45} {2}:{3} {4}" -f $estado, $descripcion, $ip, $puerto, $texto)
}

# 1) Puertos vistos desde Windows.
Write-Host "== Desde el host =="
Probar "Host -> VM1 gateway (debe estar abierto)" $IpVm1 80 $true
Probar "Host -> VM1 SSH"                          $IpVm1 22 $true
Probar "Host -> VM2 SSH"                          $IpVm2 22 $true
Probar "Host -> VM3 SSH"                          $IpVm3 22 $true
Probar "Host -> VM2 Redis (debe estar CERRADO)"   $IpVm2 6379 $false
Probar "Host -> VM3 Postgres (debe estar CERRADO)" $IpVm3 5432 $false

Write-Host ""
# 2) Desde dentro de la VM 1 (por SSH): nc comprueba que SÍ llega a Redis y a PostgreSQL.
Write-Host "== Desde la VM 1 hacia Redis y PostgreSQL =="
ssh "${Usuario}@${IpVm1}" "nc -zv -w 3 $IpVm2 6379; nc -zv -w 3 $IpVm3 5432"

Write-Host ""
# 3) Endpoints de salud a través del gateway: si responden, todo el camino funciona.
Write-Host "== Salud de los servicios (a través del gateway) =="
foreach ($ruta in @("gateway/salud", "facturas/salud", "detalle-facturas/salud")) {
  try {
    # Petición HTTP GET con 5 s de límite; la respuesta JSON se muestra formateada.
    $r = Invoke-RestMethod -Uri "http://$IpVm1/api/$ruta" -TimeoutSec 5
    Write-Host "[OK ] /api/$ruta"
    $r | ConvertTo-Json -Depth 5 | Write-Host
  } catch {
    Write-Host "[MAL] /api/$ruta -> $($_.Exception.Message)"
  }
}
