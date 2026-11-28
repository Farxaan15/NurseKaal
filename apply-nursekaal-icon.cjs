const fs = require('node:fs');
const path = require('node:path');
const root = __dirname;
const manifest = path.join(root, 'android', 'app', 'src', 'main', 'AndroidManifest.xml');
const res = path.join(root, 'android', 'app', 'src', 'main', 'res');
const required = ['drawable/nursekaal_icon_background.xml','drawable/nursekaal_icon_foreground.xml','drawable/nursekaal_icon_monochrome.xml'];
for (const density of ['mdpi','hdpi','xhdpi','xxhdpi','xxxhdpi']) {
  for (const name of ['nursekaal_launcher','nursekaal_launcher_round']) required.push(`mipmap-${density}/${name}.png`);
}
for (const version of [26,33]) {
  for (const name of ['nursekaal_launcher','nursekaal_launcher_round']) required.push(`mipmap-anydpi-v${version}/${name}.xml`);
}
for (const p of required) if (!fs.existsSync(path.join(res,p))) throw new Error(`Missing icon resource: ${p}. Extract the entire ZIP into the project root.`);
if (!fs.existsSync(manifest)) throw new Error('AndroidManifest.xml not found. Extract into the NurseKaal project root.');
const original = fs.readFileSync(manifest,'utf8');
const matches = [...original.matchAll(/<application\b[^>]*>/g)];
if (matches.length !== 1) throw new Error('Expected exactly one application opening tag. No changes made.');
let tag = matches[0][0];
for (const [attr, oldName, newName] of [['icon','ic_launcher','nursekaal_launcher'],['roundIcon','ic_launcher_round','nursekaal_launcher_round']]) {
  const pattern = new RegExp(`\\bandroid:${attr}\\s*=\\s*(["'])(.*?)\\1`, 'g');
  const values = [...tag.matchAll(pattern)];
  if (values.length > 1) throw new Error(`Duplicate android:${attr}. No changes made.`);
  const next = `@mipmap/${newName}`;
  if (values.length === 0) {
    const insert = ` android:${attr}="${next}"`;
    tag = tag.replace(/\s*\/?\>$/, suffix => insert + suffix);
  } else if (values[0][2] === next) {
    continue;
  } else if (values[0][2] === `@mipmap/${oldName}`) {
    tag = tag.replace(pattern, `android:${attr}="${next}"`);
  } else {
    throw new Error(`Unexpected android:${attr}=${values[0][2]}. No changes made; review your custom icon first.`);
  }
}
const updated = original.slice(0,matches[0].index) + tag + original.slice(matches[0].index+matches[0][0].length);
if (updated === original) console.log('NurseKaal launcher icons already configured. No changes needed.');
else { fs.writeFileSync(manifest,updated,'utf8'); console.log('NurseKaal launcher icons configured. Only the application icon references were changed.'); }
