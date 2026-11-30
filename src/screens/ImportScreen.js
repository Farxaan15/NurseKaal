import React from 'react';
import {Text, View, TouchableOpacity, ActivityIndicator} from 'react-native';
import {C, S} from '../ui/theme';
import {Card, Button, Field} from '../ui/components';
import {MONTHS, FULL_MONTHS} from '../ui/rosterConstants';
import ManualMonthEntry from '../ManualMonthEntry';

export default function ImportScreen({
  navigate,
  profile,
  busy,
  importFiles,
  importYear,
  importMonth,
  saving,
  openManualMonth,
  queued,
  setImportYear,
  setImportMonth,
  processFiles,
  setQueued,
}) {
    return (
      <>
        <Text style={S.heading}>Import schedule</Text>
        <Button secondary title="Import history" onPress={() => navigate('Files')} />

        <Text style={S.muted}>
          Private on-device extraction. No network required.
        </Text>

        {!!profile.id && !!profile.name && (
          <Card>
            <Text style={S.title}>Roster identity</Text>
            <Text style={S.label}>{profile.name}</Text>
            <Text style={S.muted}>Employee ID: {profile.id}</Text>
            <Text style={S.muted}>Manage your identity in Settings.</Text>
          </Card>
        )}

        <Button
          title="Choose monthly PDF or screenshots"
          disabled={busy}
          onPress={() => importFiles()}
        />

        {queued.length === 0 && (
          <ManualMonthEntry initialYear={importYear} initialMonth={importMonth} busy={busy||saving} onStart={openManualMonth}/>
        )}

        {queued.length > 0 && (
          <Card>
            <Text style={S.title}>{queued.length} selected file(s)</Text>

            {queued.map((file, index) => (
              <Text key={index} style={S.muted}>
                {file.name}
              </Text>
            ))}

            <Field
              label="Roster year"
              value={importYear}
              onChangeText={setImportYear}
              keyboardType="number-pad"
              editable={!busy}
            />

            <Text style={S.label}>Roster month</Text>

            <View style={S.monthGrid}>
              {MONTHS.map((label, index) => (
                <TouchableOpacity
                  key={label}
                  disabled={busy}
                  onPress={() => setImportMonth(String(index + 1))}
                  style={[
                    S.monthButton,
                    Number(importMonth) === index + 1 &&
                      S.monthButtonActive,
                  ]}
                >
                  <Text
                    style={[
                      S.chipText,
                      Number(importMonth) === index + 1 && S.whiteText,
                    ]}
                  >
                    {label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={S.muted}>
              Selected period: {FULL_MONTHS[Number(importMonth) - 1]}{' '}
              {importYear}
            </Text>

            <Text style={S.muted}>
              Select the month printed on the document.
            </Text>
            {busy && (
              <View style={S.processing}>
                <ActivityIndicator size="large" color={C.primary} />

                <Text style={S.label}>Reading your schedule...</Text>

                <Text style={S.muted}>All processing is local.</Text>
              </View>
            )}

            <Button
              title={busy ? 'Extracting...' : 'Extract locally'}
              disabled={busy}
              onPress={() => processFiles()}
            />

            <Button
              secondary
              title="Cancel selection"
              disabled={busy}
              onPress={() => setQueued([])}
            />
          </Card>
        )}

        <Card>
          <Text style={S.title}>Share from WhatsApp</Text>

          <Text style={S.muted}>1. Open the monthly hospital roster.</Text>

          <Text style={S.muted}>2. Tap Share.</Text>

          <Text style={S.muted}>3. Select NurseKaal.</Text>

          <Text style={S.muted}>4. Review and save your schedule.</Text>
        </Card>

        <Card style={S.privacyCard}>
          <Text style={S.title}>Private extraction</Text>

          <Text style={S.muted}>
            Your roster documents are processed on your phone, not uploaded. Add or edit duty areas directly in Calendar. 
           
          </Text>
        </Card>
      </>
    );
}
