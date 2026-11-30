import React from 'react';
import {Text} from 'react-native';
import {S} from '../ui/theme';
import {Card, Button} from '../ui/components';
import {AppAlert as Alert} from '../NurseKaalAlert';

export default function ImportHistoryScreen({
  navigate,
  data,
  commit,
}) {
    return (
      <>
        <Text style={S.heading}>My imports</Text>
        <Button secondary title="Back to import" onPress={() => navigate('Import')} />

        <Text style={S.muted}>
          Your local import history. Removing history does not remove confirmed
          calendar shifts.
        </Text>

        {!data.imports.length && (
          <Card>
            <Text style={S.title}>No imports yet</Text>

            <Button
              title="Import schedule"
              onPress={() => navigate('Import')}
            />
          </Card>
        )}

        {data.imports.map(item => (
          <Card key={item.id}>
            <Text style={S.title}>{item.name}</Text>

            <Text style={S.muted}>
              {item.count} dates · {new Date(item.date).toLocaleDateString()}
            </Text>

            <Button
              secondary
              danger
              title="Remove history"
              onPress={() =>
                Alert.alert(
                  'Remove import history?',
                  'Saved calendar shifts will remain.',
                  [
                    {
                      text: 'Cancel',
                      style: 'cancel',
                    },
                    {
                      text: 'Remove',
                      onPress: () =>
                        commit({
                          ...data,
                          imports: data.imports.filter(
                            value => value.id !== item.id,
                          ),
                        }),
                    },
                  ],
                )
              }
            />
          </Card>
        ))}
      </>
    );
}
