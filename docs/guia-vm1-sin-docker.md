# VM 1 sin Docker: los 2 microservicios con Node.js instalado (rama `vm1-sin-docker`)

Esta rama sirve para **comparar**: la VM 1 puede correr los mismos 2 microservicios de dos formas y se pasa
de una a otra con un comando. Así, si el docente pide ver el microservicio "en Node.js", se le enseña, y se
explica con hechos por qué el proyecto usa Docker.

| | Modo Docker (el de siempre) | Modo nativo (esta rama) |
|---|---|---|
| Microservicios | 2 contenedores construidos con el `Dockerfile` | 2 procesos `node dist/main.js` con **systemd** |
| Gateway | Contenedor `nginx:stable-alpine` | Nginx instalado con `apt` |
| Cómo llega Nginx al servicio | Por nombre de contenedor: `facturas-service:3001` | Por la misma máquina: `127.0.0.1:3001` |
| Variables | `.env` + bloque `environment` del compose | El **mismo** `.env` + líneas `Environment=` del servicio |
| Reinicio si se cae / al encender la VM | `restart: unless-stopped` | `Restart=always` + `systemctl enable` |
| Logs | `docker compose logs -f facturas-service` | `journalctl -u facturas-service -f` |

**Lo que no cambia nada:** el código de los microservicios, el frontend, Redis (VM 2) y PostgreSQL (VM 3).
Las conexiones a Redis y PostgreSQL salen desde la IP 192.168.56.10 en los dos modos, así que el firewall de
la VM 2 y la VM 3 y el `pg_hba.conf` sirven tal cual.

Los dos modos usan el **puerto 80**: nunca están encendidos a la vez. El modo elegido se mantiene al reiniciar la VM.

## Archivos (carpeta `backend/sin-docker/`)

| Archivo | Equivale en Docker a… | Qué hace |
|---|---|---|
| `instalar.sh` | `setup-docker.sh` | Instala Node.js (misma versión mayor que la imagen Docker) y Nginx, y crea los 2 servicios systemd. Se ejecuta una vez, con `sudo` |
| `compilar.sh` | Etapa `compilacion` del `Dockerfile` | `npm ci` + `npm run build` en los 2 servicios. Sin `sudo` |
| `facturas-service.service` · `detalle-facturas-service.service` | Bloques de servicio del `docker-compose.yml` | Usuario, carpeta, variables, comando y reinicio de cada microservicio |
| `nginx-sin-docker.conf` | `nginx.conf` | Las mismas rutas, hacia `127.0.0.1:3001` y `127.0.0.1:3002` |
| `cambiar-modo.sh` | `docker compose up -d` / `stop` | `nativo`, `docker` o `estado` |

## 1. Poner la VM 1 en esta rama

En la VM 1 (la rama solo **añade** archivos; el modo Docker sigue igual):

```bash
cd ~/lab
git fetch
git switch vm1-sin-docker
```

Para volver a la rama principal: `git switch main` (antes, deja la VM en modo Docker).

## 2. Instalar (una sola vez)

```bash
cd ~/lab/backend
sudo bash sin-docker/instalar.sh
```

Tarda unos minutos (descarga Node, Nginx y las dependencias de npm). Al terminar dice `Listo` y la VM **sigue en
modo Docker**. Durante la instalación de Nginx el gateway de Docker se para unos segundos (los dos querrían el 80).

## 3. Cambiar de modo

```bash
sudo bash sin-docker/cambiar-modo.sh nativo    # Node.js + Nginx instalados
sudo bash sin-docker/cambiar-modo.sh docker    # vuelta a los contenedores
sudo bash sin-docker/cambiar-modo.sh estado    # qué está corriendo y quién escucha en 80, 3001 y 3002
```

Al cambiar, el script hace `curl` a los 3 `/salud` y los muestra. En modo nativo, la franja del frontend dice
**"Entorno: VM1-sin-docker"** (en Docker dice "Entorno: VM1"): el frontend no se toca, sigue apuntando a
`http://192.168.56.10/api`.

## 4. Qué enseñar en modo nativo

```bash
systemctl status facturas-service --no-pager      # active (running), el PID y el comando: node dist/main.js
ps -o user,pid,cmd -C node                         # los 2 procesos node, con tu usuario (no root)
journalctl -u facturas-service -f                  # logs en vivo (Ctrl+C para salir)
sudo ss -tlnp | grep -E ':(80|3001|3002)\b'        # nginx en el 80 y node en el 3001 y el 3002
cat /etc/systemd/system/facturas-service.service   # la "receta" del servicio
```

**Prueba de reinicio automático** (lo que en Docker hace `restart: unless-stopped`):

```bash
sudo kill <PID de facturas-service>                # el PID de "systemctl status"
systemctl status facturas-service --no-pager       # a los 3 s vuelve a estar "active" con otro PID
```

**La diferencia de seguridad.** `ss` muestra que en modo nativo **node escucha en el 3001 y el 3002 de la VM**.
Desde Windows:

```powershell
Test-NetConnection 192.168.56.10 -Port 80      # True
Test-NetConnection 192.168.56.10 -Port 3001    # False: lo bloquea ufw
```

Da `False` solo porque el firewall (`ufw`) los bloquea. En modo Docker los puertos 3001 y 3002 **no existen** fuera
de la red interna de Docker: `ss` solo muestra el 80.

## 5. Actualizar el código en modo nativo

```bash
cd ~/lab && git pull
cd backend && bash sin-docker/compilar.sh                     # sin sudo
sudo systemctl restart facturas-service detalle-facturas-service
```

Si el `git pull` cambió una plantilla `sin-docker/*.service`, hay que volver a crear las unidades con
`sudo bash sin-docker/instalar.sh` (salta lo que ya está instalado) y después reiniciar los servicios. Ocurrió con
la funcionalidad 003: la unidad de `facturas-service` trae `DETALLE_FACTURAS_URL=http://127.0.0.1:3002` (la
dirección de `detalle-facturas-service`). Sin ella, `facturas-service` no arranca y `journalctl -u
facturas-service` dice "Falta la variable de entorno DETALLE_FACTURAS_URL".

(En modo Docker es un solo paso: `docker compose up -d --build`.)

## 6. Por qué el proyecto usa Docker (resumen para la exposición)

| | Docker | Node.js instalado |
|---|---|---|
| Versión de Node | Fijada en la imagen; la misma en el host y en la VM | La que se instaló en cada máquina |
| Reconstruir la VM 1 | Instalar Docker, `git clone`, `.env`, un comando | Instalar Node y Nginx, compilar, crear servicios systemd |
| Aislamiento | Cada servicio con sus archivos y dependencias | Comparten la máquina, el Node y el usuario |
| Puertos de los microservicios | No salen de la red interna de Docker | Abiertos en la VM; los protege solo `ufw` |
| Actualizar | `docker compose up -d --build` | `git pull`, compilar y reiniciar 2 servicios |
| Ver qué pasa por dentro | Una capa más (`docker compose logs`, `exec`) | Directo: `systemctl`, `journalctl`, `ps` |

Frase: *"Los dos modos ejecutan el mismo código Node.js. Docker añade una caja reproducible: la misma imagen corre
en cualquier máquina, cada microservicio queda aislado y solo el gateway queda expuesto. Sin Docker funciona igual,
pero cada pieza se instala y configura a mano y la seguridad depende del firewall."*

## Problemas frecuentes

| Síntoma | Causa | Solución |
|---|---|---|
| `instalar.sh` dice que falta `.env` | No existe `~/lab/backend/.env` | Es el mismo que usa Docker: `cp .env.example .env` y poner las claves |
| `/salud` "NO RESPONDE" en modo nativo | El servicio no arrancó | `journalctl -u facturas-service -n 50` (suele ser una variable mal escrita en `.env`) |
| `nginx: [emerg] bind() to 0.0.0.0:80 failed` | El gateway de Docker sigue encendido | Usar siempre `cambiar-modo.sh`, que para uno antes de arrancar el otro |
| Tras `git pull` no se ve el cambio | Falta compilar | `bash sin-docker/compilar.sh` y reiniciar los 2 servicios |
| `cambiar-modo.sh nativo` dice "Falta compilar" | No existe `dist/main.js` | `bash sin-docker/compilar.sh` (sin sudo) |
| Algo no arranca y hay un `.env` dentro de la carpeta de un servicio | El servicio también lee `.env` de su carpeta | En la VM no debe haber `.env` en `facturas-service/` ni `detalle-facturas-service/`, solo en `backend/` |
