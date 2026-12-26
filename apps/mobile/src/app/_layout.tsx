import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SettingsProvider } from '../storage/SettingsProvider';
import { ui } from '../theme/ui';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <SettingsProvider>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: ui.bg },
            headerTintColor: ui.text,
            headerShadowVisible: false,
            contentStyle: { backgroundColor: ui.bg },
          }}
        >
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="computer/index" options={{ title: 'Play the computer' }} />
          {/* Swiping back would fight with dragging pieces. */}
          <Stack.Screen name="computer/game" options={{ title: '', gestureEnabled: false }} />
          <Stack.Screen name="online/index" options={{ title: 'Play online' }} />
          <Stack.Screen name="online/[code]" options={{ title: 'Online game', gestureEnabled: false }} />
          <Stack.Screen name="join/[code]" options={{ title: 'Invitation' }} />
          <Stack.Screen name="local" options={{ title: 'Two players', gestureEnabled: false }} />
          <Stack.Screen name="settings" options={{ title: 'Board and pieces' }} />
        </Stack>
      </SettingsProvider>
    </SafeAreaProvider>
  );
}
