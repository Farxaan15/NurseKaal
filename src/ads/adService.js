import {Platform} from 'react-native';
import {
  LevelPlay,
  LevelPlayInitRequest,
} from 'unity-levelplay-mediation';

import {LEVELPLAY_CONFIG} from './adConfig';

let initializationPromise = null;
let initialized = false;

export function initializeAds() {
  if (
    !LEVELPLAY_CONFIG.enabled ||
    Platform.OS !== 'android'
  ) {
    return Promise.resolve(false);
  }

  if (initialized) {
    return Promise.resolve(true);
  }

  if (initializationPromise) {
    return initializationPromise;
  }

  initializationPromise = new Promise(resolve => {
    try {
      const request = LevelPlayInitRequest
        .builder(LEVELPLAY_CONFIG.appKey)
        .build();

      const listener = {
        onInitSuccess: () => {
          initialized = true;

          console.log(
            '[NurseKaal Ads] LevelPlay initialized',
          );

          resolve(true);
        },

        onInitFailed: error => {
          console.warn(
            '[NurseKaal Ads] Initialization failed',
            error,
          );

          resolve(false);
        },
      };

      Promise.resolve(
        LevelPlay.init(request, listener),
      ).catch(error => {
        console.warn(
          '[NurseKaal Ads] SDK error',
          error,
        );

        resolve(false);
      });

    } catch (error) {
      console.warn(
        '[NurseKaal Ads] Initialization error',
        error,
      );

      resolve(false);
    }
  }).then(success => {
    if (!success) {
      initializationPromise = null;
    }

    return success;
  });

  return initializationPromise;
}