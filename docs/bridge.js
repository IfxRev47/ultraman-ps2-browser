if(window.parent!==window&&'serviceWorker' in navigator){
 navigator.serviceWorker.addEventListener('message',e=>{
  if(e.ports.length)window.parent.postMessage(e.data,location.origin,e.ports)
 })
}
