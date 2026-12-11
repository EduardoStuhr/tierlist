export function onRequestGet({params}) {
  if(!/^[A-Z0-9]{5}$/.test(params.code)) return Response.json({exists:false,playerCount:0})
  return fetch('https://tierlist-live.eduardostuhrengineer.workers.dev/api/rooms/'+params.code)
}
