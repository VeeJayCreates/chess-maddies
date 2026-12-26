import { StyleSheet, TextInput, type TextInputProps } from 'react-native';
import { font, radius, space, ui } from '../theme/ui';

/** A text box. The label is read by screen readers and shown while it's empty. */
export function Field({ label, style, ...props }: TextInputProps & { label: string }) {
  return (
    <TextInput
      accessibilityLabel={label}
      placeholder={label}
      placeholderTextColor={ui.muted}
      autoCorrect={false}
      {...props}
      style={[styles.input, style]}
    />
  );
}

const styles = StyleSheet.create({
  input: { minHeight: 52, paddingHorizontal: space.m, borderRadius: radius.s, borderWidth: 1, borderColor: ui.line, backgroundColor: 'rgba(0,0,0,0.28)', color: ui.text, fontSize: 17, fontFamily: font.medium },
});
