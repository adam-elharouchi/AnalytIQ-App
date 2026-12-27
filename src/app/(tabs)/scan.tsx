/**
 * Collect pages for one scan — from the camera, the photo library or a PDF —
 * then send them. A PDF goes on its own, as on the website. Reading needs the server's vision model, so offline the scan
 * is refused up front rather than queued (the PWA's rule).
 */
import * as DocumentPicker from 'expo-document-picker';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useBottomTabBarHeight } from 'expo-router/js-tabs';
import { Camera, FileText, ImagePlus, X } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { api } from '@/api';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { TextField } from '@/components/TextField';
import { Window } from '@/components/Window';
import { messageFor } from '@/lib/errors';
import { deviceUploadDeps } from '@/scan/deviceDeps';
import { draft, useDraftPages } from '@/scan/draft';
import { MAX_PAGES, pdfProblem, pdfTitle, uploadPdf, uploadScan, type PickedPdf, type UploadProgress } from '@/scan/upload';
import { color, radius, size, space, touch, weight } from '@/theme/tokens';

export default function Scan() {
  const pages = useDraftPages();
  const tabBar = useBottomTabBarHeight();
  const [pdf, setPdf] = useState<PickedPdf | null>(null);
  const picking = useRef(false);
  const [title, setTitle] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<UploadProgress | null>(null);
  const busy = progress !== null;

  function openCamera() {
    setError(null);
    if (pdf) setError(ONE_KIND);
    else router.push('/camera');
  }

  async function pickPdf() {
    setError(null);
    if (pages.length) {
      setError(ONE_KIND);
      return;
    }
    // The picker can take seconds to appear the first time, and refuses to be
    // opened twice, so taps in between are ignored rather than reported.
    if (picking.current) return;
    picking.current = true;
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: 'application/pdf' });
      if (result.canceled) return;
      const { uri, name, size: bytes } = result.assets[0];
      const picked = { uri, name, size: bytes };
      const problem = pdfProblem(picked);
      if (problem) setError(problem);
      else setPdf(picked);
    } catch {
      setError("That file couldn't be opened. Save it to your phone first, then pick it again.");
    } finally {
      picking.current = false;
    }
  }

  async function pickFromLibrary() {
    setError(null);
    if (pdf) {
      setError(ONE_KIND);
      return;
    }
    // No library permission is requested: the system picker runs outside the
    // app and hands back only the photos the student chooses. Asking for the
    // whole library would be a prompt with nothing behind it — and a "Don't
    // Allow" would then block a picker that never needed it. Found in the
    // Simulator.
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: Math.max(1, MAX_PAGES - pages.length),
      quality: 1,
    });
    if (result.canceled) return;
    const added = draft.add(result.assets.map((a) => a.uri));
    if (added < result.assets.length) setError(`A scan holds up to ${MAX_PAGES} pages. Split the rest into another scan.`);
  }

  async function start() {
    setError(null);
    setProgress({ done: 0, total: pages.length, phase: 'uploading' });
    try {
      if (pdf) {
        const sent = await uploadPdf(api, deviceUploadDeps, { title, pdf }, setProgress);
        setPdf(null);
        setTitle('');
        const cut = sent.pagesInPdf > sent.pagesQueued ? { read: sent.pagesQueued, of: sent.pagesInPdf } : {};
        router.push({ pathname: '/check/[sourceId]', params: { sourceId: sent.sourceId, ...cut } });
        return;
      }
      const { sourceId } = await uploadScan(
        api,
        deviceUploadDeps,
        { title, photoUris: pages.map((p) => p.uri) },
        setProgress,
      );
      draft.clear();
      setTitle('');
      router.push({ pathname: '/check/[sourceId]', params: { sourceId } });
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setProgress(null);
    }
  }

  const label = !progress
    ? pdf
      ? 'Read this PDF'
      : `Read ${pages.length} page${pages.length === 1 ? '' : 's'}`
    : progress.phase === 'starting'
      ? 'Starting to read…'
      : pdf
        ? 'Uploading your PDF…'
        : `Uploading page ${progress.done + 1} of ${progress.total}…`;

  return (
    <ScrollView style={styles.page} contentContainerStyle={[styles.content, { paddingBottom: tabBar + space[5] }]}>
      {error ? <Notice tone="error">{error}</Notice> : null}

      <Window title="new_scan" solid style={styles.block}>
        <View style={styles.body}>
          <Text style={styles.lead}>Photograph your slides or notes, or add a PDF. AnalytIQ reads them and makes cards that point back to each page.</Text>
          <View style={styles.sources}>
            <SourceButton icon={<Camera color={color.brandText} size={22} strokeWidth={1.8} />} label="Take photos" onPress={openCamera} disabled={busy} testID="open-camera" />
            <SourceButton icon={<ImagePlus color={color.brandText} size={22} strokeWidth={1.8} />} label="From photos" onPress={pickFromLibrary} disabled={busy} testID="open-library" />
            <SourceButton icon={<FileText color={color.brandText} size={22} strokeWidth={1.8} />} label="PDF" onPress={pickPdf} disabled={busy} testID="open-pdf" />
          </View>
        </View>
      </Window>

      {pdf ? (
        <View style={styles.file} testID="picked-pdf">
          <FileText color={color.brandText} size={22} strokeWidth={1.8} />
          <View style={styles.fileText}>
            <Text style={styles.fileName} numberOfLines={2}>
              {pdf.name}
            </Text>
            {pdf.size ? <Text style={styles.fileSize}>{fileSize(pdf.size)}</Text> : null}
          </View>
          {!busy ? (
            <Pressable onPress={() => setPdf(null)} accessibilityRole="button" accessibilityLabel="Remove this PDF" hitSlop={12} testID="remove-pdf">
              <X color={color.text2} size={20} strokeWidth={2} />
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {pages.length ? (
        <>
          <Text style={styles.section}>
            {pages.length} page{pages.length === 1 ? '' : 's'}
          </Text>
          <View style={styles.grid}>
            {pages.map((p, i) => (
              <View key={p.key} style={styles.thumbWrap}>
                <Image source={{ uri: p.uri }} style={styles.thumb} contentFit="cover" accessibilityLabel={`Page ${i + 1}`} />
                <Text style={styles.thumbNo}>{i + 1}</Text>
                {!busy ? (
                  <Pressable onPress={() => draft.remove(p.key)} accessibilityRole="button" accessibilityLabel={`Remove page ${i + 1}`} hitSlop={10} style={styles.remove}>
                    <X color={color.white} size={14} strokeWidth={2.5} />
                  </Pressable>
                ) : null}
              </View>
            ))}
          </View>
        </>
      ) : null}

      {pages.length || pdf ? (
        <>
          <TextField
            label="Title (optional)"
            value={title}
            onChangeText={setTitle}
            placeholder={(pdf && pdfTitle(pdf.name)) || 'e.g. Lecture 4 — Derivatives'}
            editable={!busy}
            testID="scan-title"
          />
          <Button label={label} onPress={start} loading={false} disabled={busy} testID="start-scan" />
          <Text style={styles.hint}>Reading needs a connection. Your review cards work offline.</Text>
        </>
      ) : null}
    </ScrollView>
  );
}

const ONE_KIND = 'A PDF goes in a scan on its own. Send or remove what you have here first.';

function fileSize(bytes: number): string {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function SourceButton(props: { icon: React.ReactNode; label: string; onPress: () => void; disabled?: boolean; testID?: string }) {
  return (
    <Pressable
      onPress={props.onPress}
      disabled={props.disabled}
      accessibilityRole="button"
      testID={props.testID}
      style={({ pressed }) => [styles.source, pressed && styles.sourcePressed, props.disabled && styles.disabled]}>
      {props.icon}
      <Text style={styles.sourceLabel}>{props.label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.bg },
  content: { padding: space[5] },
  block: { marginBottom: space[4] },
  body: { padding: space[5], gap: space[4] },
  lead: { color: color.text2, fontSize: size.base, lineHeight: 23 },
  sources: { flexDirection: 'row', gap: space[3] },
  source: {
    flex: 1,
    minHeight: 84,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[2],
  },
  sourcePressed: { backgroundColor: color.surface },
  disabled: { opacity: 0.5 },
  sourceLabel: { color: color.text, fontSize: size.sm, fontWeight: weight.semibold },
  section: { color: color.text2, fontSize: 13, fontWeight: weight.semibold, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: space[2] },
  file: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    padding: space[4],
    marginBottom: space[4],
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.surface,
  },
  fileText: { flex: 1 },
  fileName: { color: color.text, fontSize: size.base, fontWeight: weight.semibold },
  fileSize: { color: color.text2, fontSize: 13, marginTop: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2], marginBottom: space[4] },
  thumbWrap: { width: 76, height: 100 },
  thumb: { width: '100%', height: '100%', borderRadius: radius.sm, borderWidth: 1, borderColor: color.border, backgroundColor: color.card },
  thumbNo: { position: 'absolute', left: 6, bottom: 4, color: color.white, fontSize: 11, fontWeight: weight.semibold, textShadowColor: '#000', textShadowRadius: 3 },
  remove: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(17,24,39,0.9)',
    borderWidth: 1,
    borderColor: color.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hint: { color: color.text2, fontSize: size.xs, textAlign: 'center', marginTop: space[3], minHeight: touch.min / 2 },
});
