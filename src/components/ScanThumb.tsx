/**
 * The first page of a scan, small. A PDF has no page photo, and a photo that
 * won't load should not leave an empty box, so both show a page icon.
 */
import { Image, type ImageSource } from 'expo-image';
import { FileText } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { StudentApi } from '@/api/student';
import { color, radius } from '@/theme/tokens';

type Props = {
  pageId: string | null | undefined;
  calls: Pick<StudentApi, 'thumbnail'>;
  /** What Home last loaded. A picture that failed is tried again when it changes. */
  loadedWith: object;
};

export function ScanThumb({ pageId, calls, loadedWith }: Props) {
  const [source, setSource] = useState<ImageSource | null>(null);
  const [failedWith, setFailedWith] = useState<object | null>(null);
  const failed = failedWith === loadedWith;

  useEffect(() => {
    if (!pageId) return;
    let alive = true;
    calls
      .thumbnail(pageId)
      // A page's photo never changes, so the phone keeps it under the page's
      // own id: the server is asked for each one once.
      .then((s) => alive && setSource({ ...s, cacheKey: `thumb-${pageId}` }))
      .catch(() => alive && setFailedWith(loadedWith));
    return () => {
      alive = false;
    };
  }, [calls, pageId, loadedWith]);

  return (
    // The row's own label says what the scan is; the picture adds nothing to it.
    <View style={styles.box} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {!pageId || failed ? (
        <FileText color={color.text2} size={20} strokeWidth={1.8} testID="thumb-icon" />
      ) : source ? (
        <Image
          source={source}
          style={styles.image}
          contentFit="cover"
          contentPosition="top"
          cachePolicy="memory-disk"
          onError={() => setFailedWith(loadedWith)}
          testID="thumb-image"
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    width: 40,
    height: 50,
    borderRadius: radius.sm,
    backgroundColor: color.card,
    borderWidth: 1,
    borderColor: color.border,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: { width: '100%', height: '100%' },
});
