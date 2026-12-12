---
name: desplegar-vm1
description: Despliega facturas-service y el gateway en la VM 1 (192.168.56.10) desde GitHub con git pull y Docker Compose, por SSH o por el MCP de SSH. Usar cuando se pida desplegar, subir o actualizar el backend en la máquina virtual.
---

# Desplegar en la VM 1 (desde GitHub)

## Antes de desplegar

1. El servicio funciona en el host contra `docker-host/` (Paso 5 de `PLAN.md` terminado).
2. En `backend/facturas-service`: `npm run build` y `npm test` sin errores.
3. Cambios confirmados y subidos: `git status` limpio y `git push` hecho. Confirma con el usuario antes de hacer `git push`.
4. En la VM 1 existe `~/lab/backend/.env`. Si falta, **no lo crees con valores inventados**: pide al usuario que lo cree
   desde `backend/.env.example`.
5. Desde la VM 1: `nc -zv 192.168.56.11 6379` y `nc -zv 192.168.56.12 5432` → `succeeded`.

## Desplegar (en la VM 1, por SSH o por el MCP de SSH)

Primera vez (si `~/lab` no existe): `git clone <url-del-repositorio> ~/lab`.

```bash
cd ~/lab && git pull
cd backend && docker compose up -d --build && docker compose ps
```

Di en qué VM y qué comando vas a ejecutar antes de hacerlo.

## Después de desplegar

1. Ambos contenedores `running`.
2. Si alguno se reinicia: `docker compose logs --tail=80 facturas-service` y explica la causa
   (típico: variable faltante, clave de `nw_lector` o de Redis distinta, firewall de VM 2/VM 3).
3. Ejecuta la skill `verificar-laboratorio`.

## Nunca

- Borrar volúmenes, imágenes o datos sin confirmación.
- Mostrar el contenido del `.env` ni contraseñas.
- Subir `.env` a GitHub.
