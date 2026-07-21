/* Acceso a datos: lee el evento (con sus plantillas) y resuelve destinatarios.
   Usa la service key: este servicio es interno, nunca se expone al navegador. */

const { createClient } = require('@supabase/supabase-js');

const URL = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_KEY;
if (!URL || !KEY) console.error('[datos] Faltan SUPABASE_URL o SUPABASE_SERVICE_KEY');

const supabase = createClient(URL || 'http://localhost', KEY || 'x', {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function getEvento(eventoId) {
  const { data, error } = await supabase
    .from('eventos')
    .select('id, titulo, slug, owner_id, fecha_inicio, location_nombre, page_json')
    .eq('id', eventoId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

/* audiencia: 'todos' | 'equipo' | 'tipo:<ticket_type_id>' */
async function resolverDestinatarios(evento, audiencia) {
  if (audiencia === 'equipo') {
    const lista = [];
    const { data: miembros } = await supabase
      .from('event_members')
      .select('email, profile:profiles!user_id(nombre, email)')
      .eq('evento_id', evento.id);
    for (const m of (miembros || [])) {
      const email = m.profile?.email || m.email;
      if (email) lista.push({ email, nombre: m.profile?.nombre || '' });
    }
    const { data: owner } = await supabase
      .from('profiles').select('nombre, email').eq('id', evento.owner_id).maybeSingle();
    if (owner?.email) lista.push({ email: owner.email, nombre: owner.nombre || '' });
    return lista;
  }

  let q = supabase
    .from('tickets')
    .select('guest_email, guest_nombre, codigo, ticket_type_id, tipo:ticket_types!ticket_type_id(nombre)')
    .eq('evento_id', evento.id)
    .neq('estado', 'invalido');

  if (String(audiencia || '').startsWith('tipo:')) {
    q = q.eq('ticket_type_id', String(audiencia).slice(5));
  }
  const { data: tickets, error } = await q;
  if (error) throw new Error(error.message);

  return (tickets || [])
    .filter(t => t.guest_email)
    .map(t => ({
      email: t.guest_email,
      nombre: t.guest_nombre || '',
      codigo: t.codigo || '',
      tipo_boleta: t.tipo?.nombre || '',
    }));
}

function dedupe(lista) {
  const vistos = new Set();
  const out = [];
  for (const d of (lista || [])) {
    const k = String(d.email || '').toLowerCase().trim();
    if (!k || !k.includes('@') || vistos.has(k)) continue;
    vistos.add(k);
    out.push({ ...d, email: k });
  }
  return out;
}

module.exports = { getEvento, resolverDestinatarios, dedupe };
