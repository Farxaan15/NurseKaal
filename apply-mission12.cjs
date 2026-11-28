const fs=require('node:fs'),path=require('node:path');
let babel,ts;try{babel=require('@babel/parser');}catch{try{ts=require('typescript');}catch{throw Error('Install project dependencies before running this installer.');}}
const read=f=>fs.readFileSync(f,'utf8');
function imports(source,file){
 if(babel){const ast=babel.parse(source,{sourceType:'unambiguous',plugins:['jsx',...( /\.tsx?$/.test(file)?['typescript']:[])]});return ast.program.body.filter(x=>x.type==='ImportDeclaration'&&x.source.value==='react-native').map(x=>({start:x.start,end:x.end,specs:x.specifiers.map(sp=>({start:sp.start,end:sp.end,name:sp.type==='ImportSpecifier'?sp.imported.name:null,local:sp.local.name,named:sp.type==='ImportSpecifier'}))}));}
 const ast=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,/\.tsx?$/.test(file)?ts.ScriptKind.TSX:ts.ScriptKind.JSX);if(ast.parseDiagnostics.length)throw Error('Syntax error: '+file);
 return ast.statements.filter(x=>ts.isImportDeclaration(x)&&x.moduleSpecifier.text==='react-native').map(x=>{const c=x.importClause,b=c?.namedBindings;return {start:x.getStart(ast),end:x.end,specs:[...(c?.name?[{start:c.name.getStart(ast),end:c.name.end,name:null,local:c.name.text,named:false}]:[]),...(b&&ts.isNamedImports(b)?b.elements.map(sp=>({start:sp.getStart(ast),end:sp.end,name:(sp.propertyName||sp.name).text,local:sp.name.text,named:true})):b?[{start:b.getStart(ast),end:b.end,name:null,local:b.name.text,named:false}]:[])]};});
}
function walk(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):/\.[jt]sx?$/.test(e.name)?[path.join(dir,e.name)]:[]);}
function migrate(source,file){
 const changes=[];let added=[];
 const target=path.resolve('src/NurseKaalAlert.js');let rel=path.relative(path.dirname(path.resolve(file)),target).replace(/\\/g,'/').replace(/\.js$/,'');if(!rel.startsWith('.'))rel='./'+rel;
 for(const im of imports(source,file)){
  const alerts=im.specs.filter(sp=>sp.named&&sp.name==='Alert');if(!alerts.length)continue;
  const others=im.specs.filter(sp=>!alerts.includes(sp));const names=others.filter(x=>x.named).map(x=>source.slice(x.start,x.end));const defaults=others.filter(x=>!x.named).map(x=>source.slice(x.start,x.end));
  const parts=[...defaults,...(names.length?[`{${names.join(', ')}}`]:[])];
  changes.push({start:im.start,end:im.end,text:parts.length?`import ${parts.join(', ')} from 'react-native';`:''});
  added.push(...alerts.map(x=>`import {AppAlert as ${x.local}} from '${rel}';`));
 }
 let result=source;for(const c of changes.reverse())result=result.slice(0,c.start)+c.text+result.slice(c.end);
 if(added.length)result=added.join('\n')+'\n'+result;
 return result;
}
function install(){
 const app='App.js';if(!fs.existsSync(app)||!fs.existsSync('src/NurseKaalAlert.js'))throw Error('Extract ZIP into the project root first.');
 const files=[app,...walk('src')].filter(f=>path.basename(f)!=='NurseKaalAlert.js');
 const updates=new Map();for(const file of files){const original=read(file);let next=migrate(original,file);
  if(file===app&&!next.includes('function NurseKaalRoot()')){
   const anchor='export default function App()';if(next.split(anchor).length!==2)throw Error('App export anchor missing or ambiguous; no files changed.');
   next=next.replace(anchor,'function App()');next="import {NurseKaalAlertHost} from './src/NurseKaalAlert';\n"+next+"\nexport default function NurseKaalRoot(){return <><App/><NurseKaalAlertHost/></>;}\n";
  }
  if(next!==original){imports(next,file);updates.set(file,next);}
 }
 for(const [file,next] of updates)fs.writeFileSync(file,next);
 console.log(`NurseKaal alert migration: ${updates.size} source files updated. Native dialogs remain untouched.`);
 // Detect remaining direct native patterns, without silently changing unfamiliar code.
 for(const file of files){const s=read(file);if(/require\(['"]react-native['"]\)|\b(?:global\.)?alert\s*\(/.test(s.replace(/\b\w+\.alert\s*\(/g,'')))console.log('Review nonstandard alert usage (if any): '+file);}
}
if(require.main===module)install();module.exports={migrate};
