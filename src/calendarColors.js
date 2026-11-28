const DEFAULT_COLORS={day:'#087E89',night:'#57449B',off:'#216B46',training:'#295DA8',leave:'#946116',overtime:'#AC4B19',other:'#536273'};
const validColor=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
const colorKey=code=>'code:'+String(code||'').trim().toUpperCase();
function contrast(hex){if(!validColor(hex))return '#FFFFFF';const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);const l=.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];return (l+.05)/.05>=1.05/(l+.05)?'#000000':'#FFFFFF';}
function applyColor(visual,code,colors){if(!visual||visual.kind==='missing')return visual;const override=colors?.[colorKey(code)],base=colors?.[visual.kind];const bg=validColor(override)?override:validColor(base)?base:null;return bg?{...visual,bg,border:bg,fg:contrast(bg)}:visual;}
module.exports={DEFAULT_COLORS,validColor,colorKey,contrast,applyColor};
