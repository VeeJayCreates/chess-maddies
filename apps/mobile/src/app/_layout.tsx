import { Stack, type ErrorBoundaryProps } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AccountProvider } from '../account/AccountProvider';
import { Message } from '../components/Message';
import { SettingsProvider } from '../storage/SettingsProvider';
import { ui } from '../theme/ui';

/** Shown instead of a blank screen if something unexpected breaks. Games are saved after every move. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  console.error(error);
  return (
    <View style={{ flex: 1, backgroundColor: ui.bg }}>
      <Message title="Something went wrong" detail="Your games are saved." actions={[['Try again', retry]]} />
    </View>
  );
}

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
          <Stack.Screen name="licences" options={{ title: 'Licences' }} />
          <Stack.Screen name="settings" options={{ title: 'Board and pieces' }} />
        </Stack>
        </AccountProvider>
      </SettingsProvider>
    </SafeAreaProvider>
  );
}
