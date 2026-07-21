/* Transporte SMTP propio del microservicio.
   A diferencia del backend viejo (que caía a un no-op silencioso cuando no
   había credenciales), aquí un SMTP mal configurado FALLA de forma explícita:
   es peor creer que enviaste correos de pago y que no salieran. */

const nodemailer = require('nodemailer');

let transporte = null;

function init() {
  if (transporte) return transporte;
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 465);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!host || !user || !pass) {
    throw new Error('SMTP sin configurar (faltan SMTP_HOST, SMTP_USER o SMTP_PASS).');
  }
  transporte = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,   // 465 = SSL, 587 = STARTTLS
    auth: { user, pass },
    pool: true,
    maxConnections: 3,
  });
  return transporte;
}

async function verificar() {
  const t = init();
  await t.verify();
  return { host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT || 465), user: process.env.SMTP_USER };
}

async function enviar({ to, subject, html }) {
  const t = init();
  const from = process.env.EMAIL_FROM || process.env.SMTP_USER;
  return t.sendMail({ from, to, subject, html });
}

module.exports = { enviar, verificar };
