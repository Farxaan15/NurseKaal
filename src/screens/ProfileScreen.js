import React from 'react';
import {Text, StatusBar} from 'react-native';
import {KeyboardAwareLayout, KeyboardAwareScrollView} from '../ui/KeyboardAware';
import {SafeAreaView} from 'react-native-safe-area-context';
import {S} from '../ui/theme';
import {Card, Button, Field} from '../ui/components';

export default function ProfileScreen({
  setup,
  queued,
  setProfileDraft,
  profileSaving,
  saveProfile,
  cancelProfile,
  profileComplete,
  hasSavedShifts,
}) {
    return (
      <SafeAreaView style={S.screen} edges={['top', 'bottom', 'left', 'right']}>
        <StatusBar barStyle="dark-content" />
        <KeyboardAwareLayout>
        <KeyboardAwareScrollView
          contentContainerStyle={S.content}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={S.brand}>NurseKaal</Text>

          <Text style={S.tagline}>YOUR SHIFT. YOUR PEACE OF MIND.</Text>

          <Text style={S.heading}>{profileComplete ? 'Edit roster identity' : 'Set up roster identity'}</Text>

          <Text style={S.muted}>
            Enter the employee ID and full name printed on your roster. NurseKaal uses your employee ID to find your row and your name to confirm it, so only your shifts are extracted from the document on your phone. Your ID stays on this device. We remember your roster identity for future imports.
          </Text>

          {queued.length > 0 && (
            <Card>
              <Text style={S.title}>{queued.length} document(s) ready</Text>

              <Text style={S.muted}>
                Your selected documents will be waiting after setup.
              </Text>
            </Card>
          )}

          <Card>
            <Field
              label="Employee ID *"
              value={setup.id}
              onChangeText={id =>
                setProfileDraft({
                  ...setup,
                  id,
                })
              }
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="Employee ID from roster"
            />

            <Field
              label="Full roster name *"
              value={setup.name}
              onChangeText={name =>
                setProfileDraft({
                  ...setup,
                  name,
                })
              }
              placeholder="Name as printed"
            />

            {!profileComplete && hasSavedShifts && (
              <Text style={S.warningText}>
                You already have shifts on this phone. Save only if those shifts belong to the employee entered above. Saving links your existing local schedule to this identity.
              </Text>
            )}

            <Button
              title={profileSaving ? 'Saving...' : !profileComplete && hasSavedShifts ? 'Link schedule and save profile' : 'Save profile and continue'}
              disabled={profileSaving}
              onPress={saveProfile}
            />

            <Button
              secondary
              title="Cancel"
              disabled={profileSaving}
              onPress={cancelProfile}
            />
          </Card>
        </KeyboardAwareScrollView>
        </KeyboardAwareLayout>
      </SafeAreaView>
    );
}
