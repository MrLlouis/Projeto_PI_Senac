/* Testa se o backend está respondendo e se o banco está conectado. */
const os = require('os');
const PORT = process.env.PORT || process.env.API_PORT || 3000;
function ips(){
  const out=[];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const n of list || []) if (n.family === 'IPv4' && !n.internal) out.push(n.address);
  }
  return out;
}
async function test(url){
  try {
    const res = await fetch(url);
    const txt = await res.text();
    console.log(`✅ ${url}`);
    console.log(txt.slice(0, 1000));
  } catch(e){
    console.log(`❌ ${url}`);
    console.log(e.message);
  }
}
(async()=>{
  console.log('URLs para colocar no EXPO_PUBLIC_API_URL, sem /api no final:');
  for (const ip of ips()) console.log(`EXPO_PUBLIC_API_URL=http://${ip}:${PORT}`);
  await test(`http://localhost:${PORT}/api/mobile/conexao`);
})();
