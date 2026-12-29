import { Linking } from 'react-native';
import { SERVER_URL } from '../online/config';
import { ui } from '../theme/ui';
import { Text } from './Text';

type Page = 'privacy' | 'terms';
export const openInfo = (page: Page) => void Linking.openURL(`${SERVER_URL}/${page}`);

/** A link inside a sentence to one of the server's pages. */
export function InfoLink({ page, children }: { page: Page; children: string }) {
  return <Text accessibilityRole="link" style={{ color: ui.accentLight, textDecorationLine: 'underline' }} onPress={() => openInfo(page)}>{children}</Text>;
}
