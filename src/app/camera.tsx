/**
 * Take pages one after another. Each shot joins the scan straight away;
 * "Done" goes back to the Scan tab with all of them.
 */
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { X } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { draft, useDraftPages } from '@/scan/draft';
import { MAX_PAGES } from '@/scan/upload';
import { color, size, space, touch, weight } from '@/theme/tokens';

export default function CameraScreen() {
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pages = useDraftPages();
  const full = pages.length >= MAX_PAGES;

  async function shoot() {
    if (!camera.current || !ready || busy || full) return;
    setBusy(true);
    setError(null);
    try {
      // Full quality here; the upload step resizes once, so a page is never
      // compressed twice.
      const photo = await camera.current.takePictureAsync({ quality: 1 });
      if (photo?.uri) draft.add([photo.uri]);
    } catch {
      setError("That photo didn't take. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const close = () => (router.canGoBack() ? router.back() : router.replace('/scan'));

  if (!permission) return <View style={styles.page} />;

  if (!permission.granted) {
    return (
      <SafeAreaView style={[styles.page, styles.pad]}>
        <Text style={styles.title}>Camera access</Text>
        <Text style={styles.text}>AnalytIQ uses the camera to photograph your slides and notes. Photos are only sent when you tap Read.</Text>
        {permission.canAskAgain ? (
          <Button label="Allow camera" onPress={requestPermission} testID="allow-camera" />
        ) : (
          <Button label="Open Settings" onPress={() => Linking.openSettings()} />
        )}
        <View style={styles.gap} />
        <Button variant="secondary" label="Not now" onPress={close} />
      </SafeAreaView>
    );
  }

  const last = pages[pages.length - 1];
  return (
    <View style={styles.page}>
      <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="back" onCameraReady={() => setReady(true)} />
      <SafeAreaView style={styles.overlay} edges={['top', 'bottom']} pointerEvents="box-none">
        <View style={styles.top}>
          <Pressable onPress={close} accessibilityRole="button" accessibilityLabel="Close camera" hitSlop={8} style={styles.iconButton}>
            <X color={color.white} size={26} strokeWidth={2} />
          </Pressable>
          <Text style={styles.count} accessibilityLiveRegion="polite">
            {pages.length ? `${pages.length} page${pages.length === 1 ? '' : 's'}` : 'Fill the frame with one page'}
          </Text>
          <View style={styles.iconButton} />
        </View>

        {error || full ? (
          <View style={styles.pad}>
            <Notice tone={full ? 'info' : 'error'}>{full ? `That's the ${MAX_PAGES}-page limit for one scan.` : error!}</Notice>
          </View>
        ) : null}

        <View style={styles.bottom}>
          <View style={styles.side}>
            {last ? <Image source={{ uri: last.uri }} style={styles.lastThumb} accessibilityLabel="Last photo taken" /> : null}
          </View>
          <Pressable
            onPress={shoot}
            disabled={!ready || busy || full}
            accessibilityRole="button"
            accessibilityLabel="Take photo"
            testID="shutter"
            style={({ pressed }) => [styles.shutter, (pressed || busy) && styles.shutterPressed, (!ready || full) && styles.disabled]}>
            <View style={styles.shutterInner} />
          </Pressable>
          <View style={styles.side}>
            {pages.length ? (
              <Pressable onPress={close} accessibilityRole="button" hitSlop={8} style={styles.done} testID="camera-done">
                <Text style={styles.doneText}>Done</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#000' },
  pad: { padding: space[5] },
  gap: { height: space[3] },
  title: { color: color.text, fontSize: size.xl, fontWeight: '700', marginTop: space[8], marginBottom: space[3] },
  text: { color: color.text2, fontSize: size.base, lineHeight: 23, marginBottom: space[6] },
  overlay: { flex: 1, justifyContent: 'space-between' },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space[3] },
  iconButton: { width: touch.min, height: touch.min, alignItems: 'center', justifyContent: 'center' },
  count: { color: color.white, fontSize: size.sm, fontWeight: weight.semibold, textShadowColor: '#000', textShadowRadius: 4 },
  bottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space[6], paddingBottom: space[4] },
  side: { width: 72, alignItems: 'center' },
  lastThumb: { width: 52, height: 68, borderRadius: 6, borderWidth: 2, borderColor: color.white },
  shutter: { width: 78, height: 78, borderRadius: 39, borderWidth: 4, borderColor: color.white, alignItems: 'center', justifyContent: 'center' },
  shutterPressed: { opacity: 0.7 },
  shutterInner: { width: 62, height: 62, borderRadius: 31, backgroundColor: color.white },
  disabled: { opacity: 0.4 },
  done: { minHeight: touch.min, paddingHorizontal: space[3], justifyContent: 'center', borderRadius: 22, backgroundColor: color.brand },
  doneText: { color: color.white, fontSize: size.base, fontWeight: weight.semibold },
});
