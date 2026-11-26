// Local test infrastructure only. Never used by the application or deployment.
import https from "node:https";
import http from "node:http";
import { readFileSync } from "node:fs";
import { join } from "node:path";
const dir = process.env.SPARKLAB_FUNCTIONAL_DIR;
if (!dir) throw new Error("Test artifact directory is required");
const server = https.createServer({key:readFileSync(join(dir,"localhost.key")),cert:readFileSync(join(dir,"localhost.crt"))},(request,response)=>{
  const upstream=http.request({hostname:"127.0.0.1",port:3217,path:request.url,method:request.method,
    headers:{...request.headers,"x-forwarded-proto":"https","x-forwarded-host":request.headers.host}},reply=>{
    const headers={...reply.headers};
    if(typeof headers.location==="string" && /^http:\/\/127\.0\.0\.1:3217\//.test(headers.location))
      headers.location=headers.location.replace("http://127.0.0.1:3217","https://127.0.0.1:3218");
    response.writeHead(reply.statusCode,headers);reply.pipe(response);
  });
  upstream.on("error",()=>{response.writeHead(502);response.end("Local test upstream unavailable");});
  request.pipe(upstream);
});
server.listen(3218,"127.0.0.1",()=>console.log("Local HTTPS test proxy ready on port 3218"));
