// Local preview only. Serve a web export and proxy API/Socket.IO to the local backend.
const http=require('http'), fs=require('fs'), path=require('path'), net=require('net');
const root=path.resolve(process.argv[2]), port=Number(process.env.PORT || process.argv[3]), apiPort=Number(process.env.API_PORT || 4000);
const types={'.html':'text/html','.js':'text/javascript','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.ico':'image/x-icon','.css':'text/css','.wasm':'application/wasm'};
const server=http.createServer((req,res)=>{
  if(req.url.startsWith('/api/') || req.url.startsWith('/realtime/')){
    const p=http.request({hostname:'127.0.0.1',port:apiPort,path:req.url,method:req.method,headers:{...req.headers,host:`localhost:${apiPort}`}},r=>{res.writeHead(r.statusCode,r.headers);r.pipe(res)}); p.on('error',()=>{res.writeHead(502);res.end('API unavailable')});return req.pipe(p);
  }
  const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname); const file=path.resolve(root,'.'+name); if(!file.startsWith(root+path.sep)&&file!==root){res.writeHead(403);return res.end()};
  let f=file; try {if(!fs.statSync(f).isFile()) f=path.join(root,'index.html')} catch {f=path.extname(file)?null:path.join(root,'index.html')};
  if(!f){res.writeHead(404);return res.end('Not found')}; res.writeHead(200,{'Content-Type':types[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);
});
server.on('upgrade',(req,socket,head)=>{if(!req.url.startsWith('/realtime/'))return socket.destroy();const upstream=net.connect(apiPort,'127.0.0.1',()=>{upstream.write(`${req.method} ${req.url} HTTP/${req.httpVersion}\r\n`+req.rawHeaders.reduce((s,v,i,a)=>i%2?s:s+`${v}: ${a[i+1]}\r\n`,'')+'\r\n');upstream.write(head);socket.pipe(upstream).pipe(socket)});upstream.on('error',()=>socket.destroy());socket.on('error',()=>upstream.destroy());});
server.listen(port,'0.0.0.0',()=>console.log(`Mobile preview listening on 0.0.0.0:${port}; API proxy port ${apiPort}`));
