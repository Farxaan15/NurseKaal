// Small FIFO shared by all React Native screens. No native API patching.
function createAlertQueue(){
 let current=null,waiting=[],seq=0;const listeners=new Set();
 const publish=()=>listeners.forEach(fn=>fn());
 function push(title,message,buttons,options){
  const supplied=Array.isArray(buttons)&&buttons.length?buttons:[{text:'OK'}];
  const item={id:++seq,title:String(title??''),message:String(message??''),buttons:supplied.map(b=>({...b,text:String(b?.text||'OK')})),options:options||{}};
  if(current)waiting.push(item);else{current=item;publish();}return item.id;
 }
 function finish(id,index){
  if(!current||current.id!==id)return null;
  const item=current;
  if(index===null&&item.options.cancelable!==true)return null;
  if(index!==null&&(!Number.isInteger(index)||index<0||index>=item.buttons.length))return null;
  current=waiting.shift()||null;publish();
  return {callback:index===null?item.options.onDismiss:item.buttons[index].onPress};
 }
 return {push,finish,getSnapshot:()=>current,subscribe:fn=>{listeners.add(fn);return()=>listeners.delete(fn);}};
}
module.exports={createAlertQueue};
