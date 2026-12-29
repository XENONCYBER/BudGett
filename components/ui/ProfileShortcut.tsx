import { Avatar } from "@/components/ui/Avatar";
import { useUserStore } from "@/store/user-store";
import { router } from "expo-router";
import { Pressable, StyleSheet } from "react-native";

export function ProfileShortcut() {
    const profile = useUserStore(state => state.profile);
    return <Pressable accessibilityRole="button" accessibilityLabel="Open profile"
        onPress={() => router.navigate("/(tabs)/profile")}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
        <Avatar name={profile?.displayName || "Budgett"} imageUrl={profile?.avatarUrl || undefined}
            color={profile?.avatarColor} size="md" />
    </Pressable>;
}

const styles = StyleSheet.create({
    button: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
    pressed: { opacity: 0.76 },
});
