import type { ConfigContext, ExpoConfig } from "expo/config";
import type { WithAndroidWidgetsParams } from "react-native-android-widget";

const BACKGROUND = "#0B0B0F";
const ACCENT = "#E50914";

const widgetConfig: WithAndroidWidgetsParams = {
  widgets: [
    {
      name: "NextRelease",
      label: "Найближча прем’єра",
      description: "Показує найближчий реліз зі списку відстежуваних",
      minWidth: "250dp",
      minHeight: "110dp",
      targetCellWidth: 4,
      targetCellHeight: 2,
      // Android не дозволяє частіше ніж раз на 30 хв
      updatePeriodMillis: 1_800_000,
    },
  ],
};

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: "Release Tracker",
  slug: "release-tracker",
  version: "1.0.0",
  scheme: "releasetracker",
  orientation: "portrait",
  icon: "./assets/icon.png",
  userInterfaceStyle: "dark",
  backgroundColor: BACKGROUND,
  ios: {
    supportsTablet: true,
    bundleIdentifier: "com.releasetracker.app",
  },
  android: {
    package: "com.releasetracker.app",
    adaptiveIcon: {
      backgroundColor: BACKGROUND,
      foregroundImage: "./assets/android-icon-foreground.png",
      backgroundImage: "./assets/android-icon-background.png",
      monochromeImage: "./assets/android-icon-monochrome.png",
    },
    permissions: [
      "android.permission.READ_CALENDAR",
      "android.permission.WRITE_CALENDAR",
      "android.permission.POST_NOTIFICATIONS",
    ],
    predictiveBackGestureEnabled: false,
  },
  plugins: [
    "expo-dev-client",
    "expo-router",
    [
      "expo-splash-screen",
      {
        image: "./assets/splash-icon.png",
        imageWidth: 200,
        resizeMode: "contain",
        backgroundColor: BACKGROUND,
      },
    ],
    [
      "expo-notifications",
      {
        color: ACCENT,
        defaultChannel: "releases",
      },
    ],
    [
      "expo-calendar",
      {
        calendarPermission: "Додаток додає дати прем’єр у ваш календар.",
      },
    ],
    "expo-system-ui",
    "expo-image",
    "expo-sharing",
    "expo-background-task",
    ["react-native-android-widget", widgetConfig],
  ],
  experiments: {
    typedRoutes: true,
  },

  extra: {
    ...config.extra,
    eas: {
      projectId: "891b6cd6-d7a5-4d09-9681-35448f175377",
    },
  },
});
