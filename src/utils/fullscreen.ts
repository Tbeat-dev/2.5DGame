export interface FullscreenOrientationLike {
  lock?: (orientation: 'landscape' | 'landscape-primary' | 'portrait') => Promise<void> | void;
  unlock?: () => void;
}

export interface FullscreenElementLike {
  requestFullscreen?: (options?: { navigationUI?: 'auto' | 'hide' | 'show' }) => Promise<void> | void;
  webkitRequestFullscreen?: () => Promise<void> | void;
  mozRequestFullScreen?: () => Promise<void> | void;
}

export interface FullscreenDocumentLike {
  fullscreenElement?: Element | null;
  webkitFullscreenElement?: Element | null;
  mozFullScreenElement?: Element | null;
  fullscreenEnabled?: boolean;
  webkitFullscreenEnabled?: boolean;
  exitFullscreen?: () => Promise<void> | void;
  webkitExitFullscreen?: () => Promise<void> | void;
  mozCancelFullScreen?: () => Promise<void> | void;
  documentElement?: (FullscreenElementLike & { dataset?: Record<string, string | undefined> }) | null;
  body?: FullscreenElementLike | null;
}

export type FullscreenFallbackReason = 'unsupported' | 'blocked';

export interface AppFullscreenEnv {
  isMobileTouch?: boolean;
  orientation?: FullscreenOrientationLike | null;
  onScrollHideChrome?: () => void;
  onFallbackNotice?: (reason: FullscreenFallbackReason) => void;
  fallbackElement?: FullscreenElementLike | null;
}

export interface AppFullscreenResult {
  active: boolean;
  usedFallback: boolean;
}

export function getFullscreenElement(
  doc: FullscreenDocumentLike | null | undefined
): Element | null {
  if (!doc) return null;
  return doc.fullscreenElement ?? doc.webkitFullscreenElement ?? doc.mozFullScreenElement ?? null;
}

export function isFullscreenActive(
  doc: FullscreenDocumentLike | null | undefined
): boolean {
  return getFullscreenElement(doc) !== null;
}

export function detectMobileTouchEnvironment(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const touchPoints = typeof navigator !== 'undefined' ? navigator.maxTouchPoints ?? 0 : 0;
  return coarse || touchPoints > 0;
}

function hasElementFullscreenApi(el: FullscreenElementLike | null | undefined): boolean {
  if (!el) return false;
  return Boolean(el.requestFullscreen ?? el.webkitRequestFullscreen ?? el.mozRequestFullScreen);
}

export function hasNativeFullscreenSupport(
  doc: FullscreenDocumentLike | null | undefined,
  extraTarget?: FullscreenElementLike | null
): boolean {
  if (!doc) return false;
  if (doc.fullscreenEnabled === false && doc.webkitFullscreenEnabled === false) {
    return false;
  }
  return (
    hasElementFullscreenApi(doc.documentElement) ||
    hasElementFullscreenApi(doc.body) ||
    hasElementFullscreenApi(extraTarget)
  );
}

function isPromiseLike(value: unknown): value is Promise<unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    'then' in value &&
    typeof (value as { then?: unknown }).then === 'function'
  );
}

async function requestElementFullscreen(
  root: FullscreenElementLike,
  doc?: FullscreenDocumentLike | null
): Promise<boolean> {
  if (root.requestFullscreen) {
    // Invoke synchronously within the click gesture; only retry without options if option parsing throws synchronously.
    let pending: Promise<void> | void;
    try {
      pending = root.requestFullscreen({ navigationUI: 'hide' });
    } catch (syncErr) {
      if (syncErr instanceof TypeError) {
        try {
          pending = root.requestFullscreen();
        } catch {
          return false;
        }
      } else {
        return false;
      }
    }
    try {
      if (isPromiseLike(pending)) {
        await pending;
      }
      if (
        doc &&
        ('fullscreenElement' in doc ||
          'webkitFullscreenElement' in doc ||
          'mozFullScreenElement' in doc)
      ) {
        return isFullscreenActive(doc);
      }
      return true;
    } catch {
      return false;
    }
  }
  const legacyEnter = root.webkitRequestFullscreen ?? root.mozRequestFullScreen;
  if (!legacyEnter) return false;
  try {
    const result = legacyEnter.call(root);
    if (isPromiseLike(result)) {
      await result;
    } else if (
      doc &&
      ('fullscreenElement' in doc ||
        'webkitFullscreenElement' in doc ||
        'mozFullScreenElement' in doc)
    ) {
      await new Promise((resolve) => setTimeout(resolve, 60));
    }
    if (
      doc &&
      ('fullscreenElement' in doc ||
        'webkitFullscreenElement' in doc ||
        'mozFullScreenElement' in doc)
    ) {
      return isFullscreenActive(doc);
    }
    return true;
  } catch {
    return false;
  }
}

async function enterBestNativeFullscreen(
  doc: FullscreenDocumentLike,
  extraTarget?: FullscreenElementLike | null
): Promise<boolean> {
  const candidates: FullscreenElementLike[] = [];
  if (doc.documentElement) candidates.push(doc.documentElement);
  if (doc.body && doc.body !== doc.documentElement) candidates.push(doc.body);
  if (extraTarget && extraTarget !== doc.documentElement && extraTarget !== doc.body) {
    candidates.push(extraTarget);
  }
  for (const el of candidates) {
    if (await requestElementFullscreen(el, doc)) {
      return true;
    }
  }
  return false;
}

async function tryLockLandscape(orientation: FullscreenOrientationLike | null | undefined): Promise<void> {
  if (!orientation?.lock) return;
  try {
    await orientation.lock('landscape');
  } catch {
    // Orientation lock is optional and ignored when unsupported (e.g. desktop / iOS Safari)
  }
}

function tryUnlockOrientation(orientation: FullscreenOrientationLike | null | undefined): void {
  if (!orientation?.unlock) return;
  try {
    orientation.unlock();
  } catch {
    // Ignore unsupported orientation unlock errors
  }
}

export async function toggleDocumentFullscreen(
  doc: FullscreenDocumentLike | null | undefined
): Promise<boolean> {
  if (!doc) return false;
  if (isFullscreenActive(doc)) {
    const exit = doc.exitFullscreen ?? doc.webkitExitFullscreen ?? doc.mozCancelFullScreen;
    if (!exit) return false;
    try {
      await exit.call(doc);
    } catch {
      // Ignore permission or browser-policy rejections cleanly
    }
    return isFullscreenActive(doc);
  }

  const root = doc.documentElement;
  if (!root) return false;
  return requestElementFullscreen(root, doc);
}

export async function toggleAppFullscreen(
  doc: FullscreenDocumentLike | null | undefined,
  wasFallbackActive: boolean,
  env: AppFullscreenEnv = {}
): Promise<AppFullscreenResult> {
  const isMobileTouch = env.isMobileTouch ?? detectMobileTouchEnvironment();
  const orientation =
    env.orientation !== undefined
      ? env.orientation
      : typeof screen !== 'undefined'
        ? (screen.orientation as FullscreenOrientationLike | undefined)
        : undefined;

  if (!doc) {
    if (wasFallbackActive) {
      tryUnlockOrientation(orientation);
      return { active: false, usedFallback: false };
    }
    return { active: false, usedFallback: false };
  }

  if (isFullscreenActive(doc)) {
    const exit = doc.exitFullscreen ?? doc.webkitExitFullscreen ?? doc.mozCancelFullScreen;
    if (exit) {
      try {
        await exit.call(doc);
      } catch {
        // Ignore exit rejections
      }
    }
    tryUnlockOrientation(orientation);
    return { active: isFullscreenActive(doc), usedFallback: false };
  }

  if (wasFallbackActive) {
    tryUnlockOrientation(orientation);
    return { active: false, usedFallback: false };
  }

  const enteredNative = await enterBestNativeFullscreen(doc, env.fallbackElement);
  if (enteredNative) {
    if (isMobileTouch) {
      await tryLockLandscape(orientation);
      env.onScrollHideChrome?.();
    }
    return { active: true, usedFallback: false };
  }

  const nativeSupported = hasNativeFullscreenSupport(doc, env.fallbackElement);
  const reason: FullscreenFallbackReason = nativeSupported ? 'blocked' : 'unsupported';

  // Fallback for iOS Safari or mobile browsers where requestFullscreen() is unavailable/blocked
  if (isMobileTouch) {
    await tryLockLandscape(orientation);
    env.onScrollHideChrome?.();
    env.onFallbackNotice?.(reason);
    return { active: true, usedFallback: true };
  }

  env.onFallbackNotice?.(reason);
  return { active: false, usedFallback: false };
}
