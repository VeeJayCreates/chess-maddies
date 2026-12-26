import * as Location from 'expo-location';

/**
 * A position good to about 10 km, asked for only when someone taps "Use my location". It is
 * rounded here, so nothing more exact ever leaves the phone. Returns null if they say no.
 */
export async function roughLocation(): Promise<{ lat: number; lon: number } | null> {
  const { granted } = await Location.requestForegroundPermissionsAsync();
  if (!granted) return null;
  const { coords } =
    (await Location.getLastKnownPositionAsync()) ??
    (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Lowest }));
  const round = (n: number) => Math.round(n * 10) / 10;
  return { lat: round(coords.latitude), lon: round(coords.longitude) };
}
