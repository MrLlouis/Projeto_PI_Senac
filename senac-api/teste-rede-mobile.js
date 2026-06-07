const http = require('http');
const os = require('os');

const port = Number(process.env.PORT || 3000);

function localIps() {
  const ips = [];
  Object.values(os.networkInterfaces()).forEach((items = []) => {
    items.forEach((item) => {
      if (item.family === 'IPv4' && !item.internal) ips.push(item.address);
    });
  });
  return ips;
}

function test(url) {
  return new Promise((resolve) => {
    const req = http.get(url, (res) => {
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => resolve({ url, ok: res.statusCode >= 200 && res.statusCode < 300, status: res.statusCode, data }));
    });
    req.on('error', (err) => resolve({ url, ok: false, error: err.message }));
    req.setTimeout(3000, () => {
      req.destroy(new Error('timeout'));
    });
  });
}

(async () => {
  const urls = [`http://localhost:${port}/api/mobile/ping`, ...localIps().map(ip => `http://${ip}:${port}/api/mobile/ping`)];
  console.log('Testando API mobile localmente...');
  for (const url of urls) {
    const r = await test(url);
    console.log(r.ok ? '✅' : '❌', url, r.status || r.error);
  }
  console.log('\nSe localhost funciona e o IP não funciona no celular, libere a porta 3000 no Firewall do Windows.');
})();
