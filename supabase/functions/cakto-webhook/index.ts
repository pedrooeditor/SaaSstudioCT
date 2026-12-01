// Recebe os avisos da Cakto (pagamento aprovado, renovação, atraso, cancelamento, reembolso)
// e repassa para o banco, que libera ou corta o acesso do estúdio.
// Publicada sem exigir login (a Cakto não manda token do Supabase): a origem é conferida SÓ pela assinatura HMAC
// dos cabeçalhos X-Cakto-Signature e X-Cakto-Timestamp (o campo "secret" do corpo não vale mais).
// Cada aviso é guardado no banco ANTES de ser processado (ct_srv_cakto_guardar); se o processamento falhar, o aviso
// fica "recebido" e é tentado de novo no próximo aviso (ct_srv_cakto_reprocessar). Só devolve erro se nem guardar deu.

const env = (nome: string) => ((globalThis as { Deno?: { env: { get(k: string): string | undefined } } }).Deno?.env.get(nome)) ?? '';
const URL_BASE = env('SUPABASE_URL');
const CHAVE_SERVICO = env('SUPABASE_SERVICE_ROLE_KEY');
export const TOLERANCIA_SEG = 5 * 60;

let segredoCache = { valor: '', ate: 0 };

async function rpc(nome: string, corpo: unknown) {
  const r = await fetch(`${URL_BASE}/rest/v1/rpc/${nome}`, {
    method: 'POST',
    headers: { apikey: CHAVE_SERVICO, authorization: `Bearer ${CHAVE_SERVICO}`, 'content-type': 'application/json' },
    body: JSON.stringify(corpo),
  });
  const texto = await r.text();
  if (!r.ok) throw new Error(`${nome}: ${r.status} ${texto.slice(0, 200)}`);
  return texto ? JSON.parse(texto) : null;
}

async function segredo(): Promise<string> {
  if (segredoCache.ate > Date.now()) return segredoCache.valor;
  const valor = (await rpc('ct_srv_cakto_segredo', {})) ?? '';
  segredoCache = { valor, ate: Date.now() + 60_000 };
  return valor;
}

export function iguais(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

async function hmacHex(chave: string, texto: Uint8Array) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(chave), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', k, texto));
  return [...sig].map(b => b.toString(16).padStart(2, '0')).join('');
}

// Confere que veio da Cakto: assinatura HMAC-SHA256 de "{timestamp}.{corpo cru}" com o segredo como chave.
// Sem os dois cabeçalhos, com timestamp fora de 5 minutos ou com assinatura errada: recusa.
export async function veioDaCakto(assinatura: string | null, momento: string | null, bruto: Uint8Array, chave: string, agoraMs = Date.now()) {
  if (!assinatura || !momento || !chave) return false;
  if (!/^\d+$/.test(momento) || Math.abs(agoraMs / 1000 - Number(momento)) > TOLERANCIA_SEG) return false;
  const prefixo = new TextEncoder().encode(`${momento}.`);
  const junto = new Uint8Array(prefixo.length + bruto.length);
  junto.set(prefixo); junto.set(bruto, prefixo.length);
  const esperado = `v1=${await hmacHex(chave, junto)}`;
  // Em uma troca de versão podem vir várias assinaturas separadas por vírgula.
  return assinatura.split(',').map(x => x.trim()).some(x => iguais(x, esperado));
}

const resposta = (status: number, dados: unknown) =>
  new Response(JSON.stringify(dados), { status, headers: { 'content-type': 'application/json' } });

export async function tratar(req: Request): Promise<Response> {
  if (req.method !== 'POST') return resposta(405, { erro: 'use POST' });
  const bruto = new Uint8Array(await req.arrayBuffer());
  let corpo: { event?: string; data?: unknown };
  try { corpo = JSON.parse(new TextDecoder().decode(bruto)); } catch { return resposta(400, { erro: 'JSON inválido' }); }

  let chave = '';
  try { chave = await segredo(); } catch (e) { console.error(e); return resposta(503, { erro: 'banco indisponível' }); }
  if (!chave) return resposta(503, { erro: 'segredo do webhook ainda não configurado no painel' });
  if (!(await veioDaCakto(req.headers.get('x-cakto-signature'), req.headers.get('x-cakto-timestamp'), bruto, chave))) {
    return resposta(401, { erro: 'origem não confirmada' });
  }

  const evento = String(corpo.event ?? '');
  // Webhook "V2" da Cakto manda uma lista de pedidos em data; o V1 manda um objeto.
  const itens = Array.isArray(corpo.data) ? corpo.data : [corpo.data];
  const resultados = [];
  for (const dados of itens) {
    if (!dados || typeof dados !== 'object') continue;
    if (evento === 'checkout_abandonment') { resultados.push({ ignorado: true }); continue; }
    // 1) guarda o aviso como chegou; se nem isso der, devolve erro
    let guardado: { ok?: boolean; id?: number; processar?: boolean };
    try { guardado = await rpc('ct_srv_cakto_guardar', { p_evento: evento, p_dados: dados }); }
    catch (e) { console.error(e); return resposta(500, { erro: 'falha ao guardar' }); }
    // 2) processa (libera/corta o acesso); se falhar, o aviso já está guardado e será tentado de novo
    if (guardado?.processar && guardado.id) {
      try { resultados.push(await rpc('ct_srv_cakto_processar', { p_id: guardado.id })); }
      catch (e) { console.error(e); resultados.push({ ok: true, guardado: true, processado: false }); }
    } else resultados.push(guardado);
  }
  try { await rpc('ct_srv_cakto_reprocessar', {}); } catch (e) { console.error(e); }
  return resposta(200, { ok: true, evento, resultados });
}

const Deno_ = (globalThis as { Deno?: { serve(h: (r: Request) => Promise<Response>): void } }).Deno;
if (Deno_) Deno_.serve(tratar);
