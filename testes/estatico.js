// Servidor de arquivos que imita o GitHub Pages: caminho que não existe recebe o 404.html.
const http = require('http'), fs = require('fs'), path = require('path');
const raiz = process.argv[2], porta = +process.argv[3];
const tipos = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let f = path.join(raiz, p);
  if (!f.startsWith(raiz)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { res.writeHead(404, { 'content-type': tipos['.html'] }); return res.end(fs.readFileSync(path.join(raiz, '404.html'))); }
  res.writeHead(200, { 'content-type': tipos[path.extname(f)] || 'application/octet-stream' }); res.end(fs.readFileSync(f));
}).listen(porta, '127.0.0.1', () => console.log('site em ' + porta));
