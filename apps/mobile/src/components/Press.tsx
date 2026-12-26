import { useRef } from 'react';
import { Animated, Platform, Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { feedback } from '../sound/feedback';

interface Props extends Omit<PressableProps, 'style' | 'children'> {
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

const useNativeDriver = Platform.OS !== 'web';

/** Anything that can be pressed: it sinks under the finger, and clicks. */
export function Press({ style, onPress, disabled, children, ...props }: Props) {
  const down = useRef(new Animated.Value(0)).current;
  const to = (toValue: number) => () => Animated.spring(down, { toValue, speed: 50, bounciness: toValue ? 0 : 6, useNativeDriver }).start();
  return (
    <Animated.View
      style={[
        style,
        disabled && { opacity: 0.38 },
        { transform: [{ scale: down.interpolate({ inputRange: [0, 1], outputRange: [1, 0.965] }) }] },
      ]}
    >
      <Pressable
        {...props}
        disabled={disabled}
        onPressIn={to(1)}
        onPressOut={to(0)}
        onPress={(e) => {
          feedback('tap');
          onPress?.(e);
        }}
        style={{ flexGrow: 1 }}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}
