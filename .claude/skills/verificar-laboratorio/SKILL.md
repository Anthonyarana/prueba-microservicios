---
name: verificar-laboratorio
description: Comprueba que el host y las 3 máquinas virtuales (backend, Redis, PostgreSQL) se comunican como exige la arquitectura, y diagnostica fallos de red, firewall o servicios. Usar cuando algo no conecta o antes de la demostración.
---

# Verificar el laboratorio

## 1. Ejecutar la verificación automática

```powershell
.\scripts\verificar.ps1 -Usuario <usuario>
```

Resultado esperado:

| Prueba | Esperado |
|---|---|
| Host → VM 1:80 (gateway) | abierto |
| Host → VM 1/2/3:22 (SSH) | abierto |
| Host → VM 2:6379 (Redis) | **cerrado** (firewall correcto) |
| Host → VM 3:5432 (PostgreSQL) | **cerrado** (firewall correcto) |
| VM 1 → VM 2:6379 y VM 3:5432 | `succeeded` |
| `/api/gateway/salud` | `estado: ok` |
| `/api/facturas/salud` y `/api/detalle-facturas/salud` | `entorno: VM1`, con `redis.ok` y `postgres.ok` en `true` (830 facturas, 2155 líneas) |

## 2. Diagnóstico por síntoma

| Síntoma | Revisar |
|---|---|
| No responde ninguna VM | Adaptador 2 de cada VM en **Host-Only**; `ip -br a` muestra la IP fija; `sudo netplan apply`. |
| VM 1:80 cerrado | `docker compose ps` en la VM 1 (deben estar gateway, facturas-service y detalle-facturas-service); `sudo ufw status` (regla 80 desde 192.168.56.0/24). |
| `/api/detalle-facturas/...` da 404 de Nginx | El gateway tiene el `nginx.conf` anterior: `docker compose up -d --force-recreate gateway` en `~/lab/backend`. |
| Una tarjeta de servicio en rojo y la otra en verde | Solo ese contenedor falla: `docker compose logs --tail=80 <servicio>`. |
| VM 1 no llega a Redis | En la VM 2: `systemctl status redis-server` (o `valkey-server`), `bind` incluye 192.168.56.11, `sudo ufw status` permite 6379 desde 192.168.56.10. |
| VM 1 no llega a Redis o PostgreSQL justo después de encender las VMs | En esa VM, `ss -tln \| grep -E '6379\|5432'`: si solo sale `127.0.0.1`, el servicio arrancó antes que la red. `sudo systemctl restart postgresql` (o `redis-server`) y comprobar que existe el drop-in `10-esperar-red.conf` (`systemctl show postgresql@18-main -p After` debe incluir `network-online.target`). |
| VM 1 no llega a PostgreSQL | En la VM 3: `listen_addresses`, línea en `pg_hba.conf` para 192.168.56.10/32, `sudo ufw status`, `systemctl status postgresql`. |
| `redis.ok: false` pero el puerto está abierto | Contraseña distinta entre `REDIS_URL` del `.env` y `requirepass`. |
| `postgres.ok: false` pero el puerto está abierto | Clave de `nw_lector` distinta en `DATABASE_URL`, falta la línea de `nw_lector` en `pg_hba.conf`, o Northwind no se cargó. |
| El navegador da error de CORS | `CORS_ORIGIN=http://localhost:5173` en el `.env` de la VM 1 y `exposedHeaders` en `main.ts`. |

## 3. Informe

Resume al usuario en una tabla qué pasó y qué no, y el siguiente paso concreto. No cambies configuración
de las VMs sin su confirmación.
