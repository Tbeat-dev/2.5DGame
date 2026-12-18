import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getFullscreenElement,
  isFullscreenActive,
  toggleAppFullscreen,
  toggleDocumentFullscreen,
  type FullscreenDocumentLike,
} from './fullscreen';

test('isFullscreenActive detects standard and prefixed fullscreen elements', () => {
  assert.equal(isFullscreenActive(null), false);
  assert.equal(isFullscreenActive({}), false);

  const fakeEl = {} as Element;
  assert.equal(getFullscreenElement({ fullscreenElement: fakeEl }), fakeEl);
  assert.equal(isFullscreenActive({ fullscreenElement: fakeEl }), true);
  assert.equal(isFullscreenActive({ webkitFullscreenElement: fakeEl }), true);
});

test('toggleDocumentFullscreen enters and exits fullscreen safely and handles rejections', async () => {
  let active = false;
  const fakeEl = {} as Element;
  const doc: FullscreenDocumentLike = {
    get fullscreenElement() {
      return active ? fakeEl : null;
    },
    documentElement: {
      requestFullscreen: async () => {
        active = true;
      },
    },
    exitFullscreen: async () => {
      active = false;
    },
  };

  const entered = await toggleDocumentFullscreen(doc);
  assert.equal(entered, true);
  assert.equal(isFullscreenActive(doc), true);

  const exited = await toggleDocumentFullscreen(doc);
  assert.equal(exited, false);
  assert.equal(isFullscreenActive(doc), false);

  const blockedDoc: FullscreenDocumentLike = {
    fullscreenElement: null,
    documentElement: {
      requestFullscreen: async () => {
        throw new Error('Permissions check failed');
      },
    },
  };
  assert.equal(await toggleDocumentFullscreen(blockedDoc), false);
});

test('toggleAppFullscreen locks landscape on mobile native fullscreen and toggles cleanly on iOS/mobile fallback', async () => {
  let nativeActive = false;
  let lockedTo: string | null = null;
  let unlocked = false;
  let scrolled = false;
  let receivedNavHide = false;
  const fakeEl = {} as Element;

  const androidLikeDoc: FullscreenDocumentLike = {
    get fullscreenElement() {
      return nativeActive ? fakeEl : null;
    },
    documentElement: {
      requestFullscreen: async (opts) => {
        receivedNavHide = opts?.navigationUI === 'hide';
        nativeActive = true;
      },
    },
    exitFullscreen: async () => {
      nativeActive = false;
    },
  };

  const orientation = {
    lock: async (mode: 'landscape' | 'landscape-primary' | 'portrait') => {
      lockedTo = mode;
    },
    unlock: () => {
      unlocked = true;
    },
  };

  const resEnter = await toggleAppFullscreen(androidLikeDoc, false, {
    isMobileTouch: true,
    orientation,
    onScrollHideChrome: () => {
      scrolled = true;
    },
  });
  assert.deepEqual(resEnter, { active: true, usedFallback: false });
  assert.equal(receivedNavHide, true);
  assert.equal(lockedTo, 'landscape');
  assert.equal(scrolled, true);

  const resExit = await toggleAppFullscreen(androidLikeDoc, false, {
    isMobileTouch: true,
    orientation,
  });
  assert.deepEqual(resExit, { active: false, usedFallback: false });
  assert.equal(unlocked, true);

  // iOS Safari / restricted mobile WebView where requestFullscreen does not exist
  let iosNotice: string | null = null;
  const iosDoc: FullscreenDocumentLike = {
    fullscreenElement: null,
    documentElement: {},
  };
  const fallbackEnter = await toggleAppFullscreen(iosDoc, false, {
    isMobileTouch: true,
    orientation,
    onFallbackNotice: (reason) => {
      iosNotice = reason;
    },
  });
  assert.deepEqual(fallbackEnter, { active: true, usedFallback: true });
  assert.equal(iosNotice, 'unsupported');

  const fallbackExit = await toggleAppFullscreen(iosDoc, true, {
    isMobileTouch: true,
    orientation,
  });
  assert.deepEqual(fallbackExit, { active: false, usedFallback: false });
});

test('toggleAppFullscreen tries body fallback target and detects silent webkitRequestFullscreen failure', async () => {
  let bodyActive = false;
  const fakeEl = {} as Element;
  const bodyFallbackDoc: FullscreenDocumentLike = {
    get fullscreenElement() {
      return bodyActive ? fakeEl : null;
    },
    documentElement: {},
    body: {
      requestFullscreen: async () => {
        bodyActive = true;
      },
    },
  };
  const bodyResult = await toggleAppFullscreen(bodyFallbackDoc, false, { isMobileTouch: true });
  assert.deepEqual(bodyResult, { active: true, usedFallback: false });

  let blockedNotice: string | null = null;
  const silentWebkitFailDoc: FullscreenDocumentLike = {
    fullscreenElement: null,
    webkitFullscreenElement: null,
    documentElement: {
      webkitRequestFullscreen: () => {
        // Simulates Safari/WebView returning void and silently failing without changing webkitFullscreenElement
      },
    },
  };
  const blockedResult = await toggleAppFullscreen(silentWebkitFailDoc, false, {
    isMobileTouch: true,
    onFallbackNotice: (reason) => {
      blockedNotice = reason;
    },
  });
  assert.deepEqual(blockedResult, { active: true, usedFallback: true });
  assert.equal(blockedNotice, 'blocked');
});
