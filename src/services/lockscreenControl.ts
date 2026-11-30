import { PermissionsAndroid, Platform } from 'react-native';
import {
  addLockscreenActionListener,
  hideLockscreenNotification,
  isLockscreenNativeAvailable,
  showLockscreenNotification,
} from '../../modules/expo-background-service';
import {
  applyLockscreenAction,
  lockscreenPayload,
  sanitizeLockscreen,
  type LockscreenInput,
  type LockscreenSession,
} from './lockscreenModel';

let session: LockscreenSession | null = null;
let emitAction: ((id: string) => void) | null = null;
let subscribed = false;
let watching: { remove?: () => void } | null = null;

export function resetLockscreenForTests(): void {
  session = null;
  emitAction = null;
  subscribed = false;
  watching?.remove?.();
  watching = null;
}

export function lockscreenOwnerId(): string | null {
  return session?.appId || null;
}

export function setLockscreenActionSink(sink: ((id: string) => void) | null): void {
  emitAction = sink;
  ensureNativeListener();
}

function ensureNativeListener(): void {
  if (subscribed || !isLockscreenNativeAvailable()) return;
  subscribed = true;
  watching = addLockscreenActionListener((id) => {
    void handleIncomingAction(id);
  });
}

async function requestPostNotifications(): Promise<void> {
  if (Platform.OS !== 'android' || Platform.Version < 33) return;
  const result = await PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS' as never);
  if (result !== PermissionsAndroid.RESULTS.GRANTED) {
    throw new Error('Benachrichtigungen sind nicht erlaubt.');
  }
}

async function render(next: LockscreenSession): Promise<{ ok: true; paged: boolean; actions: number; visible: number }> {
  session = next;
  const payload = lockscreenPayload(next);
  await showLockscreenNotification(payload);
  return {
    ok: true,
    paged: payload.actions.some((row) => row.id.startsWith('__ls_')) || next.actions.some((row) => !!row.choices?.length) || next.actions.length > 3,
    actions: next.actions.length,
    visible: payload.actions.length,
  };
}

export function isLockscreenSupported(): boolean {
  return Platform.OS === 'android' && isLockscreenNativeAvailable();
}

export async function showLockscreen(appId: string, input: LockscreenInput): Promise<{ ok: true; paged: boolean; actions: number; visible: number } | { ok: false; supported: false }> {
  if (!isLockscreenSupported()) return { ok: false, supported: false };
  await requestPostNotifications();
  ensureNativeListener();
  return render(sanitizeLockscreen(appId, input));
}

export async function updateLockscreen(appId: string, input: LockscreenInput): Promise<{ ok: true; paged: boolean; actions: number; visible: number } | { ok: false; supported: false }> {
  if (!isLockscreenSupported()) return { ok: false, supported: false };
  if (session && session.appId !== appId) {
    throw new Error('Die Sperrbildschirm-Anzeige gehört einer anderen OpenScrapp.');
  }
  if (!session) return showLockscreen(appId, input);
  await requestPostNotifications();
  const next = sanitizeLockscreen(appId, input);
  next.view = session.view;
  // Drop a stale choices view if that action disappeared.
  if (next.view.kind === 'choices' && !next.actions.some((row) => row.id === next.view.parentId && row.choices?.length)) {
    next.view = { kind: 'main', page: 0 };
  }
  return render(next);
}

export async function hideLockscreen(appId: string): Promise<{ ok: true }> {
  if (session && session.appId !== appId) return { ok: true };
  session = null;
  if (isLockscreenNativeAvailable()) await hideLockscreenNotification();
  return { ok: true };
}

export async function handleIncomingAction(actionId: string): Promise<void> {
  if (!session || typeof actionId !== 'string' || !actionId) return;
  const result = applyLockscreenAction(session, actionId);
  if (result.session !== session) {
    await render(result.session);
  } else {
    session = result.session;
  }
  if (result.fireId) emitAction?.(result.fireId);
}
