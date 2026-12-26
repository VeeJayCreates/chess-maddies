import { useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import type { EngineViewProps } from './EngineViewProps';

const page = require('../../assets/engine/engine.html');

/** Runs Stockfish in an invisible WebView, off the app's own JavaScript thread. */
export function EngineView({ onLoaded, onLine, onCrash }: EngineViewProps) {
  const web = useRef<WebView<object>>(null);
  return (
    <View
      style={styles.hidden}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <WebView<object>
        ref={web}
        source={page}
        originWhitelist={['*']}
        javaScriptEnabled
        onMessage={(e) => {
          const line = e.nativeEvent.data;
          if (line === 'loaded') {
            onLoaded((command) =>
              web.current?.injectJavaScript(`window.engineSend(${JSON.stringify(command)});true;`),
            );
          } else if (line.startsWith('error ')) onCrash(line.slice(6));
          else onLine(line);
        }}
        onError={(e) => onCrash(e.nativeEvent.description)}
        onRenderProcessGone={() => onCrash('Android stopped the engine')}
        onContentProcessDidTerminate={() => onCrash('iOS stopped the engine')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  // Android may suspend a zero-sized or fully transparent WebView.
  hidden: { position: 'absolute', width: 1, height: 1, opacity: 0.01, left: 0, bottom: 0 },
});
