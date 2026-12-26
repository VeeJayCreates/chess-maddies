import { Modal, StyleSheet, View } from 'react-native';
import { font, radius, space, ui } from '../theme/ui';
import { Button } from './Button';
import { Text } from './Text';

export interface Confirmation {
  title: string;
  message: string;
  action: string;
  /** Defaults to "Keep playing". */
  cancel?: string;
  onConfirm(): void;
}

export function ConfirmDialog({ ask, onClose }: { ask: Confirmation | null; onClose(): void }) {
  return (
    <Modal visible={ask !== null} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.shade}>
        <View style={styles.card} accessibilityViewIsModal>
          <Text style={styles.title}>{ask?.title}</Text>
          <Text style={styles.message}>{ask?.message}</Text>
          <View style={styles.row}>
            <Button grow label={ask?.cancel ?? 'Keep playing'} onPress={onClose} />
            <Button
              grow
              kind="danger"
              label={ask?.action ?? ''}
              onPress={() => {
                ask?.onConfirm();
                onClose();
              }}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  shade: { flex: 1, backgroundColor: 'rgba(4,9,7,0.78)', alignItems: 'center', justifyContent: 'center', padding: space.xl },
  card: { width: '100%', maxWidth: 380, backgroundColor: ui.surface, borderRadius: radius.m + 4, borderWidth: 1, borderColor: ui.shine, padding: space.xl, gap: space.s },
  title: { fontSize: 24, lineHeight: 30, fontFamily: font.display },
  message: { color: ui.muted, fontSize: 16, lineHeight: 23 },
  row: { flexDirection: 'row', gap: space.s, marginTop: space.m },
});
