import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { colors } from '@/theme/colors';

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.text,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textMuted,
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Відстежую',
          tabBarIcon: ({ focused, size }) => (
            <Ionicons name="time-outline" color={focused ? colors.accent : colors.textMuted} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="search"
        options={{
          title: 'Пошук',
          tabBarIcon: ({ focused, size }) => (
            <Ionicons name="search" color={focused ? colors.accent : colors.textMuted} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Налаштування',
          tabBarIcon: ({ focused, size }) => (
            <Ionicons name="settings-outline" color={focused ? colors.accent : colors.textMuted} size={size} />
          ),
        }}
      />
    </Tabs>
  );
}
