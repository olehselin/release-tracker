# Release Tracker

Особистий застосунок для відстеження прем’єр фільмів і серіалів: таймери зворотного відліку, нагадування, Google Календар і віджет на головний екран Android.

**Стек:** Expo SDK 58 · Expo Router · TypeScript (strict) · Zustand + AsyncStorage · TanStack Query · TMDB API · react-native-android-widget.

## Швидкий старт

1. Встанови залежності:

   ```powershell
   npm install
   ```

2. Скопіюй `.env.example` у `.env` і встав ключ TMDB (API Key v3 або Read Access Token v4 з https://www.themoviedb.org/settings/api):

   ```
   EXPO_PUBLIC_TMDB_API_KEY=...
   ```

3. Застосунок використовує нативні модулі (календар, сповіщення, віджет), тому **Expo Go не підходить** — потрібен development build (див. нижче). Коли він встановлений на телефоні, запускай dev-сервер:

   ```powershell
   npm start
   ```

> ⚠️ Символ `&` у назві папки ламає `npx expo …` на Windows. Скрипти в `package.json` викликають Expo CLI напряму через `node`, тож користуйся `npm start`, `npm run typecheck` тощо. Або перейменуй папку (наприклад, на `release-tracker`).

## Збірка `.apk` через EAS Build

Збірка відбувається в хмарі Expo — Android Studio не потрібна. Безкоштовного акаунта достатньо.

### 1. Один раз: акаунт і проєкт

```powershell
npx --yes eas-cli@latest login
```

```powershell
npx --yes eas-cli@latest init
```

`eas init` створить проєкт на expo.dev і додасть `extra.eas.projectId` у конфіг (для `app.config.ts` — підкаже, що вставити).

### 2. Один раз: ключ TMDB для хмарної збірки

Файл `.env` у git-ігнорі, тому **на сервер EAS він не потрапляє**. Ключ треба додати як змінну середовища EAS для кожного профілю (`development`, `preview`, `production` — див. `environment` в `eas.json`):

```powershell
npx --yes eas-cli@latest env:set --name EXPO_PUBLIC_TMDB_API_KEY --value <ТВІЙ_КЛЮЧ> --environment development --environment preview --environment production --visibility sensitive
```

> Змінні `EXPO_PUBLIC_*` вбудовуються в JS-бандл, тож ключ можна витягти з APK. Для особистого застосунку з ключем TMDB (лише читання) це прийнятно.

### 3. Збірка

| Команда | Що вийде |
| --- | --- |
| `npm run build:dev` | APK з dev-client: підключається до `npm start`, гаряче перезавантаження |
| `npm run build:apk` | Самостійний APK (профіль `preview`) — для щоденного використання |

Після збірки EAS покаже посилання й QR-код — відкрий його на телефоні, завантаж `.apk` і встанови (Android попросить дозволити встановлення з невідомих джерел).

Перебудовувати APK потрібно лише після зміни нативних речей (нові бібліотеки, `app.config.ts`, віджет). Зміни JS-коду підхоплюються dev-клієнтом без перезбірки.

## Після встановлення

- **Сповіщення:** дозвіл запитується, коли додаєш перший тайтл. Нагадування приходять о 10:00.
- **Календар:** кнопка «Додати в календар» на екрані деталей створює подію на весь день в основному календарі Google-акаунта — вона синхронізується з Google Календарем.
- **Віджет:** утримуй порожнє місце на головному екрані → Віджети → Release Tracker → «Найближча прем’єра».
- **Бекап:** вкладка «Налаштування» → експорт/імпорт JSON.
- **Оптимізація батареї:** на деяких прошивках (Xiaomi, Samsung, Huawei) варто вимкнути оптимізацію батареї для застосунку, інакше система може затримувати нагадування й оновлення віджета.

## Структура

```
index.ts                       точка входу: реєстрація віджета + expo-router
app.config.ts / eas.json       конфіг застосунку, плагінів і збірок
src/app/                       екрани (Expo Router)
  (tabs)/index.tsx             відстежувані з таймерами
  (tabs)/search.tsx            пошук і «Скоро вийде»
  (tabs)/settings.tsx          бекап, сповіщення, віджет
  details/[type]/[id].tsx      деталі, календар, нагадування
src/api/                       TMDB-клієнт, типи, логіка дат релізу, хуки React Query
src/store/                     Zustand-стор з персистенцією
src/services/                  сповіщення, календар, синхронізація дат, бекап, оркестратор
src/widgets/                   Android-віджет (headless, читає AsyncStorage)
```

## Перевірки

```powershell
npm run typecheck
```

```powershell
npm run doctor
```
