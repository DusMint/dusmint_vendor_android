import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  ScrollView,
  ScrollViewProps,
  StyleProp,
  StyleSheet,
  TextInput,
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
 * ScrollView that keeps lower form inputs and action buttons scrollable and visible
 * while the software keyboard is open across legacy Android, Android 15+ edge-to-edge,
 * iOS, and modals, without dismissing the keyboard during scrolling.
 */
export const KeyboardAwareScrollView: React.FC<KeyboardAwareScrollViewProps> = ({
  children,
  style,
  contentContainerStyle,
  containerStyle,
  extraBottomPadding = 36,
  onScroll,
  onScrollBeginDrag,
  onScrollEndDrag,
  ...rest
}) => {
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [layoutHeight, setLayoutHeight] = useState(0);

  const wrapperRef = useRef<View | null>(null);
  const scrollRef = useRef<ScrollView | null>(null);
  const idleHeightRef = useRef(0);
  const layoutHeightRef = useRef(0);
  const keyboardHeightRef = useRef(0);
  const scrollYRef = useRef(0);
  const isDraggingRef = useRef(false);
  const lastFocusedInputRef = useRef<any>(null);

  const scrollFocusedIntoView = useCallback((kbHeight: number) => {
    if (kbHeight <= 0) return;
    const focused = (TextInput as any)?.State?.currentlyFocusedInput?.();
    if (!focused || typeof focused.measureInWindow !== 'function') return;

    lastFocusedInputRef.current = focused;
    wrapperRef.current?.measureInWindow((_sx, sy, _sw, sh) => {
      focused.measureInWindow((_fx: number, fy: number, _fw: number, fh: number) => {
        if (!Number.isFinite(sy) || !Number.isFinite(sh) || !Number.isFinite(fy) || !Number.isFinite(fh)) {
          return;
        }
        const osShrunk =
          idleHeightRef.current > 0 ? Math.max(0, idleHeightRef.current - layoutHeightRef.current) : 0;
        const hiddenByKeyboard = Math.max(0, kbHeight - osShrunk);
        const visibleBottom = sy + sh - hiddenByKeyboard - 24;
        const inputBottom = fy + fh;

        if (inputBottom > visibleBottom) {
          const delta = inputBottom - visibleBottom;
          scrollRef.current?.scrollTo({
            y: Math.max(0, scrollYRef.current + delta),
            animated: true,
          });
        } else if (fy < sy + 12) {
          const delta = sy + 12 - fy;
          scrollRef.current?.scrollTo({
            y: Math.max(0, scrollYRef.current - delta),
            animated: true,
          });
        }
      });
    });
  }, []);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (e) => {
      const nextHeight = e.endCoordinates?.height || 0;
      keyboardHeightRef.current = nextHeight;
      setKeyboardHeight(nextHeight);
      setTimeout(() => scrollFocusedIntoView(nextHeight), 90);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      keyboardHeightRef.current = 0;
      lastFocusedInputRef.current = null;
      setKeyboardHeight(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [scrollFocusedIntoView]);

  const handleLayout = (e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height;
    layoutHeightRef.current = h;
    setLayoutHeight(h);
    if (keyboardHeightRef.current === 0 && h > 0) {
      idleHeightRef.current = Math.max(idleHeightRef.current, h);
    }
  };

  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrollYRef.current = e.nativeEvent.contentOffset.y;
    onScroll?.(e);
  };

  const handleTouchEnd = () => {
    if (keyboardHeightRef.current <= 0 || isDraggingRef.current) return;
    setTimeout(() => {
      const focused = (TextInput as any)?.State?.currentlyFocusedInput?.();
      if (focused && focused !== lastFocusedInputRef.current && keyboardHeightRef.current > 0) {
        scrollFocusedIntoView(keyboardHeightRef.current);
      }
    }, 150);
  };

  const osShrunk = idleHeightRef.current > 0 ? Math.max(0, idleHeightRef.current - layoutHeight) : 0;
  const keyboardPadding =
    keyboardHeight > 0 ? Math.max(0, keyboardHeight - osShrunk) + extraBottomPadding : 0;

  const flattened = StyleSheet.flatten(contentContainerStyle) || {};
  const basePaddingBottom = typeof flattened.paddingBottom === 'number' ? flattened.paddingBottom : 0;

  return (
    <View
      ref={wrapperRef}
      style={[{ flex: 1 }, containerStyle]}
      onLayout={handleLayout}
      onTouchEnd={handleTouchEnd}
    >
      <ScrollView
        ref={scrollRef}
        style={[{ flex: 1 }, style]}
        scrollEventThrottle={16}
        onScroll={handleScroll}
        onScrollBeginDrag={(e) => {
          isDraggingRef.current = true;
          onScrollBeginDrag?.(e);
        }}
        onScrollEndDrag={(e) => {
          isDraggingRef.current = false;
          onScrollEndDrag?.(e);
        }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="none"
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
