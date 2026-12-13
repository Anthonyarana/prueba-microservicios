---
name: desplegar-vm1
description: Despliega los dos microservicios (facturas-service y detalle-facturas-service) y el gateway en la VM 1 (192.168.56.10) desde GitHub con git pull y Docker Compose, por SSH o por el MCP de SSH. Usar cuando se pida desplegar, subir o actualizar el backend en la máquina virtual.
---

# Desplegar en la VM 1 (desde GitHub)

## Antes de desplegar

1. Los dos servicios funcionan en el host contra `docker-host/` (Paso 5 de `PLAN.md` terminado).
2. En `backend/facturas-service` y en `backend/detalle-facturas-service`: `npm run build` y `npm test` sin errores.
3. Cambios confirmados y subidos: `git status` limpio y `git push` hecho. Confirma con el usuario antes de hacer `git push`.
4. En la VM 1 existe `~/lab/backend/.env`. Si falta, **no lo crees con valores inventados**: pide al usuario que lo cree
   desde `backend/.env.example`.
5. Desde la VM 1: `nc -zv 192.168.56.11 6379` y `nc -zv 192.168.56.12 5432` → `succeeded`.

## Desplegar (en la VM 1, por SSH o por el MCP de SSH)

Primera vez (si `~/lab` no existe): `git clone <url-del-repositorio> ~/lab`.

```bash
cd ~/lab && git pull
cd backend && docker compose up -d --build && docker compose ps
# Si el pull cambió nginx.conf (git diff --stat HEAD@{1} HEAD -- nginx.conf):
docker compose up -d --force-recreate gateway
```

- Di en qué VM y qué comando vas a ejecutar antes de hacerlo.
- La compilación de las dos imágenes tarda varios minutos y no muestra nada mientras tanto: lánzala en
  segundo plano y avisa al usuario de que es normal.
- El gateway monta `nginx.conf` como un solo archivo: tras un `git pull` sigue viendo la versión anterior
  (devuelve 404 en las rutas nuevas) hasta recrearlo.

## Después de desplegar

1. Los tres contenedores `running`: `gateway`, `facturas-service` y `detalle-facturas-service`.
2. Si alguno se reinicia: `docker compose logs --tail=80 <servicio>` y explica la causa
   (típico: variable faltante, clave de `nw_lector` o de Redis distinta, firewall de VM 2/VM 3).
3. Ejecuta la skill `verificar-laboratorio`.

## Nunca

- Borrar volúmenes, imágenes o datos sin confirmación.
- Mostrar el contenido del `.env` ni contraseñas.
- Subir `.env` a GitHub.
