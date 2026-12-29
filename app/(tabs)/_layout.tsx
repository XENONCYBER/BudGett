import { DockBlurProvider } from "@/components/navigation/ScrollChrome";
import { useColors } from "@/components/ui/BudgettTheme";
import { FloatingTabBar } from "@/components/navigation/FloatingTabBar";
import { Tabs } from "expo-router/js-tabs";
import React from "react";

export default function TabLayout() {
  const Colors = useColors();
  return (
    <DockBlurProvider>
      <Tabs
        backBehavior="history"
        tabBar={(props) => <FloatingTabBar {...props} />}
        screenOptions={{
          headerShown: false,
          tabBarShowLabel: true,
          animation: "none",
          sceneStyle: { backgroundColor: Colors.surface.background },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: "Home",
          }}
        />
        <Tabs.Screen name="accounts" options={{ title: "Accounts", href: null }} />
        <Tabs.Screen
          name="friends"
          options={{
            title: "People",
          }}
        />
        <Tabs.Screen
          name="activity"
          options={{
            title: "Activity",
          }}
        />
        <Tabs.Screen
          name="stats"
          options={{
            title: "Stats",
          }}
        />
        <Tabs.Screen name="budgets" options={{ title: "Budgets" }} />
        <Tabs.Screen name="person/[id]" options={{ href: null }} />
        <Tabs.Screen name="settle/index" options={{ href: null }} />
        <Tabs.Screen name="settle/[friendId]" options={{ href: null }} />
        <Tabs.Screen name="category/[key]" options={{ href: null }} />
        <Tabs.Screen
          name="profile"
          options={{
            title: "Profile",
            href: null,
          }}
        />
      </Tabs>
    </DockBlurProvider>
  );
}
