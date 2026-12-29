import { useColors } from '@/components/ui/BudgettTheme';
import { Stack } from 'expo-router';
import React from 'react';
import { useReducedMotion } from 'react-native-reanimated';

export default function AccountsLayout() {
  const colors = useColors();
  const reduceMotion = useReducedMotion();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.surface.background },
        animation: reduceMotion ? 'none' : 'slide_from_right',
      }}
    />
  );
}
