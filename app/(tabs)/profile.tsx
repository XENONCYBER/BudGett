import { ChromeContent, ScrollHeader, useScrollChrome } from "@/components/navigation/ScrollChrome";
import { createThemedStyles } from "@/components/ui/BudgettTheme";
import { ProfilePreferences } from "@/components/settings/ProfilePreferences";
import { Avatar } from "@/components/ui/Avatar";
import { Shape, Spacing, Typography } from "@/constants/theme";
import { useUserStore } from "@/store/user-store";
import { ScrollView, StyleSheet, Text, View } from "react-native";

export default function ProfileScreen() {
  const styles = useStyles();
  const chrome = useScrollChrome(true);
  const profile = useUserStore(state => state.profile);

  return <View style={styles.screen}>
    <ChromeContent chrome={chrome}>
      <ScrollView onScroll={chrome.onScroll} scrollEventThrottle={32}
        contentContainerStyle={[styles.content, { paddingTop: chrome.headerHeight, paddingBottom: chrome.bottomPadding }]}>
        {profile && <View style={styles.identity}>
          <Avatar name={profile.displayName} imageUrl={profile.avatarUrl || undefined} color={profile.avatarColor} size="lg" />
          <View style={styles.identityText}>
            <Text style={styles.name}>{profile.displayName}</Text>
            {!!profile.username && <Text style={styles.username}>@{profile.username}</Text>}
          </View>
        </View>}
        <ProfilePreferences />
      </ScrollView>
    </ChromeContent>
    <ScrollHeader chrome={chrome}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>Profile</Text>
      </View>
    </ScrollHeader>
  </View>;
}

const useStyles = createThemedStyles(Colors => StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.surface.background },
  content: { padding: Spacing.lg, gap: Spacing.lg },
  header: { flexDirection: "row", alignItems: "center", gap: Spacing.md, paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm },
  title: { ...Typography.pageTitle, flex: 1, color: Colors.text.primary },
  identity: { flexDirection: "row", alignItems: "center", gap: Spacing.md, backgroundColor: Colors.primary.container,
    borderRadius: Shape.xxl, padding: Spacing.lg },
  identityText: { flex: 1, gap: 2 },
  name: { ...Typography.headlineMedium, color: Colors.primary.onContainer },
  username: { ...Typography.bodyMedium, color: Colors.primary.onContainer },
}));
