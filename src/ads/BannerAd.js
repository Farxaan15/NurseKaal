import React, {
  useEffect,
  useState,
  useRef,
  useMemo,
  useCallback,
} from 'react';

import {
  View,
  Text,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';

import {
  LevelPlayBannerAdView,
  LevelPlayAdSize,
} from 'unity-levelplay-mediation';

import {LEVELPLAY_CONFIG} from './adConfig';
import {initializeAds} from './adService';

export default function BannerAd() {
  const bannerRef = useRef(null);
  const requested = useRef(false);

  const [ready, setReady] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  const {width} = useWindowDimensions();

  const adSize = LevelPlayAdSize.BANNER;

  useEffect(() => {
    let active = true;

    initializeAds()
      .then(success => {
        if (active) {
          setReady(success);
        }
      })
      .catch(() => {
        if (active) {
          setFailed(true);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const listener = useMemo(
    () => ({
      onAdLoaded: () => {
        setLoaded(true);

        if (__DEV__) {
          console.log(
            '[NurseKaal Ads] Banner loaded',
          );
        }
      },

      onAdLoadFailed: error => {
        setLoaded(false);
        setFailed(true);

        if (__DEV__) {
          console.warn(
            '[NurseKaal Ads] Banner load failed',
            error,
          );
        }
      },

      onAdDisplayed: () => {
        if (__DEV__) {
          console.log(
            '[NurseKaal Ads] Banner displayed',
          );
        }
      },

      onAdDisplayFailed: error => {
        setLoaded(false);
        setFailed(true);

        if (__DEV__) {
          console.warn(
            '[NurseKaal Ads] Banner display failed',
            error,
          );
        }
      },

      onAdClicked: () => {},
      onAdExpanded: () => {},
      onAdCollapsed: () => {},
      onAdLeftApplication: () => {},
      onAdInfoChanged: () => {},
    }),
    [],
  );

  const loadBanner = useCallback(() => {
    if (requested.current || !bannerRef.current) {
      return;
    }

    requested.current = true;

    try {
      bannerRef.current.loadAd();
    } catch (error) {
      setFailed(true);
    }
  }, []);

  if (
    !LEVELPLAY_CONFIG.enabled ||
    !ready ||
    failed ||
    width < adSize.width
  ) {
    return null;
  }

  
    return (
    <View
      pointerEvents={loaded ? 'auto' : 'none'}
      style={loaded ? styles.outer : styles.hidden}
    >
      <Text style={styles.caption}>Sponsored</Text>

      <View style={styles.adShell}>
        <LevelPlayBannerAdView
          ref={bannerRef}
          adUnitId={LEVELPLAY_CONFIG.bannerAdUnitId}
          adSize={adSize}
          listener={listener}
          onLayout={loadBanner}
          style={{
            width: adSize.width,
            height: adSize.height,
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    paddingTop: 6,
    paddingBottom: 8,
    paddingHorizontal: 12,
    backgroundColor: '#EDF4F2',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#D6E5E1',
  },

  caption: {
    alignSelf: 'center',
    marginBottom: 6,
    fontSize: 12,
    color: '#6B7D78',
    fontWeight: '600',
  },

  adShell: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F7FBFA',
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#D8E7E3',
    paddingVertical: 6,
    paddingHorizontal: 6,
    elevation: 1,
  },

  hidden: {
    height: 0,
    opacity: 0,
    overflow: 'hidden',
  },
});