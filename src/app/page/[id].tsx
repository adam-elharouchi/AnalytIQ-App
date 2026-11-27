/** The original photo of a page, so a card can be checked against its source. */
import { Image } from 'expo-image';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';

import { api } from '@/api';
import { studentApi } from '@/api/student';
import { Notice } from '@/components/Notice';
import { messageFor } from '@/lib/errors';
import { color, space } from '@/theme/tokens';

export default function PageImage() {
  const { id, title } = useLocalSearchParams<{ id: string; title?: string }>();
  const calls = useMemo(() => studentApi(api), []);
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    calls
      .pageImageUrl(String(id))
      .then((u) => alive && setUrl(u))
      .catch((e) => alive && setError(messageFor(e)));
    return () => {
      alive = false;
    };
  }, [calls, id]);

  return (
    <View style={styles.page}>
      <Stack.Screen options={{ title: title ? String(title) : 'Page' }} />
      {error ? (
        <View style={styles.pad}>
          <Notice tone="error">{error}</Notice>
        </View>
      ) : !url ? (
        <ActivityIndicator style={styles.pad} color={color.brandText} />
      ) : (
        // Pinch to zoom: a slide photo is often too small to read at fit.
        <ScrollView maximumZoomScale={4} minimumZoomScale={1} contentContainerStyle={styles.zoom} centerContent>
          <Image source={{ uri: url }} style={styles.image} contentFit="contain" accessibilityLabel="Photo of the page" />
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.bg },
  pad: { padding: space[5] },
  zoom: { flexGrow: 1 },
  image: { width: '100%', height: '100%', minHeight: 500 },
});
