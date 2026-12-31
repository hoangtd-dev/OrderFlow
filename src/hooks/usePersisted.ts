import { useEffect, useState } from 'preact/hooks';

/** State được lưu lại. Bỏ qua lỗi khi trình duyệt chặn bộ nhớ (chế độ ẩn danh...). */
export function usePersisted<T>(key: string, initial: T, store: 'local' | 'session' = 'local') {
  const storageKey = `orderflow:${key}`;
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = window[`${store}Storage`].getItem(storageKey);
      return raw === null ? initial : (JSON.parse(raw) as T);
    } catch {
      return initial;
    }
  });

  useEffect(() => {
    try {
      window[`${store}Storage`].setItem(storageKey, JSON.stringify(value));
    } catch {
      // không lưu được thì vẫn dùng bình thường
    }
  }, [storageKey, store, value]);

  return [value, setValue] as const;
}
