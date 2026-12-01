// A stand-in for Supabase Realtime, enough for the several-phones tests: channels, broadcast and presence,
// spoken the way supabase-js 2.x speaks it (protocol 2.0.0: JSON arrays, and binary frames for broadcasts).
// Every message also counts, so a test can see how many messages a game costs (Supabase bills per message).
const http=require('http');
const {WebSocketServer}=require('ws');

function start(port){
  const srv=http.createServer((req,res)=>{res.writeHead(404);res.end();});
  const wss=new WebSocketServer({server:srv,path:'/realtime/v1/websocket'});
  const subs=new Map();       // topic -> Set of {ws,joinRef,self,key}
  const pres=new Map();       // topic -> Map key -> [{ws,meta}]
  const stats={sent:0,delivered:0,joins:0};
  const cfg={holdLeave:0};    // the tests change it to play a slow server
  let refN=1;
  const out=(ws,arr)=>{if(ws.readyState===1&&!ws.muted)ws.send(JSON.stringify(arr));};
  const metasOf=(topic,key)=>((pres.get(topic)||new Map()).get(key)||[]).map(x=>x.meta);
  const fullState=topic=>{const o={};for(const [k,v] of (pres.get(topic)||new Map()))if(v.length)o[k]={metas:v.map(x=>x.meta)};return o;};
  const diff=(topic,joins,leaves)=>{for(const s of subs.get(topic)||[])out(s.ws,[s.joinRef,null,topic,'presence_diff',{joins,leaves}]);};
  function dropPresence(topic,ws){
    const m=pres.get(topic);if(!m)return;
    const leaves={};
    for(const [k,v] of m){const gone=v.filter(x=>x.ws===ws);if(gone.length){leaves[k]={metas:gone.map(x=>x.meta)};m.set(k,v.filter(x=>x.ws!==ws));}}
    if(Object.keys(leaves).length)diff(topic,{},leaves);
  }
  function leave(topic,ws){
    const set=subs.get(topic);if(set)for(const s of [...set])if(s.ws===ws)set.delete(s);
    dropPresence(topic,ws);
  }
  function broadcast(topic,ws,event,payload){
    stats.sent++;
    const set=subs.get(topic);if(!set)return;
    const me=[...set].find(s=>s.ws===ws);
    for(const s of set){if(s.ws===ws&&!(me&&me.self))continue;stats.delivered++;out(s.ws,[null,null,topic,'broadcast',{type:'broadcast',event,payload}]);}
  }
  wss.on('connection',ws=>{
    ws.topics=new Set();
    ws.on('message',(data,isBinary)=>{
      if(ws.muted)return;                                           // a line that died quietly: nothing in, nothing out
      if(isBinary){
        const b=Buffer.from(data);if(b[0]!==3)return;               // a user broadcast push
        const jl=b[1],rl=b[2],tl=b[3],el=b[4],ml=b[5],enc=b[6];let o=7;
        o+=jl;o+=rl;const topic=b.slice(o,o+tl).toString();o+=tl;const event=b.slice(o,o+el).toString();o+=el;o+=ml;
        const body=b.slice(o);const payload=enc===1?JSON.parse(body.toString()||'{}'):body;
        broadcast(topic,ws,event,payload);return;
      }
      let m;try{m=JSON.parse(String(data));}catch(e){return;}
      const [joinRef,ref,topic,event,payload]=m;
      if(topic==='phoenix'&&event==='heartbeat'){out(ws,[null,ref,'phoenix','phx_reply',{status:'ok',response:{}}]);return;}
      if(event==='phx_join'){
        stats.joins++;
        const c=(payload&&payload.config)||{};
        if(!subs.has(topic))subs.set(topic,new Set());
        for(const s of [...subs.get(topic)])if(s.ws===ws)subs.get(topic).delete(s);
        subs.get(topic).add({ws,joinRef,self:!!(c.broadcast&&c.broadcast.self),key:(c.presence&&c.presence.key)||('k'+refN++)});
        ws.topics.add(topic);
        out(ws,[joinRef,ref,topic,'phx_reply',{status:'ok',response:{postgres_changes:[]}}]);
        out(ws,[joinRef,null,topic,'presence_state',fullState(topic)]);
        return;
      }
      if(event==='phx_leave'){
        const done=()=>{leave(topic,ws);ws.topics.delete(topic);out(ws,[joinRef,ref,topic,'phx_reply',{status:'ok',response:{}}]);out(ws,[joinRef,ref,topic,'phx_close',{}]);};
        if(cfg.holdLeave)setTimeout(done,cfg.holdLeave);else done();   // a slow server: the answer to a leave takes a while
        return;
      }
      if(event==='presence'){
        const set=subs.get(topic)||new Set(),s=[...set].find(x=>x.ws===ws);
        out(ws,[joinRef,ref,topic,'phx_reply',{status:'ok',response:{}}]);
        if(!s)return;
        if(payload&&payload.event==='track'){
          dropPresence(topic,ws);
          if(!pres.has(topic))pres.set(topic,new Map());
          const meta=Object.assign({},payload.payload||{},{phx_ref:'r'+(refN++)});
          const list=pres.get(topic).get(s.key)||[];list.push({ws,meta});pres.get(topic).set(s.key,list);
          diff(topic,{[s.key]:{metas:[meta]}},{});
        }else if(payload&&payload.event==='untrack')dropPresence(topic,ws);
        return;
      }
      if(event==='broadcast'){broadcast(topic,ws,payload&&payload.event,payload&&payload.payload);if(ref&&payload&&payload.ack)out(ws,[joinRef,ref,topic,'phx_reply',{status:'ok',response:{}}]);return;}
      if(ref)out(ws,[joinRef,ref,topic,'phx_reply',{status:'ok',response:{}}]);   // access_token and the like
    });
    ws.on('close',()=>{for(const t of ws.topics)leave(t,ws);});
  });
  return new Promise(r=>srv.listen(port,'127.0.0.1',()=>r({stats,cfg,close(){for(const c of wss.clients)c.terminate();wss.close();srv.close();},
    // the tests cut a phone off: close its line to the server as a dead network would
    // a line that dies quietly (a phone in another app, a dead mobile network): the server drops the phone from the
    // game as a real one would after its timeout, but the phone gets no signal and its socket still looks open
    mute(key){for(const set of subs.values())for(const sub of set)if(sub.key===key){sub.ws.muted=true;for(const t of sub.ws.topics)leave(t,sub.ws);}},
    kick(match){for(const c of wss.clients)if(!match||match(c))c.terminate();}})));
}
module.exports={start};
