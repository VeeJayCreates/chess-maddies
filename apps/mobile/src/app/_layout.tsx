// One by one: importing a whole family would put all its weights in the app.
import { Figtree_400Regular } from '@expo-google-fonts/figtree/400Regular';
import { Figtree_500Medium } from '@expo-google-fonts/figtree/500Medium';
import { Figtree_600SemiBold } from '@expo-google-fonts/figtree/600SemiBold';
import { Figtree_700Bold } from '@expo-google-fonts/figtree/700Bold';
import { Gloock_400Regular } from '@expo-google-fonts/gloock/400Regular';
import { useFonts } from 'expo-font';
import { Stack, type ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AccountProvider } from '../account/AccountProvider';
import { Message } from '../components/Message';
import { PointsProvider } from '../points/PointsProvider';
import { prepareSounds } from '../sound/feedback';
import { SettingsProvider } from '../storage/SettingsProvider';
import { font, ui } from '../theme/ui';

/** Shown instead of a blank screen if something unexpected breaks. Games are saved after every move. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  console.error(error);
  return (
    <View style={{ flex: 1, backgroundColor: ui.bg }}>
      <Message title="Something went wrong" detail="Your games are saved." actions={[['Try again', retry]]} />
    </View>
  );
}

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsReady, fontsFailed] = useFonts({
    Figtree_400Regular, Figtree_500Medium, Figtree_600SemiBold, Figtree_700Bold, Gloock_400Regular,
  });
  const ready = fontsReady || fontsFailed !== null;
  useEffect(prepareSounds, []);
  useEffect(() => {
    if (ready) SplashScreen.hide();
  }, [ready]);
  // The start-up picture stays until then. A missing typeface shouldn't stop anyone playing.
  if (!ready) return null;

  return (
    <SafeAreaProvider>
      <SettingsProvider>
        <AccountProvider>
        <PointsProvider>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: ui.bgTop },
            headerTintColor: ui.text,
            headerTitleStyle: { fontFamily: font.semi, fontSize: 18 },
            headerBackButtonDisplayMode: 'minimal',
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
          <Stack.Screen name="learn/index" options={{ title: 'Learn chess' }} />
          <Stack.Screen name="learn/[id]" options={{ title: '', gestureEnabled: false }} />
          <Stack.Screen name="puzzles/index" options={{ title: 'Puzzles' }} />
          <Stack.Screen name="puzzles/[set]" options={{ title: '', gestureEnabled: false }} />
          <Stack.Screen name="review" options={{ title: 'Review' }} />
          <Stack.Screen name="account" options={{ title: 'Your account' }} />
          <Stack.Screen name="leaderboard" options={{ title: 'Leaderboard' }} />
          <Stack.Screen name="sign-in" options={{ title: '' }} />
          <Stack.Screen name="licences" options={{ title: 'Licences' }} />
          <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        </Stack>
        </PointsProvider>
        </AccountProvider>
      </SettingsProvider>
    </SafeAreaProvider>
  );
}
