// EXPO_PUBLIC_* інлайниться Metro під час збірки; звертатися треба саме через
// process.env.EXPO_PUBLIC_..., а не деструктуризацією — інакше підстановка не спрацює.
const tmdbApiKey = process.env.EXPO_PUBLIC_TMDB_API_KEY ?? '';

if (!tmdbApiKey) {
  console.warn('[env] EXPO_PUBLIC_TMDB_API_KEY не задано. Скопіюй .env.example у .env.');
}

export const env = {
  tmdbApiKey,
  /** v4 Read Access Token — це JWT (починається з "eyJ"), v3 API key — 32 hex-символи. */
  tmdbAuthMode: tmdbApiKey.startsWith('eyJ') ? 'bearer' : 'query',
} as const;
