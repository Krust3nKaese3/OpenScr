/**
 * Every native capability needs a per-mini-app decision.
 * `events` is only the subscription channel; each event name has its own permission.
 * `screen` hält nur die Anzeige wach und ist ohne Extra-Zustimmung erlaubt.
 * `songHistory` ist eine gemeinsame Songliste auf dem Gerät, ebenfalls ohne Extra-Zustimmung.
 * `lockscreen` ist die Sperrbildschirm-Steuerung, ebenfalls ohne Extra-Zustimmung in der OpenScrapp; Android fragt die Systemberechtigung für Benachrichtigungen beim Anzeigen.
 * Andere Kategorien bleiben zustimmungspflichtig.
 */
export const FREE_CATEGORIES: string[] = ['screen', 'players', 'songHistory', 'lockscreen'];

export type PermissionChoice = 'allow' | 'ask' | 'deny';

export function permissionDecision(category: string, granted: string[], denied: string[] = []): PermissionChoice {
  if (category === 'events' || FREE_CATEGORIES.includes(category)) return 'allow';
  if (granted.includes(category)) return 'allow';
  if (denied.includes(category)) return 'deny';
  return 'ask';
}

/** Throws when the category is not already granted. First-use consent is handled by the caller. */
export function checkBridgePermission(category: string, granted: string[]): void {
  if (permissionDecision(category, granted, []) === 'allow') return;
  if (category === 'popup' || category === 'tiles')
    throw new Error(`${category === 'popup' ? 'Popups' : 'Kacheln'} nicht erlaubt: Die OpenScrapp muss "${category}" in den permissions ihres Manifests (openscr.json) deklarieren und der Nutzer muss es erlauben`);
  if (category === 'net')
    throw new Error('Raw-Netzwerk nicht erlaubt: Die OpenScrapp muss "net" in den permissions ihres Manifests (openscr.json) deklarieren und der Nutzer muss es erlauben');
  if (category === 'ble')
    throw new Error('BLE nicht erlaubt: Die OpenScrapp muss "ble" in den permissions ihres Manifests (openscr.json) deklarieren und der Nutzer muss es erlauben');
  if (category === 'spotify')
    throw new Error('Spotify nicht erlaubt: Die OpenScrapp muss "spotify" in den permissions ihres Manifests (openscr.json) deklarieren und der Nutzer muss es erlauben');
  throw new Error(`Permission denied: ${category}`);
}
