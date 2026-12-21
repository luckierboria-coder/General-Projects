export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const headers = {"content-type":"application/json","cache-control":"no-store","x-content-type-options":"nosniff"};
    const fail = (status,error) => new Response(JSON.stringify({error}),{status,headers});
    if (url.pathname !== "/fleet/v1/poll" || url.search || request.method !== "POST") return fail(404,"Not found");
    const auth = request.headers.get("authorization") || "";
    if (!/^Bearer [a-f0-9]{64}$/.test(auth)) return fail(401,"Unauthorized");
    if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type")||"")) return fail(415,"Unsupported content type");
    if (Number(request.headers.get("content-length")) > 65536) return fail(413,"Payload too large");
    const reader = request.body?.getReader();
    if (!reader) return fail(400,"Missing body");
    let total=0; const chunks=[];
    try {
      while(true){const {value,done}=await reader.read();if(done)break;total+=value.byteLength;if(total>65536){await reader.cancel();return fail(413,"Payload too large");}chunks.push(value);}
      const body=new Uint8Array(total);let offset=0;for(const chunk of chunks){body.set(chunk,offset);offset+=chunk.byteLength;}
      const upstreamHeaders=new Headers({"authorization":auth,"content-type":"application/json"});
      const country=request.cf?.country;
      if(typeof country==="string" && /^[A-Z]{2}$/.test(country) && !["XX","T1"].includes(country))upstreamHeaders.set("cf-ipcountry",country);
      const upstream=await env.FLEET_ORIGIN.fetch("http://127.0.0.1:39182/fleet/v1/poll",{method:"POST",headers:upstreamHeaders,body,redirect:"manual",signal:AbortSignal.timeout(8000)});
      if(![200,400,401].includes(upstream.status))return fail(503,"Master unavailable");
      return new Response(upstream.body,{status:upstream.status,headers});
    }catch{return fail(503,"Master unavailable");}
  }
};