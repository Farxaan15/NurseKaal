import React, {forwardRef, useCallback, useEffect, useRef} from 'react';
import {Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput} from 'react-native';
const {revealOffset} = require('./keyboardScroll');

const styles = StyleSheet.create({fill: {flex: 1}});

// The native activity also requests adjustResize. KeyboardAvoidingView handles
// keyboards that overlay the content (including edge-to-edge layouts).
export function KeyboardAwareLayout({children}) {
  return (
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      {children}
    </KeyboardAvoidingView>
  );
}

// Keep the real ScrollView ref available to App's existing navigation callbacks.
export const KeyboardAwareScrollView = forwardRef(function KeyboardAwareScrollView(
  {onLayout, onScroll, onFocus, style, children, ...props}, forwardedRef,
) {
  const scroll = useRef(null);
  const viewport = useRef(0);
  const offset = useRef(0);
  const timer = useRef(null);
  const sequence = useRef(0);

  const attach = useCallback(node => {
    scroll.current = node;
    if (typeof forwardedRef === 'function') forwardedRef(node);
    else if (forwardedRef) forwardedRef.current = node;
  }, [forwardedRef]);

  const reveal = useCallback(() => {
    const token = ++sequence.current;
    clearTimeout(timer.current);
    // Wait for keyboard animation/layout and the native focus scroll to settle.
    timer.current = setTimeout(() => {
      const view = scroll.current;
      const input = TextInput.State.currentlyFocusedInput?.();
      const content = view?.getInnerViewRef?.();
      if (!input || !content || !input.measureLayout || !viewport.current) return;
      input.measureLayout(content, (x, y, width, height) => {
        if (sequence.current !== token || scroll.current !== view || TextInput.State.currentlyFocusedInput?.() !== input) return;
        const target = revealOffset(y, height, viewport.current, offset.current);
        if (target !== null) view.scrollTo({y: target, animated: false});
      }, () => {});
    }, 100);
  }, []);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', reveal);
    const hide = Keyboard.addListener('keyboardDidHide', () => {
      sequence.current += 1;
      clearTimeout(timer.current);
    });
    return () => {
      show.remove();
      hide.remove();
      sequence.current += 1;
      clearTimeout(timer.current);
    };
  }, [reveal]);

  return (
    <ScrollView
      {...props}
      ref={attach}
      style={[styles.fill, style]}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      scrollsChildToFocus
      scrollEventThrottle={16}
      onLayout={event => {
        viewport.current = event.nativeEvent.layout.height;
        onLayout?.(event);
        reveal();
      }}
      onScroll={event => {
        offset.current = event.nativeEvent.contentOffset.y;
        onScroll?.(event);
      }}
      onFocus={event => {
        onFocus?.(event);
        reveal();
      }}
    >
      {children}
    </ScrollView>
  );
});
