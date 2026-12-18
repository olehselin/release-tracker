/**
 * Ключ і версія збереженого списку в AsyncStorage. Винесено окремо, щоб
 * Android-віджет (headless JS) міг читати дані, не створюючи Zustand-стор.
 */
export const WATCHLIST_STORAGE_KEY = 'watchlist';
export const WATCHLIST_STORAGE_VERSION = 1;
