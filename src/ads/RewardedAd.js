import React, {
  useEffect,
  useRef,
  useState,
} from 'react';

import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Platform,
} from 'react-native';

import {
  Gift,
  PlayCircle,
} from 'lucide-react-native';

import {
  LevelPlayRewardedAd,
} from 'unity-levelplay-mediation';

import {LEVELPLAY_CONFIG} from './adConfig';
import {initializeAds} from './adService';

export default function RewardedAd({
  title = 'Earn a NurseKaal Credit',
  description = 'Watch a short advertisement to earn one credit.',
  buttonText = 'Watch video',
  onReward,
}) {
  const adRef = useRef(null);
  const rewardCallback = useRef(onReward);
  const showingRef = useRef(false);
  const earnedRef = useRef(false);

  const [status, setStatus] = useState('loading');

  const enabled =
    LEVELPLAY_CONFIG.enabled &&
    LEVELPLAY_CONFIG.rewardedEnabled &&
    Platform.OS === 'android';

  useEffect(() => {
    rewardCallback.current = onReward;
  }, [onReward]);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    let active = true;
    let ad = null;

    const prepare = async () => {
      try {
        const success = await initializeAds();

        if (!active) return;

        if (!success) {
          setStatus('unavailable');
          return;
        }

        ad = new LevelPlayRewardedAd(
          LEVELPLAY_CONFIG.rewardedAdUnitId,
        );

        adRef.current = ad;

        ad.setListener({
          onAdLoaded: () => {
            if (active) {
              setStatus('ready');
            }

            console.log(
              '[NurseKaal Ads] Rewarded loaded',
            );
          },

          onAdLoadFailed: error => {
            if (active) {
              setStatus('unavailable');
            }

            console.warn(
              '[NurseKaal Ads] Rewarded load failed',
              error,
            );
          },

          onAdDisplayed: () => {
            if (active) {
              setStatus('showing');
            }
          },

          onAdDisplayFailed: error => {
            showingRef.current = false;

            if (active) {
              setStatus('unavailable');
            }

            console.warn(
              '[NurseKaal Ads] Rewarded display failed',
              error,
            );
          },

          onAdRewarded: (reward, adInfo) => {
            if (earnedRef.current) {
              return;
            }

            earnedRef.current = true;

            console.log(
              '[NurseKaal Ads] Reward earned',
              reward,
            );

            rewardCallback.current?.(
              reward,
              adInfo,
            );

            if (
              active &&
              !showingRef.current
            ) {
              setStatus('completed');
            }
          },

          onAdClosed: () => {
            showingRef.current = false;

            if (active) {
              setStatus('completed');
            }
          },

          onAdClicked: () => {},

          onAdInfoChanged: () => {},
        });

        await ad.loadAd();

      } catch (error) {
        if (active) {
          setStatus('unavailable');
        }

        console.warn(
          '[NurseKaal Ads] Rewarded error',
          error,
        );
      }
    };

    prepare();

    return () => {
      active = false;

      if (adRef.current === ad) {
        adRef.current = null;
      }

      if (ad) {
        Promise.resolve(ad.remove()).catch(
          () => {},
        );
      }
    };
  }, [enabled]);

  async function showRewardedAd() {
    if (
      !adRef.current ||
      status !== 'ready' ||
      showingRef.current
    ) {
      return;
    }

    try {
      showingRef.current = true;
      earnedRef.current = false;

      setStatus('showing');

      await adRef.current.showAd();

    } catch (error) {
      showingRef.current = false;

      setStatus('unavailable');

      console.warn(
        '[NurseKaal Ads] Cannot show rewarded ad',
        error,
      );
    }
  }

  async function retry() {
    if (
      !adRef.current ||
      showingRef.current ||
      status !== 'unavailable'
    ) {
      return;
    }

    try {
      setStatus('loading');

      await adRef.current.loadAd();

    } catch (error) {
      setStatus('unavailable');
    }
  }

  // Completely invisible while disabled.
  if (!enabled) {
    return null;
  }

  const isReady = status === 'ready';
  const isLoading = status === 'loading';
  const isShowing = status === 'showing';
  const isCompleted = status === 'completed';
  const unavailable = status === 'unavailable';

  const canRetry =
    unavailable && !!adRef.current;

  const disabled =
    !isReady && !canRetry;

  let label = buttonText;

  if (isLoading) label = 'Preparing video...';
  if (isShowing) label = 'Playing video...';
  if (isCompleted) label = 'Session completed';

  if (unavailable) {
    label = canRetry
      ? 'Try again'
      : 'Video unavailable';
  }

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.icon}>
          <Gift
            size={26}
            color="#08766C"
          />
        </View>

        <View style={styles.headerText}>
          <Text style={styles.title}>
            {title}
          </Text>

          <Text style={styles.badge}>
            OPTIONAL REWARD
          </Text>
        </View>
      </View>

      <Text style={styles.description}>
        {description}
      </Text>

      <TouchableOpacity
        accessibilityRole="button"
        disabled={disabled}
        activeOpacity={0.8}
        onPress={
          canRetry
            ? retry
            : showRewardedAd
        }
        style={[
          styles.button,
          disabled && styles.buttonDisabled,
        ]}
      >
        {isLoading ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <PlayCircle
            size={21}
            color="#FFFFFF"
          />
        )}

        <Text style={styles.buttonText}>
          {label}
        </Text>
      </TouchableOpacity>

      <Text style={styles.footer}>
        Watching advertisements is optional.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#D5E7E2',
    padding: 16,
    gap: 14,
    elevation: 1,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },

  icon: {
    width: 52,
    height: 52,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#D9EFE9',
  },

  headerText: {
    flex: 1,
    gap: 4,
  },

  title: {
    fontSize: 17,
    fontWeight: '800',
    color: '#153E3B',
  },

  badge: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
    color: '#08766C',
  },

  description: {
    fontSize: 14,
    lineHeight: 21,
    color: '#58716D',
  },

  button: {
    minHeight: 50,
    borderRadius: 15,
    backgroundColor: '#08766C',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 15,
  },

  buttonDisabled: {
    opacity: 0.55,
  },

  buttonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },

  footer: {
    fontSize: 12,
    lineHeight: 18,
    color: '#718783',
    textAlign: 'center',
  },
});