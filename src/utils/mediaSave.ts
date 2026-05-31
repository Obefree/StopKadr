import { Platform, Alert } from 'react-native';
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import { ensureFileUri } from './paths';
import type { ExportFormat } from '../export/exportTypes';

const MIME: Record<ExportFormat, string> = {
  mp4: 'video/mp4',
  gif: 'image/gif',
};

const DONE: Record<ExportFormat, string> = {
  mp4: 'Видео сохранено в галерею',
  gif: 'GIF сохранён в галерею',
};

/** Сохранить экспорт (MP4 или GIF) в галерею или открыть «Поделиться». */
export async function saveExportToDevice(
  localUri: string,
  format: ExportFormat,
): Promise<void> {
  const uri = ensureFileUri(localUri);
  const mimeType = MIME[format];

  if (Platform.OS === 'android') {
    const { status } = await MediaLibrary.requestPermissionsAsync(true);
    if (status === 'granted') {
      await MediaLibrary.createAssetAsync(uri);
      Alert.alert('Готово', DONE[format]);
      return;
    }
  } else {
    const { status } = await MediaLibrary.requestPermissionsAsync();
    if (status === 'granted') {
      await MediaLibrary.createAssetAsync(uri);
      Alert.alert('Готово', DONE[format]);
      return;
    }
  }

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, {
      mimeType,
      dialogTitle: 'StopKadr — экспорт',
    });
    return;
  }

  throw new Error('Нет доступа к галерее. Разрешите сохранение в настройках приложения.');
}

/** @deprecated use saveExportToDevice */
export async function saveVideoToDevice(localUri: string): Promise<void> {
  return saveExportToDevice(localUri, 'mp4');
}
