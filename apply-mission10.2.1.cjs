const fs = require('node:fs');
const path = require('node:path');
const file = path.join(__dirname, 'App.js');
const raw = fs.readFileSync(file, 'utf8');
let app = raw.replace(/\r\n/g, '\n');
const marker = 'function calendarCellLabel(shift) {';
if (app.includes(marker)) {
  if (!['label="Personal display label (optional)"','title="Keep text and mark as OFF"','displayLabel: reviewedImport.type'].every(s => app.includes(s))) throw Error('Partial custom label integration; no changes written.');
  console.log('Mission 10.2.1 already applied.');
  process.exit(0);
}
function one(a,b) {
  if (app.split(a).length !== 2) throw Error('Missing or ambiguous App.js anchor: '+a+'; no changes written.');
  app = app.replace(a,b);
}
one('function validDate(value) {',`function calendarCellLabel(shift) {
  if (!shift) return '—';
  return String(shift.displayLabel || '').trim() || displayCode(shift.code);
}

function validDate(value) {`);
one("          ...draft,\n          code,\n          area: String(draft.area || '').trim(),", "          ...draft,\n          code,\n          displayLabel: Array.from(String(draft.displayLabel || '').trim()).slice(0, 24).join(''),\n          area: String(draft.area || '').trim(),");
one("          code: reviewedImport.type === 'daily' && old ? old.code : code,", "          code: reviewedImport.type === 'daily' && old ? old.code : code,\n          displayLabel: reviewedImport.type === 'daily' || old?.code === code\n            ? old?.displayLabel || '' : '',");
one("                    numberOfLines={1}\n                    adjustsFontSizeToFit\n                    minimumFontScale={0.8}\n                    style={[\n                      S.calendarShiftCode,", "                    numberOfLines={shift?.displayLabel ? 2 : 1}\n                    adjustsFontSizeToFit\n                    minimumFontScale={0.7}\n                    style={[\n                      S.calendarShiftCode,");
one("                      String(\n                        shift\n                          ? displayCode(shift.code)\n                          : '—'\n                      ).length >= 4", "                      calendarCellLabel(shift).length >= 4");
one("                    {shift\n                      ? displayCode(shift.code)\n                      : '—'}", "                    {calendarCellLabel(shift)}");
one('                {selectedVisual.label}\n              </Text>', '                {selectedVisual.label}\n              </Text>\n              {!!draft.displayLabel && <Text style={S.muted}>{draft.displayLabel}</Text>}');
// When the underlying duty changes, clear its old presentation label.
one("                      ...previous,\n                      code,\n                    }))", "                      ...previous,\n                      displayLabel: normalizeCode(previous.code) === code ? previous.displayLabel : '',\n                      code,\n                    }))");
one("                ...previous,\n                code: code.toUpperCase(),", "                ...previous,\n                displayLabel: normalizeCode(previous.code) === normalizeCode(code) ? previous.displayLabel : '',\n                code: code.toUpperCase(),");
one('            label="Custom shift code"\n            value={draft.code}', '            label="Actual shift code"\n            value={draft.code}');
one('          <Field\n            label="Duty area"\n            value={draft.area || \'\'}',`          <Field
            label="Personal display label (optional)"
            value={draft.displayLabel || ''}
            placeholder="e.g. 😴 OFF, ☕ Rest, 🌙 N"
            onChangeText={displayLabel =>
              setDraft(previous => ({...previous, displayLabel}))
            }
            maxLength={48}
            autoCapitalize="none"
          />
          <Text style={S.muted}>
            The actual shift code controls alarms and cloud sharing. The personal label only changes this device's calendar appearance. Use short labels without private details.
          </Text>
          {classify(normalizeCode(draft.code), profile.codes).kind === 'unknown' && !!normalizeCode(draft.code) && (
            <Button
              secondary
              title="Keep text and mark as OFF"
              onPress={() => setDraft(previous => ({
                ...previous,
                displayLabel: previous.displayLabel || previous.code,
                code: '/',
              }))}
            />
          )}
          <Field
            label="Duty area"
            value={draft.area || ''}`);
fs.writeFileSync(file, raw.includes('\r\n') ? app.replace(/\n/g,'\r\n') : app, 'utf8');
console.log('Mission 10.2.1 applied. No roster data changed.');
