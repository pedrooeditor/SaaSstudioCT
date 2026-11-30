// Nexo · painel instalado como app no celular.
// Não guarda nada: sempre abre a versão mais nova do painel. Sem internet, mostra um aviso em vez da tela de erro do navegador.
const SEM_INTERNET = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sem internet | Nexo</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:#F7F5FF;color:#17142B;
font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;text-align:center}button{margin-top:14px;min-height:46px;padding:0 22px;border:0;
border-radius:12px;background:#6650D9;color:#fff;font:inherit;font-weight:700}</style></head><body><div><h1 style="font-size:22px;margin:0 0 6px">Sem internet</h1>
<p style="margin:0;color:#6D6880">Confira a conexão do celular e tente de novo.</p><button onclick="location.reload()">Tentar de novo</button></div></body></html>`;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.mode !== 'navigate') return;
  e.respondWith(fetch(e.request).catch(() => new Response(SEM_INTERNET, { headers: { 'content-type': 'text/html; charset=utf-8' } })));
});
