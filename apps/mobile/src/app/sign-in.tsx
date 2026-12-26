import { Redirect } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';

// Where the browser returns after Google. The screen that opened it does the rest.
WebBrowser.maybeCompleteAuthSession();

export default function SignInReturn() {
  return <Redirect href="/account" />;
}
