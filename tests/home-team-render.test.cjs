const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
function read(file) { return fs.readFileSync(path.join(root, file), 'utf8'); }
function rawWhitespace(source, file) {
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JSX);
  assert.equal(ast.parseDiagnostics.length, 0, file + ' must parse');
  const found = [];
  function visit(node) {
    if (ts.isJsxText(node)) {
      const raw = source.slice(node.pos, node.end);
      const parent = node.parent;
      const tag = ts.isJsxElement(parent) ? parent.openingElement.tagName.getText(ast) : 'fragment';
      // Whitespace on a single line is a real JSX text child. Newline-only indentation is not.
      if (!['Text', 'Hint', 'Title'].includes(tag) && /^[\t ]+$/.test(raw)) {
        found.push(tag + ':' + (ast.getLineAndCharacterOfPosition(node.pos).line + 1));
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(ast);
  return found;
}
test('raw JSX space detector catches original group-tab failure', () => {
  assert.equal(rawWhitespace('const x = <View>{a} {b}</View>;', 'fixture.jsx').length, 1);
  assert.deepEqual(rawWhitespace('const x = <View>{a}\n{b}</View>;', 'fixture.jsx'), []);
  assert.deepEqual(rawWhitespace('const x = <Text>{a} {b}</Text>;', 'fixture.jsx'), []);
});
test('group and Connect screens do not render standalone JSX whitespace', () => {
  for (const file of ['src/TeamGroups.js', 'src/ConnectHome.js']) {
    assert.deepEqual(rawWhitespace(read(file), file), [], file);
  }
});
test('Home is focused on upcoming shifts and wake-up plan', () => {
  const source = read('src/screens/HomeScreen.js');
  assert.doesNotMatch(source, /Today's schedule|todayShift|No clinical assignment saved|Duty area not assigned yet/);
  assert.match(source, /next confirmed shift/i);
  assert.match(source, /Wake-up plan/);
  assert.match(source, /countdownText/);
  assert.deepEqual(rawWhitespace(source, 'HomeScreen.jsx'), []);
});
