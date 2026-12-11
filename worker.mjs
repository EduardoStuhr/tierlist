import { GameEngine } from './server/gameEngine.ts'
import { BUILT_IN_THEMES } from './shared/themes.ts'

export default {
  fetch(req,env) {
    const path=new URL(req.url).pathname
    if(path==='/api/themes/catalog') return Response.json({
      count:BUILT_IN_THEMES.length,
      themes:BUILT_IN_THEMES.map(({id,title,category,items})=>({id,title,category,itemCount:items.length}))
    })
    const route=/^\/(live|api\/rooms)\/([A-Z0-9]{5})$/.exec(path)
    if(!route || req.method!=='GET') return new Response('Not found',{status:404})
    if(route[1]==='live' && (req.headers.get('Origin')!=='https://tierlist-y9t.pages.dev' ||
        req.headers.get('Upgrade')?.toLowerCase()!=='websocket')) return new Response('Forbidden',{status:403})
    return env.ROOMS.get(env.ROOMS.idFromName(route[2])).fetch(req)
  }
}

export class TierRoom {
  clients=new Map()
  engine=new GameEngine(room=>this.broadcast(room),(code,message)=>{
    for(const id of this.clients.keys()) {
      if(this.engine.getSocketMembership(id)?.code===code) this.send(id,['room:toast',{message}])
    }
  })

  send(id,packet) {
    const ws=this.clients.get(id)
    if(ws?.readyState===1) ws.send(JSON.stringify(packet))
  }

  broadcast(room) {
    for(const p of room.players) {
      if(p.connected && p.socketId) this.send(p.socketId,['room:state',this.engine.buildClientState(room,p.id)])
    }
  }

  action(id,code,event,p) {
    const g=this.engine
    if(['room:create','room:join','room:reconnect'].includes(event)){
      if(g.getSocketMembership(id)||typeof p.sessionToken!=='string'||p.sessionToken.length<12||p.sessionToken.length>128)
        return {ok:false,error:'Sessão inválida.'}
      if(event==='room:create' && g.getRoom(code)) return {ok:false,error:'Código ocupado. Tente novamente.'}
      const payload={...p,code}
      const result=event==='room:create'?g.createRoom(id,payload,code):
        event==='room:join'?g.joinRoom(id,payload):g.reconnectRoom(id,payload)
      if(!result.ok) return result
      if(event==='room:create') this.broadcast(result.room)
      return {ok:true,data:{state:g.buildClientState(result.room,result.player.id)}}
    }
    switch(event) {
      case 'room:leave': g.leaveBySocket(id,true); return {ok:true}
      case 'room:updateSettings': return g.updateSettings(id,p)
      case 'room:addCustomTheme': return g.addCustomTheme(id,p)
      case 'room:removeCustomTheme': return g.removeCustomTheme(id,p.themeId)
      case 'room:startGame': return g.startGame(id)
      case 'round:placeItem': return g.placeItem(id,p.slotIndex)
      case 'round:submitVote': return g.submitVote(id,p)
      case 'round:next': return g.advanceNextRound(id)
      case 'room:playAgain': return g.playAgain(id)
      default:return {ok:false,error:'Ação desconhecida.'}
    }
  }

  async fetch(req) {
    const path=new URL(req.url).pathname,code=path.split('/').pop()
    if(path.startsWith('/api/')) return Response.json(this.engine.getRoomSummary(code),{headers:{'Cache-Control':'no-store'}})
    if(this.clients.size>=60) return new Response('Full',{status:429})
    const [client,ws]=Object.values(new WebSocketPair())
    const id=crypto.randomUUID()
    ws.accept()
    this.clients.set(id,ws)
    const cleanup=()=>{if(this.clients.delete(id)) this.engine.handleDisconnect(id)}
    ws.addEventListener('close',cleanup)
    ws.addEventListener('error',cleanup)
    let start=0,count=0
    ws.addEventListener('message',({data})=>{
      if(Date.now()-start>1000){start=Date.now();count=0}
      if(typeof data!=='string'||data.length>16384||++count>40) return ws.close(1008,'invalid')
      let seq,result
      try {
        const packet=JSON.parse(data)
        seq=packet[0]
        result=this.action(id,code,packet[1],packet[2])
      } catch {result={ok:false,error:'Dados inválidos.'}}
      this.send(id,['ack',seq,result])
    })
    return new Response(null,{status:101,webSocket:client})
  }
}
