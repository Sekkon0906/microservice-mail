/* GESTEK · Microservicio de correo
   ────────────────────────────────────────────────────────────────────────
   Servicio independiente que renderiza las plantillas del evento y las envía
   por SMTP propio. NO se expone al navegador: lo llama el backend de GESTEK
   server-to-server con un secreto compartido (x-gestek-key), después de haber
   validado el JWT del usuario y que es dueño del evento.

   Endpoints
     GET  /salud                → estado del servicio y del SMTP
     POST /enviar  { evento_id, tipo, audiencia }   → campaña segmentada
     POST /prueba  { evento_id, tipo, to }          → envío de prueba
*/

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const { enviar: enviarMail, verificar: verificarSmtp } = require('./lib/mailer.js');
const { getEvento, resolverDestinatarios, dedupe } = require('./lib/datos.js');
const { contexto, construirHtml, render } = require('./lib/plantillas.js');

const app = express();
app.use(helmet());
app.use(cors());
app.use(express.json({ limit: '256kb' }));
app.use(rateLimit({ windowMs: 60_000, max: 60 }));

const MAX_DESTINATARIOS = Number(process.env.MAX_DESTINATARIOS || 500);
const LOTE = Number(process.env.LOTE || 5);

/* ── Auth: secreto compartido con el backend ── */
function requireKey(req, res, next) {
  const esperado = process.env.MAIL_SERVICE_KEY;
  if (!esperado) return res.status(500).json({ error: 'MAIL_SERVICE_KEY no configurada en el servicio.' });
  if (req.get('x-gestek-key') !== esperado) return res.status(401).json({ error: 'No autorizado.' });
  next();
}

/* ── Health check del proveedor (Render): SIEMPRE 200 si el proceso vive ──
   Deliberadamente NO comprueba el SMTP: si lo hiciera, un SMTP mal configurado
   haría que Render reiniciara el servicio en bucle. Para el diagnóstico real
   del correo está /salud. */
app.get('/healthz', (_req, res) => res.json({ ok: true, servicio: 'gestek-mail-service' }));

/* ── Salud detallada: verifica el SMTP de verdad (503 si falla) ── */
app.get('/salud', async (_req, res) => {
  const out = { ok: true, servicio: 'gestek-mail-service' };
  try { out.smtp = await verificarSmtp(); }
  catch (e) { out.ok = false; out.smtp_error = e.message; }
  res.status(out.ok ? 200 : 503).json(out);
});

/* Carga evento + plantilla, o devuelve el error listo para responder. */
async function cargar(eventoId, tipo) {
  if (!eventoId) return { error: 'Falta evento_id.', status: 400 };
  const evento = await getEvento(eventoId);
  if (!evento) return { error: 'Evento no encontrado.', status: 404 };
  const plantilla = (evento.page_json?.emails || {})[tipo || 'personalizado'];
  if (!plantilla) return { error: 'Esa plantilla aún no está configurada.', status: 400 };
  return { evento, plantilla };
}

/* ── Prueba ── */
app.post('/prueba', requireKey, async (req, res) => {
  const { evento_id, tipo, to } = req.body || {};
  if (!to || !String(to).includes('@')) return res.status(400).json({ error: 'Destino de prueba inválido.' });
  try {
    const { evento, plantilla, error, status } = await cargar(evento_id, tipo);
    if (error) return res.status(status).json({ error });

    const destino = { nombre: 'Prueba', codigo: 'ABC123', tipo_boleta: 'General' };
    const ctx = contexto(evento, destino);
    await enviarMail({
      to,
      subject: `[Prueba] ${render(plantilla.asunto, ctx) || evento.titulo}`,
      html: construirHtml(plantilla, ctx),
    });
    res.json({ ok: true, enviado_a: to });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

/* ── Campaña segmentada ── */
app.post('/enviar', requireKey, async (req, res) => {
  const { evento_id, tipo, audiencia } = req.body || {};
  try {
    const { evento, plantilla, error, status } = await cargar(evento_id, tipo);
    if (error) return res.status(status).json({ error });
    if (!String(plantilla.asunto || '').trim()) {
      return res.status(400).json({ error: 'La plantilla necesita un asunto.' });
    }

    const destinatarios = dedupe(await resolverDestinatarios(evento, audiencia || 'todos'));
    if (destinatarios.length === 0) return res.status(400).json({ error: 'No hay destinatarios para ese segmento.' });
    if (destinatarios.length > MAX_DESTINATARIOS) {
      return res.status(400).json({ error: `Demasiados destinatarios (${destinatarios.length}). Máximo ${MAX_DESTINATARIOS} por envío.` });
    }

    let enviados = 0;
    const errores = [];
    for (let i = 0; i < destinatarios.length; i += LOTE) {
      const lote = destinatarios.slice(i, i + LOTE);
      await Promise.all(lote.map(async (d) => {
        const ctx = contexto(evento, d);
        try {
          await enviarMail({
            to: d.email,
            subject: render(plantilla.asunto, ctx),
            html: construirHtml(plantilla, ctx),
          });
          enviados++;
        } catch (e) {
          errores.push({ email: d.email, motivo: e.message });
        }
      }));
    }

    res.json({ enviados, fallidos: errores.length, total: destinatarios.length, errores: errores.slice(0, 20) });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.use((req, res) => res.status(404).json({ error: 'Ruta no encontrada.' }));

const PORT = Number(process.env.PORT || 4000);
app.listen(PORT, () => console.log(`[gestek-mail-service] escuchando en :${PORT}`));
