type Listener=(data:any)=>void
const offline={ok:false,error:'Falha de conexão. Tente novamente.'}

export class TierSocket {
  connected=true
  private listeners=new Map<string,Listener>()
  private pending=new Map<number,Listener>()
  private seq=0
  private ws?:WebSocket
  private active=false
  private retry?:number
  private delay=600
  private disposed=false

  constructor(){
    queueMicrotask(()=>{if(!this.disposed)this.notify('connect')})
  }

  on(name:string,listener:Listener){this.listeners.set(name,listener)}
  private notify(name:string,value?:unknown){this.listeners.get(name)?.(value)}
  private reset(){
    clearTimeout(this.retry)
    const old=this.ws
    this.ws=undefined
    this.active=false
    old?.close()
    const callbacks=[...this.pending.values()]
    this.pending.clear()
    callbacks.forEach(cb=>cb(offline))
  }
  disconnect(){this.disposed=true;this.reset()}

  private send(event:string,data:any,ack:Listener){
    const ws=this.ws
    if(ws?.readyState!==WebSocket.OPEN)return ack(offline)
    const seq=++this.seq
    const timer=window.setTimeout(()=>{
      if(this.pending.delete(seq)){ack(offline);ws.close()}
    },10000)
    this.pending.set(seq,result=>{clearTimeout(timer);ack(result)})
    ws.send(JSON.stringify([seq,event,data]))
  }

  private open(code:string,event:string,payload:any,ack:Listener){
    const restoring=this.active
    this.reset()
    this.active=restoring
    const ws=new WebSocket('wss://tierlist-live.eduardostuhrengineer.workers.dev/live/'+code)
    this.ws=ws
    let opened=false
    const timeout=window.setTimeout(()=>ws.close(),12000)
    ws.onopen=()=>{
      clearTimeout(timeout)
      if(ws!==this.ws)return
      opened=true
      this.send(event,payload,result=>{
        if(result.ok){this.active=true;this.delay=600}
        else if(result!==offline)this.reset()
        ack(result)
      })
    }
    ws.onmessage=e=>{
      if(ws!==this.ws)return
      const [event,value,result]=JSON.parse(e.data)
      if(event==='ack'){
        const cb=this.pending.get(value)
        this.pending.delete(value)
        cb?.(result)
      } else this.notify(event,value)
    }
    ws.onclose=()=>{
      clearTimeout(timeout)
      if(ws!==this.ws)return
      const retry=this.active
      this.reset()
      if(!opened)ack(offline)
      if(retry&&!this.disposed){
        this.connected=false
        this.notify('disconnect')
        this.retry=window.setTimeout(()=>{
          this.active=true
          this.connected=true
          this.notify('connect')
        },this.delay)
        this.delay=Math.min(5000,this.delay*2)
      }
    }
  }

  emit(event:string,arg:any,callback?:Listener){
    const ack=typeof arg==='function'?arg:callback??(()=>{})
    const data=typeof arg==='function'?{}:arg
    if(['room:create','room:join','room:reconnect'].includes(event)){
      const alphabet='ABCDEFGHJKMNPQRSTUVWXYZ23456789'
      const code=event==='room:create'?Array.from(crypto.getRandomValues(new Uint8Array(5)),n=>alphabet[n%alphabet.length]).join(''):data.code
      if(!/^[A-Z0-9]{5}$/.test(code))return ack({ok:false,error:'Use o código de cinco caracteres.'})
      return this.open(code,event,data,ack)
    }
    if(event==='room:leave'){
      this.active=false
      return this.send(event,data,res=>{this.reset();ack(res)})
    }
    this.send(event,data,ack)
  }
}
