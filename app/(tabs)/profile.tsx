import { ProfilePreferences } from "@/components/settings/ProfilePreferences";
import { Avatar } from "@/components/ui/Avatar";
import { Colors, Spacing, Typography } from "@/constants/theme";
import { useUserStore } from "@/store/user-store";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function ProfileScreen() {
  const { top } = useSafeAreaInsets();
  const profile = useUserStore(state => state.profile);

  return <View style={[styles.screen, { paddingTop: top }]}>
    <ScrollView contentContainerStyle={styles.content}>
      <Text accessibilityRole="header" style={styles.title}>Profile</Text>
      {profile && <View style={styles.identity}>
        <Avatar name={profile.displayName} imageUrl={profile.avatarUrl || undefined} color={profile.avatarColor} size="lg" />
        <View style={styles.identityText}>
          <Text style={styles.name}>{profile.displayName}</Text>
          {!!profile.username && <Text style={styles.username}>@{profile.username}</Text>}
        </View>
      </View>}
      <ProfilePreferences />
    </ScrollView>
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.surface.background },
  content: { padding: Spacing.lg, gap: Spacing.lg },
  title: { ...Typography.pageTitle, color: Colors.text.primary },
  identity: { flexDirection: "row", alignItems: "center", gap: Spacing.md },
  identityText: { flex: 1, gap: 2 },
  name: { ...Typography.headlineMedium, color: Colors.text.primary },
  username: { ...Typography.bodyMedium, color: Colors.text.secondary },
});
