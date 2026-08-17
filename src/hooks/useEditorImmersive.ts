import { useCallback } from 'react';
import { Platform } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import * as NavigationBar from 'expo-navigation-bar';

/** Скрыть системные панели в редакторе; при уходе с экрана — вернуть. */
export function useEditorImmersive(enabled: boolean): void {
  useFocusEffect(
    useCallback(() => {
      if (!enabled) return undefined;

      let alive = true;

      void (async () => {
        if (Platform.OS !== 'android' || !alive) return;
        try {
          await NavigationBar.setBackgroundColorAsync('#000000');
          // inset-swipe: не перехватывает вертикальные свайпы по ленте кадров (вниз = удалить)
          await NavigationBar.setBehaviorAsync('inset-swipe');
          await NavigationBar.setVisibilityAsync('hidden');
        } catch {
          /* Expo Go / старый билд */
        }
      })();

      return () => {
        alive = false;
        void (async () => {
          if (Platform.OS !== 'android') return;
          try {
            await NavigationBar.setVisibilityAsync('visible');
          } catch {
            /* ignore */
          }
        })();
      };
    }, [enabled]),
  );
}
