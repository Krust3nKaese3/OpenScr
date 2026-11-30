const { test } = require('node:test');
const assert = require('node:assert');
const {
  NAV_BACK,
  NAV_MORE,
  NAV_PREV,
  applyLockscreenAction,
  isReservedLockscreenId,
  lockscreenPayload,
  sanitizeLockscreen,
  sanitizeLockscreenText,
  visibleLockscreenButtons,
} = require('../src/services/lockscreenModel.ts');
const { bridgeMethod, parseBridgeMessage } = require('../src/bridge/allowlist.ts');
const { permissionDecision } = require('../src/bridge/permissions.ts');
const { assessBridgeCall } = require('../src/services/iosPolicy.ts');
const { GUEST_SHIM_SOURCE } = require('../src/services/multiplayer/guestHttp.ts');
const fs = require('node:fs');
const path = require('node:path');

test('Texte werden gekürzt und von Steuerzeichen befreit', () => {
  assert.strictEqual(sanitizeLockscreenText('  Hallo\nWelt\u0000  ', 80), 'Hallo Welt');
  assert.strictEqual(sanitizeLockscreenText('x'.repeat(100), 80).length, 80);
  const session = sanitizeLockscreen('app-guess', {
    title: '  Song raten  ',
    text: 'Spiel\nläuft',
    actions: [
      { id: '__ls_more', label: 'Nope' },
      { id: 'buzz', label: 'Buzzer' },
      { id: 'who', label: 'Wer?', choices: [{ id: 'player:ada', label: 'Ada' }, null, { id: '', label: 'x' }] },
    ],
  });
  assert.strictEqual(session.title, 'Song raten');
  assert.strictEqual(session.text, 'Spiel läuft');
  assert.deepStrictEqual(session.actions.map((row) => row.id), ['buzz', 'who']);
  assert.deepStrictEqual(session.actions[1].choices, [{ id: 'player:ada', label: 'Ada' }]);
  assert.throws(() => sanitizeLockscreen('app', { text: 'ohne Titel', actions: [] }), /Titel/);
});

test('Mehr als drei Aktionen werden mit Weitere und Zurück umgeblättert', () => {
  const session = sanitizeLockscreen('app', {
    title: 'Spiel',
    actions: [
      { id: 'a', label: 'A' },
      { id: 'b', label: 'B' },
      { id: 'c', label: 'C' },
      { id: 'd', label: 'D' },
      { id: 'e', label: 'E' },
    ],
  });
  const first = visibleLockscreenButtons(session);
  assert.deepStrictEqual(first.map((row) => row.id), ['a', 'b', NAV_MORE]);
  const mid = applyLockscreenAction(session, NAV_MORE);
  assert.strictEqual(mid.fireId, undefined);
  assert.deepStrictEqual(visibleLockscreenButtons(mid.session).map((row) => row.id), [NAV_PREV, 'c', NAV_MORE]);
  const last = applyLockscreenAction(mid.session, NAV_MORE);
  assert.deepStrictEqual(visibleLockscreenButtons(last.session).map((row) => row.id), [NAV_PREV, 'd', 'e']);
  const fire = applyLockscreenAction(last.session, 'e');
  assert.strictEqual(fire.fireId, 'e');
  assert.ok(isReservedLockscreenId(NAV_MORE));
  assert.ok(!isReservedLockscreenId('e'));
});

test('choices öffnen eine zweite Stufe, ohne die Sammelaktion zu feuern', () => {
  const session = sanitizeLockscreen('app', {
    title: 'Song raten',
    text: 'Spiel läuft',
    actions: [
      { id: 'buzz', label: 'Buzzer' },
      {
        id: 'who',
        label: 'Wer?',
        choices: [
          { id: 'player:ada', label: 'Ada' },
          { id: 'player:ben', label: 'Ben' },
          { id: 'player:cara', label: 'Cara' },
        ],
      },
      { id: 'yes', label: 'Richtig' },
      { id: 'no', label: 'Falsch' },
    ],
  });
  const main = visibleLockscreenButtons(session);
  assert.deepStrictEqual(main.map((row) => row.id), ['buzz', 'who', NAV_MORE]);
  const opened = applyLockscreenAction(session, 'who');
  assert.strictEqual(opened.fireId, undefined);
  assert.strictEqual(opened.session.view.kind, 'choices');
  assert.deepStrictEqual(visibleLockscreenButtons(opened.session).map((row) => row.id), [NAV_BACK, 'player:ada', NAV_MORE]);
  const next = applyLockscreenAction(opened.session, NAV_MORE);
  assert.deepStrictEqual(visibleLockscreenButtons(next.session).map((row) => row.id), [NAV_PREV, 'player:ben', 'player:cara']);
  const picked = applyLockscreenAction(next.session, 'player:ben');
  assert.strictEqual(picked.fireId, 'player:ben');
  const back = applyLockscreenAction(opened.session, NAV_BACK);
  assert.strictEqual(back.session.view.kind, 'main');
  assert.deepStrictEqual(visibleLockscreenButtons(back.session).map((row) => row.id), ['buzz', 'who', NAV_MORE]);
});

test('Drei oder weniger Aktionen ohne Auswahl bleiben ungeblättert', () => {
  const session = sanitizeLockscreen('app', {
    title: 'Kurz',
    actions: [
      { id: 'buzz', label: 'Buzzer' },
      { id: 'yes', label: 'Ja' },
      { id: 'no', label: 'Nein' },
    ],
  });
  assert.deepStrictEqual(visibleLockscreenButtons(session).map((row) => row.id), ['buzz', 'yes', 'no']);
  const payload = lockscreenPayload(session);
  assert.strictEqual(payload.title, 'Kurz');
  assert.strictEqual(payload.actions.length, 3);
});

test('Bridge-Signatur, Gast und iOS', () => {
  const show = bridgeMethod('lockscreen.show');
  assert.strictEqual(show.category, 'lockscreen');
  assert.strictEqual(permissionDecision('lockscreen', []), 'allow');
  assert.strictEqual(assessBridgeCall('ios', 'lockscreen.isSupported'), null);
  assert.strictEqual(assessBridgeCall('ios', 'lockscreen.show'), null);
  assert.strictEqual(assessBridgeCall('android', 'lockscreen.hide'), null);
  const payload = show.validate([{
    title: 'Song raten',
    text: 'Spiel läuft',
    actions: [
      { id: 'buzz', label: 'Buzzer' },
      { id: 'who', label: 'Wer?', choices: [{ id: 'player:ada', label: 'Ada' }] },
    ],
    extra: 'drop',
  }])[0];
  assert.strictEqual(payload.title, 'Song raten');
  assert.deepStrictEqual(payload.actions[1].choices, [{ id: 'player:ada', label: 'Ada' }]);
  assert.throws(() => show.validate([{ title: 'A', actions: [{ id: '__ls_more', label: 'X' }] }]), /reserviert/);
  assert.throws(() => show.validate([{ title: '', text: 'x' }]), /Titel/);
  assert.throws(() => show.validate([{ title: 'A', text: 'x'.repeat(241) }]), /lang/);
  assert.strictEqual(parseBridgeMessage({ type: 'event', event: 'lockscreen.action', action: 'on' }).kind, 'event');
  assert.strictEqual(bridgeMethod('lockscreen.isSupported').validate([]).length, 0);

  const script = fs.readFileSync(path.join(__dirname, '../src/bridge/BridgeMessageHandler.ts'), 'utf8');
  assert.match(script, /lockscreen: \{/);
  assert.match(script, /onAction: \(callback\)/);
  assert.match(script, /window\.EveryAppBridge = window\.OpenScrBridge/);
  assert.match(GUEST_SHIM_SOURCE, /lockscreen:/);
  assert.match(GUEST_SHIM_SOURCE, /isSupported: function \(\) \{ return Promise\.resolve\(false\); \}/);
});
