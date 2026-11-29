/**
 * Photograph one problem and get it solved step by step. Every result is
 * computed by SymPy on the server; the model only proposes the steps.
 */
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, useFocusEffect } from 'expo-router';
import { useBottomTabBarHeight } from 'expo-router/js-tabs';
import { Camera, ImagePlus, X } from 'lucide-react-native';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { api } from '@/api';
import { studentApi, type Solution } from '@/api/student';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { Window } from '@/components/Window';
import { shortDate } from '@/decks/view';
import { messageFor } from '@/lib/errors';
import { deviceUploadDeps } from '@/scan/deviceDeps';
import { uploadScan } from '@/scan/upload';
import { badge, problemText } from '@/solve/view';
import { color, radius, size, space, touch, weight } from '@/theme/tokens';

export default function Solve() {
  const calls = useMemo(() => studentApi(api), []);
  const tabBar = useBottomTabBarHeight();
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [earlier, setEarlier] = useState<Solution[]>([]);

  useFocusEffect(
    useCallback(() => {
      calls
        .solutions(10)
        .then((r) => setEarlier(r.solutions))
        .catch(() => undefined); // the list is a convenience; the capture still works
    }, [calls]),
  );

  async function takePhoto() {
    setError(null);
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      setError('AnalytIQ needs the camera to photograph a problem. You can allow it in Settings, or choose a photo instead.');
      return;
    }
    try {
      const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 });
      if (!r.canceled) setPhoto(r.assets[0].uri);
    } catch {
      setError('The camera is not available here. Choose a photo instead.');
    }
  }

  async function choosePhoto() {
    setError(null);
    // No library permission: the system picker hands back only what is chosen.
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
    if (!r.canceled) setPhoto(r.assets[0].uri);
  }

  async function solve() {
    if (!photo) return;
    setBusy(true);
    setError(null);
    try {
      const { sourceId } = await uploadScan(api, deviceUploadDeps, { title: null, photoUris: [photo], mode: 'problem' });
      setPhoto(null);
      router.push({ pathname: '/problem/[sourceId]', params: { sourceId } });
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView style={styles.page} contentContainerStyle={[styles.content, { paddingBottom: tabBar + space[5] }]}>
      {error ? <Notice tone="error">{error}</Notice> : null}

      <Window title="solve.py" solid>
        <View style={styles.body}>
          <Text style={styles.lead}>
            Photograph one problem. Each step is worked out by a maths engine, not guessed, and the screen says which steps it
            could check.
          </Text>
          {photo ? (
            <View>
              <Image source={{ uri: photo }} style={styles.preview} contentFit="contain" accessibilityLabel="The problem photo" />
              {!busy ? (
                <Pressable
                  onPress={() => setPhoto(null)}
                  accessibilityRole="button"
                  accessibilityLabel="Remove the photo"
                  hitSlop={10}
                  style={styles.remove}>
                  <X color={color.white} size={16} strokeWidth={2.5} />
                </Pressable>
              ) : null}
            </View>
          ) : (
            <View style={styles.sources}>
              <SourceButton icon={<Camera color={color.brandText} size={22} strokeWidth={1.8} />} label="Take a photo" onPress={takePhoto} testID="solve-camera" />
              <SourceButton icon={<ImagePlus color={color.brandText} size={22} strokeWidth={1.8} />} label="From photos" onPress={choosePhoto} testID="solve-library" />
            </View>
          )}
          {photo ? <Button label={busy ? 'Uploading…' : 'Solve it'} onPress={solve} disabled={busy} testID="solve-it" /> : null}
        </View>
      </Window>

      {earlier.length ? (
        <>
          <Text style={styles.section}>Earlier problems</Text>
          <View style={styles.list}>
            {earlier.map((s, i) => (
              <Pressable
                key={s.id}
                onPress={() => router.push({ pathname: '/problem/[sourceId]', params: { sourceId: s.source_id } })}
                accessibilityRole="button"
                style={({ pressed }) => [styles.row, i < earlier.length - 1 && styles.rowBorder, pressed && styles.pressed]}>
                <Text style={styles.rowTitle} numberOfLines={2}>
                  {problemText(s.problem) || 'A problem'}
                </Text>
                <Text style={styles.rowMeta}>
                  {badge(s).label} · {shortDate(s.created_at)}
                </Text>
              </Pressable>
            ))}
          </View>
        </>
      ) : null}
    </ScrollView>
  );
}

function SourceButton({ icon, label, onPress, testID }: { icon: ReactNode; label: string; onPress: () => void; testID?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} testID={testID} style={({ pressed }) => [styles.source, pressed && styles.pressed]}>
      {icon}
      <Text style={styles.sourceText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.bg },
  content: { padding: space[5], gap: space[4] },
  body: { padding: space[5], gap: space[4] },
  lead: { color: color.text2, fontSize: size.sm, lineHeight: 21 },
  sources: { flexDirection: 'row', gap: space[3] },
  source: {
    flex: 1,
    minHeight: 88,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[2],
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.surface,
  },
  sourceText: { color: color.text, fontSize: size.sm, fontWeight: weight.semibold },
  preview: { width: '100%', height: 240, borderRadius: radius.md, backgroundColor: color.card },
  remove: {
    position: 'absolute',
    top: space[2],
    right: space[2],
    width: touch.min - 12,
    height: touch.min - 12,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  section: { color: color.text2, fontSize: 13, fontWeight: weight.semibold, textTransform: 'uppercase', letterSpacing: 0.8 },
  list: { backgroundColor: color.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: color.border },
  row: { padding: space[4], gap: 4 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: color.border },
  pressed: { backgroundColor: color.card },
  rowTitle: { color: color.text, fontSize: size.base, fontWeight: weight.semibold, lineHeight: 22 },
  rowMeta: { color: color.text2, fontSize: 13 },
});
