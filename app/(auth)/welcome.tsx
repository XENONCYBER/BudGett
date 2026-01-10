import { Button, GradientButton } from '@/components/ui/Button';
import { Colors, Shape, Spacing, Typography } from '@/constants/theme';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function WelcomeScreen() {
  const insets = useSafeAreaInsets();
  
  return (
    <View style={[styles.container, { paddingTop: insets.top + Spacing.lg }]}>
      <View style={styles.content}>
        {/* Hero Section */}
        <View style={styles.hero}>
          {/* App Icon */}
          <View style={styles.iconContainer}>
            <View style={styles.iconBackground}>
              <Ionicons name="wallet-outline" size={48} color={Colors.primary.main} />
            </View>
          </View>

          {/* App Name */}
          <Text style={styles.title}>Budgett</Text>
          
          {/* Tagline */}
          <Text style={styles.tagline}>
            Split expenses with friends.{'\n'}Track spending effortlessly.
          </Text>

          {/* Feature highlights */}
          <View style={styles.features}>
            <FeatureItem 
              icon="people-outline" 
              title="Split with Friends"
              description="Easily divide expenses and track who owes what"
            />
            <FeatureItem 
              icon="analytics-outline" 
              title="Track Spending"
              description="See where your money goes each month"
            />
            <FeatureItem 
              icon="notifications-outline" 
              title="Stay Updated"
              description="Get notified when friends add you to expenses"
            />
          </View>
        </View>

        {/* CTA Buttons */}
        <View style={[styles.buttons, { paddingBottom: insets.bottom + Spacing.lg }]}>
          <GradientButton
            title="Get Started"
            size="lg"
            onPress={() => router.push('/(auth)/signup')}
          />
          <View style={{ height: Spacing.md }} />
          <Button
            title="I already have an account"
            variant="ghost"
            size="lg"
            onPress={() => router.push('/(auth)/login')}
          />
        </View>
      </View>
    </View>
  );
}

function FeatureItem({ 
  icon, 
  title, 
  description 
}: { 
  icon: keyof typeof Ionicons.glyphMap; 
  title: string; 
  description: string;
}) {
  return (
    <View style={styles.featureItem}>
      <View style={styles.featureIcon}>
        <Ionicons name={icon} size={20} color={Colors.primary.main} />
      </View>
      <View style={styles.featureText}>
        <Text style={styles.featureTitle}>{title}</Text>
        <Text style={styles.featureDesc}>{description}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.surface.background,
  },
  content: {
    flex: 1,
    paddingHorizontal: Spacing.xl,
  },
  hero: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconContainer: {
    marginBottom: Spacing.xl,
  },
  iconBackground: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: Colors.surface.container,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: Colors.primary.main,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 10,
    borderWidth: 1,
    borderColor: Colors.primary.main + '40',
  },
  title: {
    ...Typography.displayMedium,
    color: '#FFFFFF',
    marginBottom: Spacing.md,
  },
  tagline: {
    ...Typography.bodyLarge,
    color: Colors.text.secondary,
    textAlign: 'center',
    marginBottom: Spacing.xxl,
  },
  features: {
    width: '100%',
    gap: Spacing.lg,
  },
  featureItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface.container,
    padding: Spacing.lg,
    borderRadius: Shape.lg,
    borderWidth: 1,
    borderColor: Colors.outline,
  },
  featureIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.primary.main + '10',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.md,
  },
  featureText: {
    flex: 1,
  },
  featureTitle: {
    ...Typography.labelLarge,
    color: Colors.text.primary,
    marginBottom: 2,
  },
  featureDesc: {
    ...Typography.bodySmall,
    color: Colors.text.secondary,
  },
  buttons: {
    width: '100%',
  },
});
