/**
 * The page a card came from, so the card can be checked against its source:
 * the photo, or for a PDF the page's text, with the file one tap away. A PDF
 * page has no picture of its own — its address is the whole document.
 */
import { Image } from 'expo-image';
import { Stack, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { api } from '@/api';
import { studentApi } from '@/api/student';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { Window } from '@/components/Window';
import { messageFor } from '@/lib/errors';
import { color, size, space } from '@/theme/tokens';

type Shown = { photo: string } | { pdf: { pageNo: number | null; text: string } };

export default function PageImage() {
  const params = useLocalSearchParams<{ id: string; title?: string }>();
  const id = String(params.id);
  const calls = useMemo(() => studentApi(api), []);
  const [shown, setShown] = useState<Shown | null>(null);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const access = await calls.pageAccess(id);
      if (access.kind === 'pdf') return { pdf: { pageNo: access.page_no ?? null, text: access.text ?? '' } };
      return { photo: await calls.pageImageUrl(id, access) };
    })()
      .then((s) => alive && setShown(s))
      .catch((e) => alive && setError(messageFor(e)));
    return () => {
      alive = false;
    };
  }, [calls, id]);

  async function openPdf() {
    setOpening(true);
    setError(null);
    try {
      // Asked for on each tap: the file's address stops working after five minutes.
      await WebBrowser.openBrowserAsync(await calls.pageImageUrl(id));
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setOpening(false);
    }
  }

  return (
    <View style={styles.page}>
      <Stack.Screen options={{ title: params.title ? String(params.title) : 'Page' }} />
      {error ? (
        <View style={styles.pad}>
          <Notice tone="error">{error}</Notice>
        </View>
      ) : null}
      {!shown ? (
        error ? null : <ActivityIndicator style={styles.pad} color={color.brandText} />
      ) : 'pdf' in shown ? (
        <ScrollView contentContainerStyle={styles.pdf}>
          <Window title={shown.pdf.pageNo ? `page ${shown.pdf.pageNo}` : 'page'} solid>
            <Text style={styles.text} selectable testID="page-text">
              {shown.pdf.text || 'No text was found on this page.'}
            </Text>
          </Window>
          <Button variant="secondary" label="Open the PDF" onPress={openPdf} loading={opening} testID="open-pdf" />
        </ScrollView>
      ) : (
        // Pinch to zoom: a slide photo is often too small to read at fit.
        <ScrollView maximumZoomScale={4} minimumZoomScale={1} contentContainerStyle={styles.zoom} centerContent>
          <Image source={{ uri: shown.photo }} style={styles.image} contentFit="contain" accessibilityLabel="Photo of the page" />
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.bg },
  pad: { padding: space[5], paddingBottom: 0 },
  pdf: { padding: space[5], gap: space[4], paddingBottom: space[12] },
  text: { color: color.text, fontSize: size.base, lineHeight: 24, padding: space[5] },
  zoom: { flexGrow: 1 },
  image: { width: '100%', height: '100%', minHeight: 500 },
});
