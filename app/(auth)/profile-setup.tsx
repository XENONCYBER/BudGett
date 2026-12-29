import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { Avatar } from '@/components/ui/Avatar';
import { GradientButton } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Shape, Spacing, Typography } from '@/constants/theme';
import { useAuthStore } from '@/store/auth-store';
import { useUserStore } from '@/store/user-store';
import React, { useState } from 'react';
import {
    Alert,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";

export default function ProfileSetupScreen() {
  const Colors = useColors();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const [username, setUsername] = useState('');
  const user = useAuthStore((s) => s.user);
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [errors, setErrors] = useState<{ 
    username?: string; 
    displayName?: string;
  }>({});
  
  const { createProfile, loading, checkUsernameAvailable } = useUserStore();

  const validateForm = async () => {
    const newErrors: typeof errors = {};
    
    if (!username) {
      newErrors.username = 'Username is required';
    } else if (username.length < 3) {
      newErrors.username = 'Username must be at least 3 characters';
    } else if (!/^[a-zA-Z0-9_]+$/.test(username)) {
      newErrors.username = 'Username can only contain letters, numbers, and underscores';
    } else {
      const isAvailable = await checkUsernameAvailable(username);
      if (!isAvailable) {
        newErrors.username = 'Username is already taken';
      }
    }
    
    if (!displayName) {
      newErrors.displayName = 'Display name is required';
    } else if (displayName.length < 2) {
      newErrors.displayName = 'Display name must be at least 2 characters';
    }
    
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleComplete = async () => {
    const isValid = await validateForm();
    if (!isValid) return;
    
    try {
      await createProfile({
        username: username.toLowerCase(),
        displayName,
        email: user?.email || '',
      });
    } catch (error: any) {
      Alert.alert('Setup Failed', error.message || 'Please try again');
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <KeyboardAvoidingView 
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.flex}
      >
        <ScrollView 
          style={styles.flex}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.content}>
            {/* Header */}
            <View style={styles.header}>
              <Text accessibilityRole="header" style={styles.title}>Set up your profile</Text>
              <Text style={styles.subtitle}>Choose the name friends will see in Budgett.</Text>
            </View>

            {/* Avatar Preview */}
            <View style={styles.avatarContainer}>
              <Avatar name={displayName || 'User'} size="xl" />
            </View>

            {/* Form */}
            <Input
              label="Username"
              placeholder="Enter a unique username"
              value={username}
              onChangeText={setUsername}
              error={errors.username}
              autoCapitalize="none"
              leftIcon={<MaterialCommunityIcons name="at" size={20} color={Colors.text.muted} />}
            />

            <Input
              label="Display Name"
              placeholder="How friends will see you"
              value={displayName}
              onChangeText={setDisplayName}
              error={errors.displayName}
              leftIcon={<MaterialCommunityIcons name="account-outline" size={20} color={Colors.text.muted} />}
            />

            {/* Info */}
            <View style={styles.infoCard}>
              <MaterialCommunityIcons name="information-outline" size={20} color={Colors.secondary.onContainer} />
              <Text style={styles.infoText}>
                Your username is how friends will find you. Choose wisely—it can&apos;t be changed easily!
              </Text>
            </View>

            {/* Spacer */}
            <View style={styles.flex} />

            {/* Complete Button */}
            <View style={{ paddingBottom: insets.bottom + Spacing.lg }}>
              <GradientButton
                title="Complete Setup"
                size="lg"
                loading={loading}
                onPress={handleComplete}
              />
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const useStyles = createThemedStyles(Colors => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.surface.background,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  content: {
    flex: 1,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.xxl,
  },
  header: {
    marginBottom: Spacing.xxl,
  },
  title: {
    ...Typography.headlineMedium,
    color: Colors.text.primary,
    marginBottom: Spacing.sm,
  },
  subtitle: {
    ...Typography.bodyLarge,
    color: Colors.text.secondary,
  },
  avatarContainer: {
    alignItems: 'center',
    marginBottom: Spacing.xxl,
  },
  infoCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: Colors.secondary.container,
    borderRadius: Shape.xl,
    padding: Spacing.lg,
    marginTop: Spacing.lg,
  },
  infoText: {
    ...Typography.bodySmall,
    color: Colors.secondary.onContainer,
    marginLeft: Spacing.md,
    flex: 1,
  },
}));
