# Guía: las 3 máquinas virtuales con Ubuntu Desktop

Esta guía lleva el proyecto a 3 VMs con **Ubuntu Desktop** (con interfaz gráfica) en VirtualBox y las
comunica entre sí. Es el procedimiento que se probó en el laboratorio (Ubuntu 26.04.1 LTS, VirtualBox 7.2).
Al final está el **plan para pedírselo a una IA** (Claude Code) para que lo haga contigo.

Si quieres Redis y PostgreSQL en **Ubuntu Server** (sin interfaz gráfica, menos memoria), usa
[guia-vms-servidor.md](guia-vms-servidor.md).

Cuando todo esté instalado, el guion para enseñarlo funcionando está en
[demostracion-desktop.md](demostracion-desktop.md).

## 1. Qué vas a tener al final

```
Host Windows (frontend, 192.168.56.1)
   │  HTTP :80
   ▼
VM 1 vm-backend  192.168.56.10   Nginx (gateway) + facturas-service + detalle-facturas-service en Docker
   │  :6379                 │  :5432
   ▼                        ▼
VM 2 vm-redis  192.168.56.11     VM 3 vm-postgres  192.168.56.12
Redis (caché)                    PostgreSQL + Northwind
```

| VM en VirtualBox | Nombre (hostname) | IP fija | Carpeta del repo que usa | Puertos abiertos |
|---|---|---|---|---|
| `microservicio` | `vm-backend` | 192.168.56.10 | `backend/` | 22 y 80 desde la red 192.168.56.0/24 |
| `redis` | `vm-redis` | 192.168.56.11 | `redis/` | 22 desde la red; **6379 solo desde la VM 1** |
| `postgresql` | `vm-postgres` | 192.168.56.12 | `postgres/` | 22 desde la red; **5432 solo desde la VM 1** |

Cada VM hace `git clone` del **mismo repositorio** y usa solo su carpeta. Las contraseñas no están en el
repositorio: se escriben a mano en cada VM.

## 2. Antes de empezar (en el host Windows)

1. **Red Host-Only de VirtualBox**: Archivo → Herramientas → Administrador de red → pestaña
   "Redes solo anfitrión". Debe existir una con IP `192.168.56.1`, máscara `255.255.255.0`.
2. **Cada VM con 2 adaptadores** (con la VM **apagada del todo**; si está "Guardada" no deja cambiar la red):
   - Adaptador 1: **NAT** (para que la VM tenga internet).
   - Adaptador 2: **Adaptador solo anfitrión** → "VirtualBox Host-Only Ethernet Adapter" (para hablar con
     las otras VMs y con el host).

   Lo mismo desde PowerShell (con la VM apagada):
   ```powershell
   & "$env:ProgramFiles\Oracle\VirtualBox\VBoxManage.exe" modifyvm "redis" --nic2 hostonly --hostonlyadapter2 "VirtualBox Host-Only Ethernet Adapter" --cableconnected2 on
   ```
3. **Memoria**: Ubuntu Desktop usa unos 2 GB solo con el escritorio. Con 3 VMs de 3–4 GB cada una, cierra
   Docker Desktop y programas pesados en Windows.
4. **Clave SSH del host** (una sola vez, en PowerShell; Enter a las 3 preguntas):
   ```powershell
   ssh-keygen -t ed25519
   ```
   Ejecútalo **una sola vez**. Si lo repites y respondes `y` a "Overwrite", la clave cambia y hay que volver a
   copiarla a todas las VMs.

## 3. Orden: VM 3 → VM 2 → VM 1

La VM 1 necesita que Redis y PostgreSQL ya respondan, por eso va al final. Los pasos son los mismos en las
3 VMs; solo cambian la carpeta, la IP y el nombre:

| | VM 3 | VM 2 | VM 1 |
|---|---|---|---|
| Carpeta | `postgres` | `redis` | `backend` |
| IP fija | `.12` | `.11` | `.10` |
| Nombre | `vm-postgres` | `vm-redis` | `vm-backend` |
| Script | `setup-postgres.sh` | `setup-redis.sh` | `setup-docker.sh` |

En los comandos de abajo cambia `anthony` por tu usuario de Ubuntu.

### Paso A. En la consola de la VM (comandos escritos a mano)

```bash
sudo apt install -y openssh-server   # instala el servidor SSH para entrar desde Windows
ip -br a                             # muestra las interfaces de red
```

Verás `enp0s3` con `10.0.2.15` (NAT) y `enp0s8` con una IP automática tipo `192.168.56.101`
(Host-Only). Apunta esa IP temporal: el resto se hace **desde PowerShell en Windows**, donde sí puedes pegar.

### Paso B. Copiar la clave SSH (PowerShell en Windows)

Cambia `192.168.56.101` por la IP temporal del paso A. Pide `yes` a la huella y la contraseña de Ubuntu.

```powershell
# 1) Copia el archivo de la clave pública a la VM, byte por byte
scp $env:USERPROFILE\.ssh\id_ed25519.pub anthony@192.168.56.101:/tmp/clave.pub
```
```powershell
# 2) La instala como clave autorizada y muestra su huella para comprobarla
ssh anthony@192.168.56.101 "mkdir -p ~/.ssh && chmod 700 ~/.ssh && cat /tmp/clave.pub > ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys && rm /tmp/clave.pub && ssh-keygen -lf ~/.ssh/authorized_keys"
```

La huella que muestra debe ser la misma que da `ssh-keygen -lf $env:USERPROFILE\.ssh\id_ed25519.pub` en Windows.

### Paso C. Repositorio, IP fija y nombre (PowerShell en Windows)

Ejemplo para la **VM 3** (`postgres`, `.12`, `vm-postgres`). Para las otras cambia las 2 partes marcadas.

```powershell
ssh -t anthony@192.168.56.101 "sudo apt install -y git && git clone https://github.com/Anthonyarana/prueba-microservicios.git ~/lab && sudo cp ~/lab/postgres/netplan-60-hostonly.yaml /etc/netplan/60-hostonly.yaml && sudo sed -i '/version: 2/a\  renderer: NetworkManager' /etc/netplan/60-hostonly.yaml && sudo chmod 600 /etc/netplan/60-hostonly.yaml && sudo hostnamectl set-hostname vm-postgres && sudo netplan apply"
```

- Carpeta: `~/lab/postgres/…` → `~/lab/redis/…` o `~/lab/backend/…`.
- Nombre: `vm-postgres` → `vm-redis` o `vm-backend`.

Qué hace cada parte:

| Parte | Para qué |
|---|---|
| `apt install -y git` + `git clone … ~/lab` | Descarga el proyecto en `/home/<usuario>/lab` |
| `cp …netplan-60-hostonly.yaml /etc/netplan/` | Pone la IP fija de esa VM en el adaptador `enp0s8` |
| `sed … renderer: NetworkManager` | **Obligatorio en Ubuntu Desktop**: que netplan entregue la configuración a NetworkManager (ver errores comunes) |
| `chmod 600` | netplan exige que solo root pueda leer el archivo |
| `hostnamectl set-hostname …` | Nombre propio para distinguir las VMs (por defecto todas se llaman igual) |
| `netplan apply` | Aplica la IP fija |

Al final **la ventana se queda quieta**: la VM cambió de IP y la conexión se perdió. Es lo esperado. Cierra la
ventana y borra la huella de la IP temporal (el DHCP puede dársela a otra VM):

```powershell
ssh-keygen -R 192.168.56.101
```

Comprueba que responde en la IP fija: `ping 192.168.56.12`.

### Paso D. Script de instalación de cada VM (PowerShell en Windows)

**VM 3, PostgreSQL + Northwind:**
```powershell
ssh -t anthony@192.168.56.12 "cd ~/lab/postgres && sudo bash setup-postgres.sh"
```
Pide la contraseña de `sudo` y una **contraseña para `nw_lector`** (solo letras y números, 12 o más). Debe
terminar con `830 | 2155` (facturas y líneas) y el firewall con 22 desde la red y 5432 solo desde `.10`.

**VM 2, Redis:**
```powershell
ssh -t anthony@192.168.56.11 "cd ~/lab/redis && sudo bash setup-redis.sh"
```
Pide una **contraseña para Redis** (mismas reglas). Firewall: 22 desde la red y 6379 solo desde `.10`.

**VM 1, Docker + gateway + los 2 microservicios:**
```powershell
ssh -t anthony@192.168.56.10 "cd ~/lab/backend && sudo bash setup-docker.sh"
```
Instala Docker Engine y abre 22 y 80. Después crea el `.env` con las 2 contraseñas anteriores (lo usan los
dos microservicios):
```powershell
ssh -t anthony@192.168.56.10 "cd ~/lab/backend && cp -n .env.example .env && nano .env"
```
Reemplaza `CAMBIAR_LECTOR` y `CAMBIAR_REDIS`. En nano: **Ctrl+O**, **Enter** para guardar y **Ctrl+X** para salir.
Por último:
```powershell
ssh anthony@192.168.56.10 "cd ~/lab/backend && chmod 600 .env && docker compose up -d --build"
```
La primera compilación de las dos imágenes tarda varios minutos y no muestra nada mientras tanto: es normal.

**Actualizar la VM 1** cuando hay cambios en GitHub:
```powershell
ssh anthony@192.168.56.10 "cd ~/lab && git pull && cd backend && docker compose up -d --build"
```
Si el cambio tocó `nginx.conf`, recrea también el gateway. Ese contenedor monta el archivo y, tras el
`git pull`, sigue viendo la versión anterior: las rutas nuevas darían 404.
```powershell
ssh anthony@192.168.56.10 "cd ~/lab/backend && docker compose up -d --force-recreate gateway"
```

## 4. Comprobaciones

```powershell
# Desde la VM 1 hacia las otras dos (deben decir "succeeded")
ssh anthony@192.168.56.10 "nc -zv 192.168.56.11 6379; nc -zv 192.168.56.12 5432"
```
```powershell
# Salud de los 2 microservicios a través del gateway: entorno VM1, redis.ok y postgres.ok en true
curl.exe http://192.168.56.10/api/facturas/salud
curl.exe http://192.168.56.10/api/detalle-facturas/salud
```
```powershell
# Desde Windows, Redis y PostgreSQL deben estar CERRADOS (TcpTestSucceeded : False)
Test-NetConnection 192.168.56.11 -Port 6379
Test-NetConnection 192.168.56.12 -Port 5432
```

Frontend: en `frontend/.env.local` pon `VITE_API_FACTURAS_URL=http://192.168.56.10/api` y
`VITE_API_DETALLE_URL=http://192.168.56.10/api` (las dos al gateway) y reinicia `npm run dev`.
La franja de estado debe mostrar las 5 tarjetas en verde (Host, Facturas, Detalle, Redis y PostgreSQL) con sus IPs.

## 5. Dónde está cada cosa dentro de las VMs

| VM | Qué mirar | Comando |
|---|---|---|
| Todas | Proyecto clonado | `ls ~/lab` |
| VM 1 | Contenedores (gateway, facturas-service y detalle-facturas-service) | `cd ~/lab/backend && docker compose ps` |
| VM 1 | Logs de un microservicio | `cd ~/lab/backend && docker compose logs -f facturas-service` (o `detalle-facturas-service`) |
| VM 2 | Estado de Redis | `systemctl status redis-server` |
| VM 2 | Claves de la caché | `redis-cli` → `AUTH <clave>` → `SCAN 0 MATCH fact:*` y `SCAN 0 MATCH detfact:*` |
| VM 3 | Estado de PostgreSQL | `systemctl status postgresql` |
| VM 3 | Datos | `sudo -u postgres psql -d northwind -c "SELECT count(*) FROM orders;"` |

**Docker en la VM 1 no tiene ventana ni icono**: es Docker Engine, que se usa desde la terminal (no es Docker
Desktop). Si en la terminal del escritorio `docker ps` dice `permission denied`, es porque la sesión gráfica
empezó **antes** de que `setup-docker.sh` añadiera tu usuario al grupo `docker`. Cierra sesión en Ubuntu y
vuelve a entrar (o reinicia la VM). Mientras tanto funciona con `newgrp docker` o con `sudo docker ps`.

## 6. Errores que aparecieron y cómo se resolvieron

| Síntoma | Causa | Solución |
|---|---|---|
| El host no llega a ninguna VM | Las VMs solo tenían el adaptador NAT | Añadir el adaptador 2 "Solo anfitrión" con la VM apagada |
| `netplan apply` muestra `systemd-networkd is not running` y `dbus-org.freedesktop.network1.service not found` | Ubuntu Desktop usa **NetworkManager**, y el archivo no lo indicaba | Añadir `renderer: NetworkManager` debajo de `version: 2` (el `sed` del paso C). Sin esto la IP fija se pierde al reiniciar |
| `netplan apply` con un error largo de Python y la ventana "netplan.script se detuvo" | Se ejecutó **sin `sudo`** (`Permission denied`) | `sudo netplan apply` |
| `cat` o `grep` del archivo de netplan dicen `Permiso denegado` | El archivo tiene permisos 600, solo root lo lee | `sudo cat /etc/netplan/60-hostonly.yaml` |
| `/api/detalle-facturas/...` da 404 tras actualizar la VM 1 | El gateway seguía con el `nginx.conf` anterior (monta el archivo; `git pull` lo reemplaza) | `docker compose up -d --force-recreate gateway` en `~/lab/backend` |
| Al pegar en la consola de la VM aparece `^[[200~` delante del comando | La consola de VirtualBox no entiende el "pegado entre corchetes" | Escribir a mano en la consola, o trabajar por SSH desde PowerShell |
| SSH sigue pidiendo contraseña y `ssh-keygen -lf ~/.ssh/authorized_keys` dice `is not a public key file` | Windows PowerShell 5.1 cambia la codificación al pasar texto por la tubería (`type … \| ssh …`) | Copiar la clave con `scp` (paso B) |
| SSH rechaza la clave tras repetir `ssh-keygen` | Se sobrescribió la clave y la VM tiene la anterior | Repetir el paso B con la clave nueva |
| `WARNING: REMOTE HOST IDENTIFICATION HAS CHANGED` | Una IP temporal (`.101`, `.102`…) pasó a otra VM | `ssh-keygen -R <ip>` |
| La VM 1 no llega a `.11` o `.12` (`No route to host`, `timed out`) | Las VMs 2 o 3 están apagadas | Encenderlas (VirtualBox o `VBoxManage startvm redis --type headless`) |
| `ssh-keygen -lf ~/.ssh/authorized_keys` no se encuentra la orden | El pegado añadió `^[[200~` | Escribir el comando a mano |
| Tras encender, la VM 1 no llega a PostgreSQL (`Connection refused`) o a Redis, y `ss -tln` en esa VM solo muestra `127.0.0.1` | El servicio arrancó antes de que la tarjeta de red tuviera su IP fija (con la VM lenta puede tardar casi 2 min) y no pudo escuchar en ella (log: `could not bind IPv4 address`). Redis se reinicia solo hasta lograrlo; PostgreSQL se queda en `127.0.0.1` | Ahora: `sudo systemctl restart postgresql`. Para siempre: `setup-postgres.sh` crea `/etc/systemd/system/postgresql@.service.d/10-esperar-red.conf`, que hace esperar a PostgreSQL (hasta 180 s) a que exista su IP. En una VM instalada antes, vuelve a ejecutar el script |

## 7. Plan para pedírselo a la IA (Claude Code)

Abre Claude Code en la raíz del proyecto en Windows y pega este texto. La IA ejecuta lo que se puede hacer
sin contraseñas y te pide a ti los pasos con `sudo` y las claves.

```text
Vamos a llevar el proyecto a 3 máquinas virtuales de VirtualBox con Ubuntu Desktop, siguiendo
docs/guia-vms-desktop.md y PLAN.md (Paso 8). Lee también el CLAUDE.md de backend/, redis/ y postgres/.

Datos:
- Repositorio: https://github.com/Anthonyarana/prueba-microservicios.git
- VMs en VirtualBox: "postgresql" (VM 3, 192.168.56.12, vm-postgres), "redis" (VM 2, 192.168.56.11,
  vm-redis), "microservicio" (VM 1, 192.168.56.10, vm-backend). Usuario de Ubuntu: <mi_usuario>.
- Red Host-Only de VirtualBox: 192.168.56.1/24.

Reglas:
1. Trabaja por pasos y espera mi confirmación al final de cada VM. Orden: VM 3, VM 2, VM 1.
2. Primero comprueba (sin cambiar nada) con VBoxManage que cada VM tiene adaptador 1 NAT y adaptador 2
   "Solo anfitrión"; si falta, dime qué vas a cambiar y espera mi sí antes de usar modifyvm.
3. Yo escribo en la consola de cada VM solo: sudo apt install -y openssh-server && ip -br a, y te paso la IP.
4. La clave SSH se copia con scp, nunca con "type ... | ssh" (PowerShell 5.1 la corrompe).
5. En netplan añade "renderer: NetworkManager" (Ubuntu Desktop). Todo comando con sudo me lo das a mí
   para que lo ejecute con "ssh -t"; no me pidas contraseñas por el chat ni las guardes.
6. Las contraseñas de nw_lector y Redis las escribo yo en los scripts y en ~/lab/backend/.env;
   compruébalo sin mostrar los valores.
7. Al terminar cada VM, verifica tú por SSH: servicio activo, IP fija, firewall, y desde Windows que
   6379 y 5432 estén CERRADOS. Al final: nc desde la VM 1 a .11:6379 y .12:5432, docker compose ps,
   curl a /api/facturas/salud y /api/detalle-facturas/salud, y dos peticiones a /api/facturas/10248 y
   a /api/detalle-facturas/10248 para ver X-Origen-Dato pasar de postgres a redis.
8. Nada destructivo (rm -rf, docker compose down -v, DROP, FLUSHALL, cambios de pg_hba/redis.conf/ufw
   fuera de los scripts) sin preguntarme antes.
```
