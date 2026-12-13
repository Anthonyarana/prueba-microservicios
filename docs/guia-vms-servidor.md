# Guía: Redis y PostgreSQL en Ubuntu Server, los 2 microservicios en Ubuntu Desktop

Variante de [guia-vms-desktop.md](guia-vms-desktop.md) con:

| VM en VirtualBox | Sistema | Nombre | IP fija | Carpeta del repo |
|---|---|---|---|---|
| `microservicio` | **Ubuntu Desktop** | `vm-backend` | 192.168.56.10 | `backend/` |
| `redis` | **Ubuntu Server** (sin interfaz gráfica) | `vm-redis` | 192.168.56.11 | `redis/` |
| `postgresql` | **Ubuntu Server** (sin interfaz gráfica) | `vm-postgres` | 192.168.56.12 | `postgres/` |

¿Por qué Server para Redis y PostgreSQL? No necesitan escritorio: sin interfaz gráfica gastan mucha menos
memoria (Redis funciona con 1 GB y PostgreSQL con 1,5–2 GB, frente a 3–4 GB con escritorio) y es como se
instalan en la vida real. La VM 1 sigue con escritorio para poder abrir el navegador y mirar los contenedores.

Al final está el **plan para pedírselo a una IA**. Cuando todo esté instalado, el guion para enseñarlo
funcionando está en [demostracion-servidor.md](demostracion-servidor.md).

## 1. Diferencias con la versión Desktop

| Tema | Ubuntu Desktop | Ubuntu Server |
|---|---|---|
| Gestor de red | NetworkManager → netplan necesita `renderer: NetworkManager` | systemd-networkd → el archivo de netplan del repositorio sirve **tal cual**, sin añadir nada |
| SSH | Hay que instalar `openssh-server` | Se marca "Install OpenSSH server" durante la instalación |
| Nombre de la máquina | Hay que cambiarlo con `hostnamectl` | Se escribe durante la instalación ("Your server's name") |
| Pegar comandos en la consola | Se cuela `^[[200~` | La consola de texto tampoco permite pegar: **todo por SSH** desde Windows |
| Memoria recomendada | 3–4 GB | Redis 1 GB · PostgreSQL 1,5–2 GB |

Los scripts `setup-redis.sh` y `setup-postgres.sh` son **los mismos** en las dos versiones.

## 2. Crear las 2 VMs de servidor en VirtualBox

1. Descarga la ISO de **Ubuntu Server LTS** (24.04 o 26.04) desde ubuntu.com/download/server.
2. Nueva VM: tipo Linux, Ubuntu (64-bit). Marca "Omitir instalación desatendida" para elegir tú las opciones.

   | | redis | postgresql |
   |---|---|---|
   | Memoria | 1024 MB | 2048 MB |
   | CPU | 1 | 2 |
   | Disco | 10 GB | 15 GB |

3. Configuración → Red:
   - Adaptador 1: **NAT**.
   - Adaptador 2: **Adaptador solo anfitrión** → "VirtualBox Host-Only Ethernet Adapter".

## 3. Opciones del instalador de Ubuntu Server

| Pantalla | Qué elegir |
|---|---|
| Idioma / teclado | Español; teclado **Spanish (Latin American)** si tu teclado es latinoamericano |
| Tipo de instalación | Ubuntu Server (no la "minimized") |
| Network connections | Deja los dos adaptadores en DHCP: `enp0s3` (NAT, `10.0.2.15`) y `enp0s8` (Host-Only, `192.168.56.10x`). La IP fija se pone después con el archivo del repositorio |
| Proxy / mirror | Dejar lo que viene |
| Storage | Usar el disco entero (opciones por defecto) |
| Profile | Your name y username: los tuyos. **Your server's name: `vm-redis`** o **`vm-postgres`** |
| Ubuntu Pro | Skip |
| SSH Setup | **Marcar "Install OpenSSH server"**. "Import SSH key": no |
| Featured server snaps | **No marques nada** (ni redis ni postgresql: los instala el script con apt, no con snap) |

Al terminar, "Reboot now". Si pide quitar la ISO, pulsa Enter. Inicia sesión en la consola y ejecuta
`ip -br a`: apunta la IP de `enp0s8` (por ejemplo `192.168.56.101`).

## 4. Orden: VM 3 → VM 2 → VM 1

### VM 3 y VM 2 (Server): todo desde PowerShell en Windows

Ejemplo de la **VM 3** con IP temporal `192.168.56.101`. Para la VM 2 cambia `postgres` → `redis` y
`.12` → `.11`.

**1. Copiar la clave SSH** (la clave se crea una sola vez con `ssh-keygen -t ed25519`; ver guía Desktop §2):
```powershell
scp $env:USERPROFILE\.ssh\id_ed25519.pub anthony@192.168.56.101:/tmp/clave.pub
```
```powershell
ssh anthony@192.168.56.101 "mkdir -p ~/.ssh && chmod 700 ~/.ssh && cat /tmp/clave.pub > ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys && rm /tmp/clave.pub && ssh-keygen -lf ~/.ssh/authorized_keys"
```

**2. Repositorio e IP fija** (sin `renderer`: en Server lo maneja systemd-networkd):
```powershell
ssh -t anthony@192.168.56.101 "git clone https://github.com/Anthonyarana/prueba-microservicios.git ~/lab && sudo cp ~/lab/postgres/netplan-60-hostonly.yaml /etc/netplan/60-hostonly.yaml && sudo chmod 600 /etc/netplan/60-hostonly.yaml && sudo netplan apply"
```
Ubuntu Server ya trae `git`. La ventana se queda quieta al cambiar la IP; ciérrala y ejecuta:
```powershell
ssh-keygen -R 192.168.56.101
ping 192.168.56.12
```

El instalador dejó su propio archivo `/etc/netplan/50-cloud-init.yaml` con `enp0s8` en DHCP. No hace falta
borrarlo: netplan lee los archivos en orden y el `60-hostonly.yaml` del repositorio, que va después, pone
`dhcp4: false` y la IP fija para `enp0s8`.

**3. Script de instalación:**
```powershell
ssh -t anthony@192.168.56.12 "cd ~/lab/postgres && sudo bash setup-postgres.sh"
```
```powershell
ssh -t anthony@192.168.56.11 "cd ~/lab/redis && sudo bash setup-redis.sh"
```
Contraseñas de `nw_lector` y de Redis: solo letras y números, 12 o más caracteres. Guárdalas para el `.env`
de la VM 1. Resultados esperados: `830 | 2155` en PostgreSQL; firewall con 5432 o 6379 solo desde `.10`.

### VM 1 (Desktop): igual que en la guía Desktop

Sigue [guia-vms-desktop.md](guia-vms-desktop.md), pasos A a D, con la carpeta `backend`, la IP `.10` y el nombre
`vm-backend`. En esta VM **sí** hace falta `renderer: NetworkManager` en netplan.

## 5. Comprobaciones

Son las mismas que en la guía Desktop (§4). Además, en las VMs Server:

```powershell
# Memoria usada en cada VM de servidor (debería estar muy por debajo de 1 GB)
ssh anthony@192.168.56.11 "free -h"
ssh anthony@192.168.56.12 "free -h"
```

## 6. Errores propios de Ubuntu Server

| Síntoma | Causa | Solución |
|---|---|---|
| No puedo pegar en la consola de la VM | La consola de texto de VirtualBox no tiene portapapeles | Entra por SSH desde PowerShell en cuanto tengas la IP |
| `ssh: connect … port 22: Connection refused` | No se marcó "Install OpenSSH server" | En la consola: `sudo apt install -y openssh-server` |
| Tras `netplan apply` sigue la IP `.101` además de la fija | `50-cloud-init.yaml` y el archivo del repo se aplican juntos | Es inofensivo. Para quitarla: en `50-cloud-init.yaml` cambia `dhcp4: true` por `false` solo en `enp0s8` y `sudo netplan apply` |
| La IP fija no aparece y `netplan apply` habla de NetworkManager | Se añadió `renderer: NetworkManager` en un Server | Quita esa línea: en Server no hay NetworkManager |
| `redis-server` o `postgresql` instalados como snap | Se marcaron en "Featured server snaps" | `sudo snap remove redis` (o postgresql) y vuelve a ejecutar el script |
| Teclado con símbolos cambiados (`|`, `@`, `~`) | Distribución de teclado distinta | `sudo dpkg-reconfigure keyboard-configuration` o trabaja por SSH |

El resto de errores (clave SSH corrupta con `type | ssh`, huellas que cambian, VMs apagadas, PostgreSQL o Redis
que tras encender solo escuchan en `127.0.0.1`) son los mismos que en la guía Desktop, §6.


## 7. Plan para pedírselo a la IA (Claude Code)

```text
Vamos a llevar el proyecto a 3 VMs de VirtualBox: VM 1 "microservicio" con Ubuntu Desktop
(192.168.56.10, vm-backend) y VM 2 "redis" (192.168.56.11, vm-redis) y VM 3 "postgresql"
(192.168.56.12, vm-postgres) con Ubuntu Server LTS sin interfaz gráfica. Sigue
docs/guia-vms-servidor.md, docs/guia-vms-desktop.md para la VM 1, PLAN.md (Paso 8) y el CLAUDE.md
de backend/, redis/ y postgres/.

Datos:
- Repositorio: https://github.com/Anthonyarana/prueba-microservicios.git
- Usuario de Ubuntu en las 3 VMs: <mi_usuario>. Red Host-Only: 192.168.56.1/24.
- Yo instalo Ubuntu Server en las VMs 2 y 3 con OpenSSH marcado y el nombre ya puesto, y te paso la
  IP temporal de enp0s8 de cada una.

Reglas:
1. Orden VM 3 → VM 2 → VM 1. Espera mi confirmación al terminar cada VM.
2. Antes de nada, comprueba con VBoxManage (sin cambiar nada) los adaptadores: 1 NAT y 2 "Solo
   anfitrión". Si falta algo, dime qué cambiarías y espera mi sí.
3. Clave SSH con scp (nunca "type ... | ssh"). En las VMs Server el netplan del repo va SIN
   renderer; en la VM 1 Desktop se añade "renderer: NetworkManager".
4. Los comandos con sudo me los das para que yo los ejecute con "ssh -t". No me pidas contraseñas
   por el chat. Las de nw_lector y Redis las escribo yo; compruébalas sin mostrar valores.
5. Verifica tú por SSH al final de cada VM (servicio, IP fija, firewall, memoria con free -h) y
   desde Windows que 6379 y 5432 estén cerrados. Al final: nc desde la VM 1 a .11:6379 y
   .12:5432, docker compose ps (3 contenedores), /api/facturas/salud, /api/detalle-facturas/salud y
   X-Origen-Dato pasando de postgres a redis en los dos microservicios.
6. Nada destructivo sin preguntarme (rm -rf, docker compose down -v, DROP, FLUSHALL, cambios de
   pg_hba, redis.conf o ufw fuera de los scripts).
```
