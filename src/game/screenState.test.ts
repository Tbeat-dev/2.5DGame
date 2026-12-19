import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_LOBBY_PREFERENCES,
  getHeroStaticPreviewUrl,
  resolveBootTargetScreen,
  sanitizeLobbyPreferences,
} from './screenState';
import { PLAYABLE_HERO_ORDER } from '../catalog/tanks/registry';

test('sanitizeLobbyPreferences falls back cleanly on invalid payloads', () => {
  assert.deepEqual(sanitizeLobbyPreferences(null), DEFAULT_LOBBY_PREFERENCES);
  assert.deepEqual(sanitizeLobbyPreferences('oops'), DEFAULT_LOBBY_PREFERENCES);

  const sanitized = sanitizeLobbyPreferences({
    playerName: '   ' + 'A'.repeat(40),
    lastHero: 'invalid-hero',
    lastSkin: '999',
    lastMode: 'battle-royale',
    lastBotHero: 'naruto',
    qualityPreference: 'ultra',
    fpsLimit: 144,
    vfxEnabled: false,
  });

  assert.equal(sanitized.playerName.length, 24);
  assert.equal(sanitized.lastHero, 'zoro');
  assert.equal(sanitized.lastSkin, '593');
  assert.equal(sanitized.lastMode, 'pve');
  assert.equal(sanitized.lastBotHero, 'naruto');
  assert.equal(sanitized.qualityPreference, 'auto');
  assert.equal(sanitized.fpsLimit, 60);
  assert.equal(sanitized.vfxEnabled, false);
});

test('sanitizeLobbyPreferences keeps valid choices', () => {
  const result = sanitizeLobbyPreferences({
    playerName: 'Minh',
    lastHero: 'sasuke',
    lastSkin: '10642',
    lastMode: 'pvp',
    lastBotHero: 'panda',
    qualityPreference: 'low',
    fpsLimit: 30,
    vfxEnabled: true,
  });

  assert.deepEqual(result, {
    playerName: 'Minh',
    lastHero: 'sasuke',
    lastSkin: '10642',
    lastMode: 'pvp',
    lastBotHero: 'panda',
    qualityPreference: 'low',
    fpsLimit: 30,
    vfxEnabled: true,
  });
});

test('every playable hero has a static preview PNG URL', () => {
  for (const heroId of PLAYABLE_HERO_ORDER) {
    const url = getHeroStaticPreviewUrl(heroId);
    assert.ok(url.startsWith('/heroes/'), `Expected /heroes/ URL for ${heroId}, got ${url}`);
    assert.ok(url.endsWith('.png'), `Expected PNG URL for ${heroId}, got ${url}`);
  }
});

test('resolveBootTargetScreen routes normal launches to lobby and autostart to loading', () => {
  assert.equal(resolveBootTargetScreen(''), 'lobby');
  assert.equal(resolveBootTargetScreen('?hero=naruto&mode=pvp'), 'lobby');
  assert.equal(resolveBootTargetScreen('?autostart=1'), 'loading');
  assert.equal(resolveBootTargetScreen('?hero=zoro&autostart=1'), 'loading');
});
