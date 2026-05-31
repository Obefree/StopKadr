# Экспорт MP4 и GIF (Expo Go + APK)

## Зачем

Пользователь просил выгрузку в разных форматах **в Expo Go и в APK**, без сообщения «в этой версии недоступно».

## Что сделано

- **GIF** — сборка на устройстве (`gifenc` + `jpeg-js`), работает везде.
- **MP4 в APK** — снова **FFmpeg** через локальный AAR (`tools/download-ffmpeg-aar.mjs`, `patch-package`).
- **MP4 в Expo Go** — **ffmpeg.wasm** с CDN при первом экспорте (нужен интернет).
- Кнопка **«Экспорт»** в редакторе: выбор MP4 / GIF.
- В **«Сохранить»** — MP4/GIF в галерею и «Поделиться».

## Файлы

- `src/export/gifExport.ts`, `mp4WasmExport.ts`, `projectExport.ts`, `frameRaster.ts`
- `src/components/ExportSheet.tsx`
- `plugins/withFfmpegLocalAar.js`, `patches/ffmpeg-kit-react-native+6.0.2.patch`
- `tools/download-ffmpeg-aar.mjs`

## Было → стало

| | Было | Стало |
|---|------|--------|
| APK MP4 | Отключено (нет Maven) | AAR + native FFmpeg |
| Expo MP4 | Недоступно | wasm FFmpeg (первая сборка по сети) |
| GIF | Не было | В Expo и APK |
| UI | «Видео» с отказом | «Экспорт» → MP4 / GIF |
