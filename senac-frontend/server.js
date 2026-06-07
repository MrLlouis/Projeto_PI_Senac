const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = parseInt(process.env.PORT, 10) || 8000;
const HOSTNAME = process.env.HOST || '0.0.0.0';

const server = http.createServer((req, res) => {
  const rawUrl = decodeURIComponent(req.url.split('?')[0]);
  const aliases = {
    '/dashboard': '/Dashboard/dashboard.html',
    '/Dashboard': '/Dashboard/dashboard.html',
    '/login': '/Login/login.html',
    '/certificados': '/Certificados/certificados.html',
    '/historico': '/Historico/historico.html',
    '/usuarios': '/Usuarios/usuarios.html',
  };
  let urlPath = aliases[rawUrl] || (rawUrl === '/' ? '/index.html' : rawUrl);
  let filePath = path.join(__dirname, urlPath);
  
  // Evitar directory traversal
  if (!filePath.startsWith(__dirname)) {
    res.statusCode = 404;
    res.end('Not Found');
    return;
  }

  // Se for uma pasta, tenta index.html
  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    filePath = path.join(filePath, 'index.html');
  }

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.statusCode = 404;
      res.setHeader('Content-Type', 'text/plain');
      res.end('404 - Not Found');
      return;
    }

    // Determina o tipo de conteúdo
    const ext = path.extname(filePath);
    const contentTypes = {
      '.html': 'text/html',
      '.css': 'text/css',
      '.js': 'application/javascript',
      '.json': 'application/json',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.gif': 'image/gif',
      '.svg': 'image/svg+xml'
    };

    const contentType = contentTypes[ext] || 'application/octet-stream';
    res.statusCode = 200;
    res.setHeader('Content-Type', contentType);
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.end(content);
  });
});

function getLocalIps() {
  const os = require('os');
  const ips = [];
  Object.values(os.networkInterfaces()).forEach((items = []) => {
    items.forEach((item) => {
      if (item.family === 'IPv4' && !item.internal) ips.push(item.address);
    });
  });
  return ips;
}

server.listen(PORT, HOSTNAME, () => {
  console.log(`🌐 Frontend rodando em http://localhost:${PORT}`);
  console.log(`📁 Servindo arquivos de: ${__dirname}`);
  const ips = getLocalIps();
  if (ips.length) {
    console.log('📱 Para abrir no celular, use no navegador do celular:');
    ips.forEach((ip) => console.log(`   http://${ip}:${PORT}`));
    console.log('⚠️  Celular e computador precisam estar no mesmo Wi-Fi.');
  }
});
