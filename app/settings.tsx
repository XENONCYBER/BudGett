import { ProfilePreferences } from "@/components/settings/ProfilePreferences";
import { SettingsPage } from "@/components/ui/SettingsPage";

export default function SettingsScreen() {
  return <SettingsPage title="Settings">
    <ProfilePreferences />
  </SettingsPage>;
}
