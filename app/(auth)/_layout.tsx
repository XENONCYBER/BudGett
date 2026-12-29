import { useColors } from "@/components/ui/BudgettTheme";
import { Stack } from 'expo-router';
import React from 'react';
import { useReducedMotion } from 'react-native-reanimated';

export const unstable_settings = { anchor: 'welcome' };

export default function AuthLayout() {
  const Colors = useColors();
  const reduceMotion = useReducedMotion();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: Colors.surface.background },
        animation: reduceMotion ? 'none' : 'slide_from_right',
      }}
    >
      <Stack.Screen name="welcome" />
      <Stack.Screen name="login" />
      <Stack.Screen name="signup" />
      <Stack.Screen name="profile-setup" />
    </Stack>
  );
}
