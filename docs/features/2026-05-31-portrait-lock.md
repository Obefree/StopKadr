# Фиксация портрета (поворот экрана)

## Проблема

При повороте на 90° ломалась вёрстка редактора, `CameraView` размонтировался — в Expo Go камера переставала снимать.

## Решение

- `app.json`: `orientation: portrait`, Android `screenOrientation: portrait`.
- `expo-screen-orientation`: блокировка портрета в `App.tsx` и на экранах редактора/плеера.
- `EditorCamera`: последний стабильный размер рамки, `responsiveOrientationWhenOrientationLocked` на Android.

## Огранение

Горизонтальная съёмка в приложении отключена (как в типичном stop-motion). Поверните **телефон**, не экран UI.
