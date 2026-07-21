# GESTEK · Microservicio de correo

Servicio independiente que renderiza las plantillas de correo que el organizador
diseña en GESTEK (`evento.page_json.emails`) y las envía por **SMTP propio**.

No se expone al navegador: lo llama el backend de GESTEK server-to-server con un
secreto compartido, después de validar el JWT del usuario y que sea dueño del evento.

```
Frontend ──JWT──> Backend GESTEK ──x-gestek-key──> gestek-mail-service ──SMTP──> 📧
                  (valida dueño)                    (plantillas + envío)
```

## Endpoints

| Método | Ruta       | Descripción |
|--------|------------|-------------|
| GET    | `/healthz` | Health check del proveedor. Siempre 200 si el proceso vive. **Usa esta en Render.** |
| GET    | `/salud`   | Diagnóstico real del SMTP (503 si el SMTP falla). No la uses como health check. |
| POST   | `/prueba` | `{ evento_id, tipo, to }` — envía la plantilla a un correo de prueba. |
| POST   | `/enviar` | `{ evento_id, tipo, audiencia }` — campaña segmentada. |

`audiencia`: `todos` · `equipo` · `tipo:<ticket_type_id>`

Todas las rutas POST exigen la cabecera `x-gestek-key` con el valor de `MAIL_SERVICE_KEY`.

## Variables de entorno

Copia `.env.example`. Las imprescindibles:

- `MAIL_SERVICE_KEY` — secreto compartido con el backend.
- `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` — para leer el evento y resolver destinatarios.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` — tu servidor de correo.

> Si el SMTP no está configurado, el servicio **falla de forma explícita**. Es
> deliberado: es peor creer que enviaste correos de confirmación de pago y que
> nunca hayan salido.

## Despliegue en Render

1. Sube esta carpeta a un repositorio propio.
2. Render → **New Web Service** → conecta el repo.
3. Language **Docker** (usa el `Dockerfile` incluido) o Node con `npm install` / `npm start`.
4. **Health Check Path: `/healthz`** (no `/salud`: esa devuelve 503 a proposito si el
   SMTP falla y Render reiniciaria el servicio en bucle).
5. Carga las variables de entorno de arriba. No definas `PORT`: Render la inyecta.
6. Comprueba `https://<tu-servicio>.onrender.com/salud` → `200` con el SMTP OK,
   o `503` diciendote exactamente que falta.

## Conectarlo al backend de GESTEK

En el servicio del **backend** (Render) añade:

- `MAIL_SERVICE_URL` = `https://<tu-servicio>.onrender.com`
- `MAIL_SERVICE_KEY` = el mismo secreto

En cuanto `MAIL_SERVICE_URL` existe, el backend deja de enviar por su cuenta y
delega aquí. Si la borras, vuelve a su implementación interna — la migración se
puede revertir sin tocar código.

## Local

```bash
npm install
cp .env.example .env   # completa los valores
npm run dev
curl localhost:4000/salud
```
