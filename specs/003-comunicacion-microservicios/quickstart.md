# Guía de validación rápida: comunicación entre los dos microservicios

Escenarios que demuestran que la funcionalidad cumple la especificación. En el host, comandos en PowerShell desde la
raíz del repositorio; en la VM 1, por SSH (`ssh vboxuser@192.168.56.10`). El contrato está en
[contracts/api-facturas-completa.md](contracts/api-facturas-completa.md) y la forma de los datos en
[data-model.md](data-model.md).

## Requisitos previos

| Qué | Comprobar |
|---|---|
| Node.js 24 LTS | `node -v` |
| `docker-host` encendido (Redis y PostgreSQL/Northwind) | `docker compose -f docker-host/docker-compose.yml ps` |
| `.env` de los dos servicios creados | `backend/facturas-service/.env` con `DETALLE_FACTURAS_URL=http://localhost:3002` |

## A. Pruebas automáticas

```powershell
cd backend/facturas-service; npm run build; npm test
cd ../detalle-facturas-service; npm run build; npm test
cd ../../frontend; npm run build
```

Resultado esperado: todo compila y pasan todas las suites, incluidas las nuevas de `detalle-cliente` y los casos
de la factura completa en `facturas.e2e`.

## B. En el host (los dos servicios con `npm run start:dev`)

| # | Acción | Resultado esperado |
|---|---|---|
| B1 | `curl.exe -i http://localhost:3001/api/facturas/10248` | 200; `cabecera` de VINET; `lineas.disponible: true`, 3 líneas, `totalLineas` 440; `llamada.estado` 200; cabeceras `X-Origen-Lineas` y `X-Tiempo-Llamada-Ms` |
| B2 | En la consola de `facturas-service` | Una línea `GET /api/detalle-facturas/10248 → 200 en N ms` |
| B3 | Repetir B1 antes de 60 s | `X-Origen-Dato: redis` y `lineas.origen: redis` |
| B4 | `curl.exe -i http://localhost:3001/api/facturas/99999` | 404 "Factura no encontrada" y **ninguna** línea de llamada en la consola |
| B5 | `/api/facturas/abc` | 400 y ninguna llamada |
| B6 | Parar `detalle-facturas-service` (Ctrl+C) y repetir B1 | **200**, `lineas.disponible: false`, `motivo: inaccesible`, `llamada.estado: null`; aviso en la consola |
| B7 | Con el detalle parado: `curl.exe http://localhost:3001/api/facturas?pagina=1` | El listado responde igual que siempre |
| B8 | `curl.exe http://localhost:3001/api/facturas/salud` con el detalle parado y encendido | `detalle.ok` false / true; el resto igual |
| B9 | Abrir la factura 10248 en el navegador (`npm run dev` en `frontend/`) | Una sola petición en la pestaña Red; insignias Cabecera, Líneas y Llamada interna |
| B10 | Con el detalle parado, abrir la factura | Cabecera visible; aviso "El servicio de detalle no responde…" con "Reintentar"; al encender el detalle y pulsar Reintentar, aparecen las líneas |
| B11 | Franja de estado con el detalle parado | Tarjeta "Detalle" en rojo; "Facturas" en verde con su línea "→ Detalle (interna) · sin respuesta" en rojo |
| B12 | Parar `facturas-service` y pedir `curl.exe http://localhost:3002/api/detalle-facturas/10248` | El detalle responde normal (no depende de facturas) |

## C. En la VM 1 (modo sin Docker)

Requisito: `git pull` en `~/lab`, `bash ~/lab/backend/sin-docker/compilar.sh` (sin `sudo`) y
`sudo bash ~/lab/backend/sin-docker/instalar.sh`, que vuelve a crear las unidades systemd (la de facturas trae
`DETALLE_FACTURAS_URL=http://127.0.0.1:3002`). Luego `sudo systemctl restart facturas-service detalle-facturas-service`.

| # | En la VM 1 | Mientras, en el host | Resultado esperado |
|---|---|---|---|
| C1 | `sudo tail -f /var/log/nginx/access.log` | Abrir la factura 11077 | **Una** línea `GET /api/facturas/11077` (antes eran dos) |
| C2 | `journalctl -u facturas-service -f` | Abrir la factura 11077 | `GET /api/detalle-facturas/11077 → 200 en N ms` |
| C3 | `sudo tcpdump -i lo -n 'tcp port 3001 or tcp port 3002'` | Abrir la factura 11077 | Nginx (puerto alto) → 3001 y, después, otro puerto alto → 3002 (la llamada de facturas) |
| C4 | `sudo ss -tnp \| grep 3002` justo después de C3 | — | Una conexión `ESTAB` de `127.0.0.1:<puerto alto>` a `127.0.0.1:3002` cuyo PID es el de `facturas-service` (`systemctl show -p MainPID facturas-service`) |
| C5 | En la VM 2: `redis-cli --askpass`, `MONITOR` | Abrir una factura no vista en 60 s | `get fact:cab:N`, `set fact:cab:N`, y **después** `get detfact:item:N`, `set detfact:item:N` (en cadena) |
| C6 | `sudo systemctl stop detalle-facturas-service` y repetir C2–C3 | Abrir una factura | La factura sale con el aviso; en el log, `→ inaccesible`; en `tcpdump`, el `[S]` hacia 3002 se contesta con `[R.]` |
| C7 | `sudo kill -STOP $(systemctl show -p MainPID --value detalle-facturas-service)` | Abrir una factura | Tarda unos 2 s y sale con el aviso "tardó más de 2000 ms"; en el log, `→ tiempo agotado`. Después: `sudo kill -CONT …` |
| C8 | `sudo systemctl stop facturas-service` | `curl.exe http://192.168.56.10/api/detalle-facturas/11077` | El detalle responde 200: no depende de facturas. La página da "No se pudo conectar" |
| C9 | Volver a arrancar todo: `sudo systemctl start facturas-service detalle-facturas-service` | Recargar | Todo en verde |

Nota: el `fetch` de Node reutiliza la conexión hacia 3002 unos 4 s; si se abren varias facturas seguidas, en
`tcpdump` el `[S]` aparece solo en la primera.

## D. En la VM 1 (modo Docker)

Igual que C, cambiando:
- `journalctl -u facturas-service -f` → `docker compose logs -f facturas-service` (en `~/lab/backend`).
- `tcpdump -i lo` → `sudo tcpdump -i any -n 'tcp port 3002'` (la llamada viaja por la red interna de Docker).
- `systemctl stop detalle-facturas-service` → `docker compose stop detalle-facturas-service`.

## E. Comprobaciones en el código

```bash
cd ~/lab/backend
grep -rn "fetch(" facturas-service/src            # 2 resultados, los dos en detalle-cliente.service.ts (líneas y salud)
grep -rn -E "3001|/api/facturas|fetch\(" detalle-facturas-service/src   # vacío: el detalle no llama a nadie
grep -rn -E "192\.168|127\.0\.0\.1|localhost" facturas-service/src     # vacío: la dirección viene de la variable
```
