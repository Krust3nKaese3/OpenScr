import { requireOptionalNativeModule } from 'expo-modules-core';

const ExpoBackgroundService: any = requireOptionalNativeModule('ExpoBackgroundService');

export async function startServiceAsync(): Promise<void> {
  await ExpoBackgroundService.startService();
}

export async function stopServiceAsync(): Promise<void> {
  await ExpoBackgroundService.stopService();
}

export function isLockscreenNativeAvailable(): boolean {
  return typeof ExpoBackgroundService?.lockscreenShow === 'function';
}

export async function showLockscreenNotification(payload: { title: string; text: string; actions: { id: string; label: string }[] }): Promise<boolean> {
  if (!isLockscreenNativeAvailable()) throw new Error('Sperrbildschirm-Steuerung braucht den nächsten Build.');
  return await ExpoBackgroundService.lockscreenShow(JSON.stringify(payload || {}));
}

export async function hideLockscreenNotification(): Promise<boolean> {
  if (!isLockscreenNativeAvailable()) return false;
  return await ExpoBackgroundService.lockscreenHide();
}

export function addLockscreenActionListener(listener: (id: string) => void): { remove: () => void } {
  if (!ExpoBackgroundService?.addListener) return { remove() {} };
  return ExpoBackgroundService.addListener('onLockscreenAction', (payload: { id?: string } | null) => {
    const id = payload && typeof payload.id === 'string' ? payload.id : '';
    if (id) listener(id);
  });
}
