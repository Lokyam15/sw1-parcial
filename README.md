# 🚀 UAGRM Workflow & Policy Engine - Sistema Inteligente de Gestión de Trámites

Sistema integral de orquestación de flujos de trabajo, diseñado para automatizar y gestionar trámites universitarios con motor de decisiones dinámicas, inteligencia artificial (Gemini), notificaciones en tiempo real, firma y almacenamiento documental en la nube (AWS S3) y aplicación móvil para solicitantes.

---

## 🛠️ Arquitectura del Sistema y Tecnologías

El proyecto utiliza una arquitectura orientada a microservicios en contenedores Docker:

* **Frontend Web:** Angular 18 (TypeScript, Tailwind CSS, RxJS).
* **Backend Core (Motor Principal):** Spring Boot 3 (Java 17, Spring Security JWT, Spring Data MongoDB).
* **Servicio de Inteligencia Artificial:** FastAPI (Python 3.10, Google Gemini API con rotación multiclave resiliente).
* **Servidor Documental:** OnlyOffice Document Server (Edición y visualización colaborativa de documentos).
* **Base de Datos NoSQL:** MongoDB 7.0.
* **Caché y WebSockets:** Redis 7.
* **Almacenamiento en la Nube:** Amazon Web Services (AWS S3).
* **Aplicación Móvil:** Flutter (Android / iOS).

---

## 📋 Requisitos Previos

Antes de ejecutar el proyecto en cualquier computadora o servidor (Windows, macOS o Linux/AWS EC2), asegúrate de tener instalado:

1. **[Git](https://git-scm.com/)**
2. **[Docker Desktop](https://www.docker.com/products/docker-desktop/)** (en Windows/macOS) o **Docker & Docker Compose Plugin** (en Linux/AWS EC2).
3. **[MongoDB Compass](https://www.mongodb.com/products/tools/compass)** *(Opcional, para administración visual de la BD)*.
4. **[Flutter SDK](https://docs.flutter.dev/get-started/install)** *(Solo si deseas compilar la aplicación móvil desde el código fuente)*.

---

## ⚙️ Configuración de Archivos de Entorno (`.env_docker`)

Antes de iniciar los contenedores, asegúrate de configurar los archivos de entorno en sus respectivas carpetas:

### 1. Backend Spring Boot (`backend-sprint/.env_docker`)
Crea o edita el archivo `backend-sprint/.env_docker` con la siguiente estructura:

```env
# Base de Datos y Registro
SPRING_DATA_MONGODB_URI=mongodb://mongo_db:27017/workflow_inteligente
SPRING_DEBUG=INFO

# Servicio de Correo SMTP (Gmail)
SPRING_MAIL_HOST=smtp.gmail.com
SPRING_MAIL_PORT=587
SPRING_MAIL_USERNAME=tu_correo@gmail.com
SPRING_MAIL_PASSWORD=tu_contraseña_de_aplicacion_16_letras
SPRING_MAIL_PROPERTIES_MAIL_SMTP_AUTH=true
SPRING_MAIL_PROPERTIES_MAIL_STARTTLS_ENABLE=true
SPRING_MAIL_PROPERTIES_MAIL_SMTP_STARTTLS_REQUIRED=true

# Credenciales de Almacenamiento AWS S3
AWS_ACCESS_KEY_ID=TU_AWS_ACCESS_KEY_ID
AWS_SECRET_ACCESS_KEY=TU_AWS_SECRET_ACCESS_KEY
AWS_REGION=us-east-1
AWS_S3_BUCKET=workflow-uagrm-documentos

# Caché Redis
REDIS_HOST=redis_cache
REDIS_PORT=6379
```

### 2. Microservicio de IA en FastAPI (`backend-fastApi/.env_docker`)
Crea o edita el archivo `backend-fastApi/.env_docker`:

```env
REDIS_URL=redis://redis_cache:6379

# Claves de la API de Google Gemini (Permite rotación automática de llaves)
GEMINI_API_KEY=tu_clave_gemini_1
GEMINI_API_KEY_1=tu_clave_gemini_2
GEMINI_API_KEY_2=tu_clave_gemini_3
GEMINI_API_KEY_3=tu_clave_gemini_4
GEMINI_API_KEY_4=tu_clave_gemini_5
```

---

## 🚀 Instalación y Despliegue con Docker Compose (1 solo comando)

### Paso 1: Clonar el Repositorio
```bash
git clone https://github.com/Lokyam15/sw1-parcial.git
cd sw1-parcial/System-work-flow
```

### Paso 2: Levantar todos los Servicios
Ejecuta el siguiente comando en la carpeta `System-work-flow`:

```bash
docker compose up -d --build
```

Este comando descargará las imágenes necesarias, compilará los microservicios e iniciará la pila completa en segundo plano.

---

## 🌐 Servicios y Puertos Expuestos

Una vez levantados los contenedores, los servicios estarán accesibles en los siguientes puertos:

| Servicio | Puerto | URL de Acceso Local |
| :--- | :--- | :--- |
| **Frontend Web (Angular)** | `4200` | `http://localhost:4200` |
| **Backend API (Spring Boot)** | `8080` | `http://localhost:8080/api` |
| **Microservicio IA (FastAPI)** | `8000` | `http://localhost:8000/docs` |
| **OnlyOffice Server** | `8001` | `http://localhost:8001` |
| **Base de Datos MongoDB** | `27017` | `mongodb://localhost:27017` |
| **Caché Redis** | `6379` | `redis://localhost:6379` |

---

## 🗄️ Carga / Migración de la Base de Datos

Para precargar los usuarios de prueba (`Root`, `Carlos`, `María`), los roles, departamentos y políticas prediseñadas en una nueva instalación:

### Opción A: Vía MongoDB Compass (Recomendado)
1. Conéctate en MongoDB Compass a `mongodb://localhost:27017` (o a la IP de tu servidor EC2 `mongodb://TU_IP:27017`).
2. Crea la base de datos `workflow_inteligente` con la colección `users`.
3. Importa los archivos `.json` de respaldo en sus respectivas colecciones (`users`, `roles`, `departaments`, `policy`, `instances`).

### Opción B: Clonado Ultra Rápido por Comandos
Si tienes la base de datos en tu entorno local y deseas clonarla a tu servidor:

```powershell
docker exec -i parcial_mongo mongodump --db=workflow_inteligente --archive | docker run --rm -i mongo:latest mongorestore --host=TU_IP_SERVIDOR --port=27017 --archive
```

---

## 📱 Aplicación Móvil (Flutter)

La aplicación móvil permite a los usuarios solicitantes realizar el seguimiento en vivo de sus trámites mediante su token de acceso y recibir notificaciones push en tiempo real.

### 1. Configurar la URL de la API
En [workflow_app/lib/services/api_service.dart](file:///c:/Users/lokya/Desktop/vscode/1-2026/sw1%20Parcial/System-work-flow/workflow_app/lib/services/api_service.dart), configura la IP pública de tu servidor:

```dart
static const String baseUrl = 'http://TU_IP_O_DOMINIO:8080/api/profiles';
```

### 2. Compilar el APK para Android
Navega a la carpeta de la app móvil y ejecuta:

```powershell
cd workflow_app
flutter pub get
flutter build apk --release
```

El ejecutable `.apk` listo para instalar se generará en:
`workflow_app/build/app/outputs/flutter-apk/app-release.apk`

---

## 🛡️ Despliegue en AWS EC2 (Producción)

1. En las **Reglas de Entrada (Inbound Rules)** del Security Group de AWS EC2, abre los puertos: `4200` (Frontend), `8080` (Spring), `8000` (FastAPI) y `8001` (OnlyOffice).
2. En `frontend-angular/src/environments/environment.ts`, reemplaza `localhost` por la IP pública de tu EC2 (`http://TU_IP_EC2:8080/api`).
3. Ejecuta `docker compose up -d --build` en la maquina EC2.
