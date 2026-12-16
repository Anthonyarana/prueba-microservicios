# backend/sin-docker: VM 1 sin Docker (solo en la rama `vm1-sin-docker`)

Modo alternativo de la VM 1 para **comparar con Docker**: los 2 microservicios como procesos `node dist/main.js`
gestionados por systemd y Nginx instalado con `apt`. Guía completa: `docs/guia-vm1-sin-docker.md`.

| Archivo | Qué hace |
|---|---|
| `instalar.sh` | Una vez, con `sudo`: Node.js (misma versión mayor que la imagen Docker), Nginx y servicios systemd |
| `compilar.sh` | Sin `sudo`: `npm ci` + `npm run build` en los 2 servicios (después de cada `git pull`) |
| `cambiar-modo.sh` | Con `sudo`: `nativo`, `docker` o `estado` |
| `facturas-service.service`, `detalle-facturas-service.service` | Plantillas systemd (`@USUARIO@`, `@BACKEND@`, `@NODE@`) |
| `nginx-sin-docker.conf` | Gateway hacia `127.0.0.1:3001` y `127.0.0.1:3002` |

## Reglas para Claude

- **El código de los microservicios no se toca** en esta rama: la comparación solo tiene sentido si es el mismo.
  Los cambios de código van a `main` y luego se traen aquí con `git merge main`.
- Los dos modos usan el puerto 80: nunca encender uno sin parar el otro (usar siempre `cambiar-modo.sh`).
- `instalar.sh` y `cambiar-modo.sh` necesitan `sudo`: los ejecuta el usuario (`ssh -t`), no Claude.
- Se usa el **mismo** `backend/.env` que Docker. No crear `.env` dentro de las carpetas de los servicios.
- `DETALLE_FACTURAS_URL` (`http://127.0.0.1:3002`) va en la plantilla `facturas-service.service`, no en `.env`:
  en Docker la dirección es otra. Si cambia una plantilla, el usuario vuelve a ejecutar `instalar.sh`.
- No abrir los puertos 3001 ni 3002 en `ufw`: solo 22 y 80.
