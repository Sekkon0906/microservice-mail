/* Render de las plantillas que el organizador diseña en GESTEK
   (evento.page_json.emails[tipo]) a HTML de correo. */

const VARIABLES = ['nombre', 'evento', 'fecha', 'lugar', 'tipo_boleta', 'codigo'];

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function render(txt, ctx) {
  let out = String(txt == null ? '' : txt);
  for (const v of VARIABLES) {
    out = out.replace(new RegExp(`\\{\\{${v}\\}\\}`, 'g'), ctx[v] == null ? '' : String(ctx[v]));
  }
  return out;
}

function contexto(evento, destinatario) {
  return {
    nombre: destinatario.nombre || '',
    evento: evento.titulo || '',
    fecha: evento.fecha_inicio
      ? new Date(evento.fecha_inicio).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' })
      : '',
    lugar: evento.location_nombre || '',
    tipo_boleta: destinatario.tipo_boleta || '',
    codigo: destinatario.codigo || '',
  };
}

/* HTML de correo (tablas + estilos inline: es lo que soportan los clientes). */
function construirHtml(plantilla, ctx) {
  const enc = esc(render(plantilla.encabezado, ctx));
  const cuerpo = esc(render(plantilla.cuerpo, ctx)).replace(/\n/g, '<br/>');
  const footer = esc(render(plantilla.footer, ctx)) || esc(ctx.evento);
  const btnTexto = esc(render(plantilla.boton_texto, ctx));
  const btnUrl = String(plantilla.boton_url || '').trim();
  const btnOk = btnTexto && /^https?:\/\//i.test(btnUrl);
  const img = String(plantilla.imagen || '').trim();
  const imgOk = /^https?:\/\//i.test(img);

  return `<!doctype html><html><body style="margin:0;padding:24px;background:#f4f6fb;font-family:Inter,Arial,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
  <table role="presentation" width="100%" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e6e9f0;">
    ${imgOk ? `<tr><td><img src="${esc(img)}" alt="" style="display:block;width:100%;max-height:220px;object-fit:cover;"/></td></tr>` : ''}
    <tr><td style="padding:28px 28px 8px 28px;text-align:center;">
      ${enc ? `<h1 style="margin:0 0 12px 0;font-size:22px;line-height:1.25;color:#0a0f1a;">${enc}</h1>` : ''}
      ${cuerpo ? `<p style="margin:0;font-size:15px;line-height:1.6;color:#475569;">${cuerpo}</p>` : ''}
    </td></tr>
    ${ctx.codigo ? `<tr><td style="padding:16px 28px 0 28px;text-align:center;">
      <div style="display:inline-block;padding:10px 18px;border:1px solid #e6e9f0;border-radius:12px;">
        <div style="font-size:10px;letter-spacing:2px;color:#94a3b8;text-transform:uppercase;">Codigo</div>
        <div style="font-size:20px;font-weight:700;letter-spacing:3px;color:#0a0f1a;">${esc(ctx.codigo)}</div>
      </div></td></tr>` : ''}
    ${btnOk ? `<tr><td style="padding:22px 28px 4px 28px;text-align:center;">
      <a href="${esc(btnUrl)}" style="display:inline-block;padding:12px 24px;border-radius:999px;background:#3B82F6;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;">${btnTexto}</a>
    </td></tr>` : ''}
    <tr><td style="padding:24px 28px;text-align:center;border-top:1px solid #eef1f6;">
      <p style="margin:0;font-size:11px;color:#94a3b8;">${footer}</p>
    </td></tr>
  </table>
</td></tr></table></body></html>`;
}

module.exports = { render, contexto, construirHtml, esc };
