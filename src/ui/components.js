import React from 'react';
import {View, Text, TextInput, TouchableOpacity} from 'react-native';
import {C, S} from './theme';

function Button({
  title,
  onPress,
  secondary = false,
  disabled = false,
  danger = false,
}) {
  return (
    <TouchableOpacity
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      activeOpacity={0.75}
      style={[
        S.button,
        secondary && S.buttonSecondary,
        danger && S.buttonDanger,
        disabled && S.buttonDisabled,
      ]}
    >
      <Text
        style={[
          S.buttonText,
          secondary && {
            color: C.primary,
          },
          danger && {
            color: C.danger,
          },
        ]}
      >
        {title}
      </Text>
    </TouchableOpacity>
  );
}

function Field({ label, value, onChangeText, ...props }) {
  return (
    <View style={S.field}>
      <Text style={S.label}>{label}</Text>

      <TextInput
        style={S.input}
        value={String(value ?? '')}
        onChangeText={onChangeText}
        placeholderTextColor={C.muted}
        {...props}
      />
    </View>
  );
}

function Card({ children, style }) {
  return <View style={[S.card, style]}>{children}</View>;
}

function Chip({ text, active, onPress }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      style={[S.chip, active && S.chipActive]}
    >
      <Text style={[S.chipText, active && S.whiteText]}>{text}</Text>
    </TouchableOpacity>
  );
}

function Stat({ label, value, color = C.primary }) {
  return (
    <View style={S.stat}>
      <Text style={S.muted}>{label}</Text>

      <Text style={[S.statValue, { color }]}>{value}</Text>
    </View>
  );
}

export {Button, Field, Card, Chip, Stat};
