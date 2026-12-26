import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AccountProvider } from '../account/AccountProvider';
import { SettingsProvider } from '../storage/SettingsProvider';
import { ui } from '../theme/ui';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <SettingsProvider>
        <AccountProvider>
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
          <Stack.Screen name="mini/index" options={{ title: 'Mini Chess' }} />
          <Stack.Screen name="mini/game" options={{ title: '', gestureEnabled: false }} />
          <Stack.Screen name="online/index" options={{ title: 'Play online' }} />
          <Stack.Screen name="online/[code]" options={{ title: 'Online game', gestureEnabled: false }} />
          <Stack.Screen name="join/[code]" options={{ title: 'Invitation' }} />
          <Stack.Screen name="local" options={{ title: 'Two players', gestureEnabled: false }} />
          <Stack.Screen name="account" options={{ title: 'Your account' }} />
          <Stack.Screen name="leaderboard" options={{ title: 'Leaderboard' }} />
          <Stack.Screen name="sign-in" options={{ title: '' }} />
          <Stack.Screen name="settings" options={{ title: 'Board and pieces' }} />
        </Stack>
        </AccountProvider>
      </SettingsProvider>
    </SafeAreaProvider>
  );
}
