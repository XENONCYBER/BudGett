import { useColors } from "@/components/ui/BudgettTheme";
import { lazy, Suspense, type ComponentProps } from "react";
import { ActivityIndicator } from "react-native";

const Calendar = lazy(() => import("react-native-calendars").then(({ Calendar }) => ({ default: Calendar })));

export function DateCalendar({ raised = false, ...props }: Omit<ComponentProps<typeof Calendar>, "theme"> & { raised?: boolean }) {
  const colors = useColors();
  return <Suspense fallback={<ActivityIndicator accessibilityLabel="Loading calendar" color={colors.primary.main} />}>
    <Calendar {...props} theme={{
      calendarBackground: raised ? colors.surface.containerHigh : colors.surface.container,
      monthTextColor: colors.text.primary, dayTextColor: colors.text.primary,
      textSectionTitleColor: colors.text.secondary, textDisabledColor: colors.text.muted,
      todayTextColor: colors.primary.main, arrowColor: colors.primary.main,
      selectedDayBackgroundColor: colors.primary.main, selectedDayTextColor: colors.primary.onMain,
    }} />
  </Suspense>;
}
