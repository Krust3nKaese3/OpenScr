/**
 * Pure lock-screen notification model: sanitizing, Android's 3-button
 * limit, and the two-stage "choose" / next-prev pager. Native code only
 * displays the three visible buttons this module produces.
 */
export const LOCKSCREEN_TITLE_MAX = 80;
export const LOCKSCREEN_TEXT_MAX = 240;
export const LOCKSCREEN_ID_MAX = 64;
export const LOCKSCREEN_LABEL_MAX = 24;
export const LOCKSCREEN_MAX_ACTIONS = 32;
export const LOCKSCREEN_VISIBLE = 3;

export const NAV_MORE = '__ls_more';
export const NAV_PREV = '__ls_prev';
export const NAV_BACK = '__ls_back';
export const NAV_LABEL_MORE = 'Weitere';
export const NAV_LABEL_BACK = 'Zurück';

export type LockscreenAction = {
  id: string;
  label: string;
  choices?: LockscreenAction[];
};

export type LockscreenView = {
  kind: 'main' | 'choices';
  page: number;
  parentId?: string;
};

export type LockscreenSession = {
  appId: string;
  title: string;
  text: string;
  actions: LockscreenAction[];
  view: LockscreenView;
};

export type LockscreenInput = {
  title?: unknown;
  text?: unknown;
  actions?: unknown;
};

export function isReservedLockscreenId(id: string): boolean {
  return id === NAV_MORE || id === NAV_PREV || id === NAV_BACK || id.startsWith('__ls_');
}

export function sanitizeLockscreenText(value: unknown, max: number, fallback = ''): string {
  if (value == null) return fallback;
  if (typeof value !== 'string') return fallback;
  const clean = value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  return clean.length > max ? clean.slice(0, max) : clean;
}

function sanitizeAction(value: unknown, depth: number): LockscreenAction | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  const id = sanitizeLockscreenText(raw.id, LOCKSCREEN_ID_MAX);
  const label = sanitizeLockscreenText(raw.label, LOCKSCREEN_LABEL_MAX);
  if (!id || !label || isReservedLockscreenId(id)) return null;
  const row: LockscreenAction = { id, label };
  if (depth === 0 && Array.isArray(raw.choices)) {
    const choices = raw.choices
      .slice(0, LOCKSCREEN_MAX_ACTIONS)
      .map((item) => sanitizeAction(item, 1))
      .filter((item): item is LockscreenAction => !!item);
    if (choices.length) row.choices = choices;
  }
  return row;
}

export function sanitizeLockscreen(appId: string, input: LockscreenInput | null | undefined): LockscreenSession {
  const raw = input && typeof input === 'object' ? input : {};
  const title = sanitizeLockscreenText(raw.title, LOCKSCREEN_TITLE_MAX);
  if (!title) throw new Error('Titel fehlt.');
  const text = sanitizeLockscreenText(raw.text, LOCKSCREEN_TEXT_MAX);
  const list = Array.isArray(raw.actions) ? raw.actions.slice(0, LOCKSCREEN_MAX_ACTIONS) : [];
  const actions = list.map((item) => sanitizeAction(item, 0)).filter((item): item is LockscreenAction => !!item);
  return { appId, title, text, actions, view: { kind: 'main', page: 0 } };
}

function pageSlice<T>(items: T[], page: number, reserveBack: boolean): { items: T[]; page: number; hasPrev: boolean; hasMore: boolean } {
  const count = items.length;
  if (!reserveBack && count <= LOCKSCREEN_VISIBLE) {
    return { items, page: 0, hasPrev: false, hasMore: false };
  }
  // First page without a back button uses two item slots + "Weitere".
  // Pages with a back button use one or two item slots.
  let start = 0;
  let index = 0;
  let current = 0;
  while (index < count) {
    const back = reserveBack || current > 0;
    const remaining = count - index;
    const take = !back ? Math.min(2, remaining) : (remaining <= 2 ? remaining : 1);
    if (current === page) {
      const slice = items.slice(index, index + take);
      const hasMore = index + take < count;
      return { items: slice, page: current, hasPrev: back, hasMore };
    }
    start = index;
    index += take;
    current += 1;
  }
  const back = reserveBack || current - 1 > 0 || start > 0;
  const lastPage = Math.max(0, current - 1);
  const slice = items.slice(start);
  return { items: slice, page: lastPage, hasPrev: back || start > 0, hasMore: false };
}

function choiceList(session: LockscreenSession): LockscreenAction[] {
  if (session.view.kind !== 'choices' || !session.view.parentId) return [];
  return session.actions.find((row) => row.id === session.view.parentId)?.choices || [];
}

export function visibleLockscreenButtons(session: LockscreenSession): { id: string; label: string }[] {
  const reserveBack = session.view.kind === 'choices';
  const source = reserveBack ? choiceList(session) : session.actions;
  const slice = pageSlice(source, session.view.page, reserveBack);
  const buttons: { id: string; label: string }[] = slice.items.map((row) => ({ id: row.id, label: row.label }));
  if (slice.hasPrev) {
    const id = reserveBack && slice.page === 0 ? NAV_BACK : NAV_PREV;
    buttons.unshift({ id, label: NAV_LABEL_BACK });
  }
  if (slice.hasMore && buttons.length < LOCKSCREEN_VISIBLE) {
    buttons.push({ id: NAV_MORE, label: NAV_LABEL_MORE });
  }
  return buttons.slice(0, LOCKSCREEN_VISIBLE);
}

export function applyLockscreenAction(session: LockscreenSession, actionId: string): { session: LockscreenSession; fireId?: string } {
  if (actionId === NAV_MORE) {
    return { session: { ...session, view: { ...session.view, page: session.view.page + 1 } } };
  }
  if (actionId === NAV_PREV) {
    const page = Math.max(0, session.view.page - 1);
    return { session: { ...session, view: { ...session.view, page } } };
  }
  if (actionId === NAV_BACK) {
    return { session: { ...session, view: { kind: 'main', page: 0 } } };
  }
  if (isReservedLockscreenId(actionId)) return { session };

  if (session.view.kind === 'main') {
    const action = session.actions.find((row) => row.id === actionId);
    if (action?.choices?.length) {
      return { session: { ...session, view: { kind: 'choices', page: 0, parentId: action.id } } };
    }
    if (action) return { session, fireId: action.id };
    return { session };
  }

  const picked = choiceList(session).find((row) => row.id === actionId);
  if (picked) return { session, fireId: picked.id };
  return { session };
}

export function lockscreenPayload(session: LockscreenSession): { title: string; text: string; actions: { id: string; label: string }[] } {
  return {
    title: session.title,
    text: session.text,
    actions: visibleLockscreenButtons(session),
  };
}
