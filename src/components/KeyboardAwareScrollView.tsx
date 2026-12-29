import React, { useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  LayoutChangeEvent,
  Platform,
  ScrollView,
  ScrollViewProps,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';

/**
 * Returns the live software keyboard height in pixels (0 when hidden).
 */
export function useKeyboardHeight(): number {
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (e) => {
      setKeyboardHeight(e.endCoordinates?.height || 0);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  return keyboardHeight;
}

interface KeyboardAwareScrollViewProps extends ScrollViewProps {
  containerStyle?: StyleProp<ViewStyle>;
  extraBottomPadding?: number;
}

/**
 * ScrollView that keeps lower form inputs and action buttons scrollable while the
 * software keyboard is open across legacy Android, Android 15 edge-to-edge, iOS, and modals.
 */
export const KeyboardAwareScrollView: React.FC<KeyboardAwareScrollViewProps> = ({
  children,
  style,
  contentContainerStyle,
  containerStyle,
  extraBottomPadding = 32,
  ...rest
}) => {
  const keyboardHeight = useKeyboardHeight();
  const [layoutHeight, setLayoutHeight] = useState(0);
  const idleHeightRef = useRef(0);
  const isKeyboardOpenRef = useRef(false);

  isKeyboardOpenRef.current = keyboardHeight > 0;

  const handleLayout = (e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height;
    setLayoutHeight(h);
    if (!isKeyboardOpenRef.current && h > 0) {
      idleHeightRef.current = h;
    }
  };

  const osShrunk = idleHeightRef.current > 0 ? Math.max(0, idleHeightRef.current - layoutHeight) : 0;
  const keyboardPadding =
    keyboardHeight > 0 ? Math.max(0, keyboardHeight - osShrunk) + extraBottomPadding : 0;

  const flattened = StyleSheet.flatten(contentContainerStyle) || {};
  const basePaddingBottom = typeof flattened.paddingBottom === 'number' ? flattened.paddingBottom : 0;

  return (
    <View style={[{ flex: 1 }, containerStyle]} onLayout={handleLayout}>
      <ScrollView
        style={[{ flex: 1 }, style]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        contentContainerStyle={[
          contentContainerStyle,
          keyboardPadding > 0 ? { paddingBottom: basePaddingBottom + keyboardPadding } : null,
        ]}
        {...rest}
      >
        {children}
      </ScrollView>
    </View>
  );
};
