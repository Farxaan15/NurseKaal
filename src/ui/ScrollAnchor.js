import React, {useEffect, useRef} from 'react';
import {View} from 'react-native';
const {anchorOffset} = require('./screenFlow');

// Use only as a direct child of the main scroll content. A keyed mount creates
// one reveal request; subsequent content/keyboard layouts must not jump the user.
export default function ScrollAnchor({scrollRef, enabled = true, children}) {
  const requested = useRef(false);
  const frame = useRef(null);
  useEffect(() => () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
  }, []);
  return <View collapsable={false} onLayout={event => {
    if (!enabled || requested.current) return;
    const y = anchorOffset(event.nativeEvent.layout.y);
    if (y === null) return;
    requested.current = true;
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      scrollRef.current?.scrollTo({y, animated: true});
    });
  }}>{children}</View>;
}
