import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAccount } from '../account/AccountProvider';
import { ACCOUNT_ERROR, type SignInMethods } from '../account/api';
import { signInWithGoogle } from '../account/google-sign-in';
import { SERVER_URL } from '../online/config';
import { radius, space, ui } from '../theme/ui';
import { Button } from './Button';
import { Field } from './Field';

export function SignInForm({ reason }: { reason: string }) {
  const { api, signIn } = useAccount();
  const [methods, setMethods] = useState<SignInMethods | null>(null);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(api ? null : "Accounts aren't set up in this version of the app.");

  useEffect(() => {
    let current = true;
    void api?.methods().then((r) => {
      if (!current) return;
      if (r.ok) setMethods(r.data);
      else setError(ACCOUNT_ERROR[r.error]);
    });
    return () => {
      current = false;
    };
  }, [api]);

  const run = async (work: () => Promise<string | null>) => {
    setBusy(true);
    setError(null);
    const problem = await work();
    setBusy(false);
    setError(problem);
  };
  const finish = async (token: string) => {
    const failed = await signIn(token);
    return failed && ACCOUNT_ERROR[failed];
  };

  const send = () =>
    run(async () => {
      const sent = await api!.sendCode(email);
      if (!sent.ok) return ACCOUNT_ERROR[sent.error];
      setCode('');
      setSentTo(email.trim());
      return null;
    });
  const verify = () =>
    run(async () => {
      const result = await api!.verifyCode(sentTo!, code);
      return result.ok ? finish(result.data.token) : ACCOUNT_ERROR[result.error];
    });
  const google = () =>
    run(async () => {
      const result = await signInWithGoogle(SERVER_URL!);
      if (!result) return null;
      return result.ok ? finish(result.data.token) : ACCOUNT_ERROR[result.error];
    });

  return (
    <View style={styles.card}>
      <Text style={styles.heading} accessibilityRole="header">Sign in</Text>
      <Text style={styles.text}>{reason}</Text>
      {methods?.google && !sentTo && <Button label="Continue with Google" disabled={busy} onPress={google} />}
      {methods?.email && !sentTo && (
        <>
          <Field
            label="Email address"
            value={email}
            onChangeText={setEmail}
            onSubmitEditing={send}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            returnKeyType="send"
          />
          <Button kind="primary" label={busy ? 'Sending…' : 'Email me a code'} disabled={busy || !email} onPress={send} />
        </>
      )}
      {sentTo && (
        <>
          <Text style={styles.text}>We sent a 6-digit code to {sentTo}.</Text>
          <Field
            label="Code"
            value={code}
            onChangeText={setCode}
            onSubmitEditing={verify}
            autoComplete="one-time-code"
            keyboardType="number-pad"
            maxLength={6}
          />
          <Button kind="primary" label={busy ? 'Checking…' : 'Sign in'} disabled={busy || code.length !== 6} onPress={verify} />
          <Button label="Use a different email" disabled={busy} onPress={() => setSentTo(null)} />
        </>
      )}
      {methods && !methods.email && !methods.google && <Text style={styles.text}>{ACCOUNT_ERROR['not-available']}</Text>}
      {error && <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.m, padding: space.l, borderRadius: radius.m, backgroundColor: ui.surface },
  heading: { color: ui.text, fontSize: 18, fontWeight: '700' },
  text: { color: ui.muted, fontSize: 15, lineHeight: 21 },
  error: { color: ui.danger, fontSize: 14, lineHeight: 20 },
});
