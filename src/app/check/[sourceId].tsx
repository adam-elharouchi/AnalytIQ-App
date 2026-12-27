/**
 * After upload: watch the pages being read, let the student correct the
 * text, then make cards. Safe to leave and come back — the work happens on
 * the server (spec §5.5); this screen only polls.
 */
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { api } from '@/api';
import { studentApi, type SourcePage } from '@/api/student';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { Window } from '@/components/Window';
import { messageFor } from '@/lib/errors';
import { makingView, readingView, type MakingView, type ReadingView } from '@/scan/progress';
import { color, font, radius, size, space, weight } from '@/theme/tokens';

/** The PWA polls every 2 s; so does this. */
const POLL_MS = 2000;

type Stage = { kind: 'reading'; view: ReadingView } | { kind: 'making'; view: MakingView };

export default function Check() {
  const { sourceId, read, of } = useLocalSearchParams<{ sourceId: string; read?: string; of?: string }>();
  const id = String(sourceId);
  const calls = useMemo(() => studentApi(api), []);
  const [stage, setStage] = useState<Stage>({ kind: 'reading', view: { phase: 'reading', done: 0, total: 0 } });
  const [pages, setPages] = useState<SourcePage[] | null>(null);
  const [title, setTitle] = useState<string | null>(null);
  const [isPdf, setIsPdf] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  // Polls that saw the job done but no cards yet (see LATE_CARD_POLLS).
  const emptyPolls = useRef(0);
  // Each page editor registers a "save if changed" here, so Make cards never
  // generates from text the student corrected but forgot to save.
  const flushers = useRef(new Map<string, () => Promise<void>>());

  const stop = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  };

  const pollReading = useCallback(async () => {
    try {
      const view = readingView(await calls.sourceStatus(id));
      setStage({ kind: 'reading', view });
      if (view.phase !== 'reading') {
        stop();
        if (view.phase === 'read') {
          const src = await calls.source(id);
          setPages(src.pages);
          setTitle(src.title);
          setIsPdf(src.kind === 'pdf');
        }
      }
    } catch {
      // A dropped poll is not a failed scan: keep trying, stay quiet.
    }
  }, [calls, id]);

  const pollMaking = useCallback(async () => {
    try {
      const deck = await calls.deck(id);
      const doneButEmpty = deck.generation?.status === 'done' && deck.cards.length === 0;
      const view = makingView(deck.generation, deck.cards.length, emptyPolls.current);
      if (doneButEmpty) emptyPolls.current += 1;
      setStage({ kind: 'making', view });
      if (view.phase !== 'making') stop();
    } catch {
      // as above
    }
  }, [calls, id]);

  useEffect(() => {
    Promise.resolve().then(pollReading);
    timer.current = setInterval(pollReading, POLL_MS);
    return stop;
  }, [pollReading]);

  async function retryReading() {
    setError(null);
    try {
      await calls.retryReading(id);
      setStage({ kind: 'reading', view: { phase: 'reading', done: 0, total: 0 } });
      stop();
      timer.current = setInterval(pollReading, POLL_MS);
    } catch (e) {
      setError(messageFor(e));
    }
  }

  async function makeCards() {
    setError(null);
    try {
      await Promise.all([...flushers.current.values()].map((f) => f()));
      await calls.generate(id);
      emptyPolls.current = 0;
      setStage({ kind: 'making', view: { phase: 'making' } });
      stop();
      timer.current = setInterval(pollMaking, POLL_MS);
    } catch (e) {
      setError(messageFor(e));
    }
  }

  const windowTitle = (title || 'scan').slice(0, 40);

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {error ? <Notice tone="error">{error}</Notice> : null}
      {of ? <Notice tone="info">{`This PDF has ${of} pages. A scan holds ${read}, so only the first ${read} are read.`}</Notice> : null}

      {stage.kind === 'reading' && stage.view.phase === 'reading' ? (
        <Window title="reading…" solid>
          <View style={styles.body}>
            <Text style={styles.heading}>Reading your pages</Text>
            <ProgressBar value={stage.view.total ? stage.view.done / stage.view.total : 0} />
            <Text style={styles.meta}>
              {stage.view.total ? `Read ${stage.view.done} of ${stage.view.total} pages` : 'Starting…'}
            </Text>
            <Text style={styles.meta}>You can leave this screen — it keeps going.</Text>
          </View>
        </Window>
      ) : null}

      {stage.kind === 'reading' && stage.view.phase === 'failed' ? (
        <Window title="reading_failed" solid>
          <View style={styles.body}>
            <Text style={styles.heading}>{"These pages couldn't be read"}</Text>
            <Text style={styles.meta}>{stage.view.reason}</Text>
            <Button label="Try again" onPress={retryReading} />
          </View>
        </Window>
      ) : null}

      {stage.kind === 'reading' && stage.view.phase === 'read' ? (
        <>
          <Text style={styles.lead}>
            Check the text. Cards are made from it, so fix anything that was misread — especially pages marked below.
          </Text>
          {(pages ?? []).map((p) => (
            <PageEditor
              key={p.id}
              page={p}
              hasPhoto={p.has_image && !isPdf}
              onSave={(t) => calls.savePageText(p.id, t)}
              register={(f) => (f ? flushers.current.set(p.id, f) : flushers.current.delete(p.id))}
              title={windowTitle}
            />
          ))}
          <Button label="Make cards" onPress={makeCards} testID="make-cards" />
        </>
      ) : null}

      {stage.kind === 'making' ? (
        <Window title={windowTitle} solid>
          <View style={styles.body}>
            {stage.view.phase === 'making' ? (
              <>
                <Text style={styles.heading}>Making cards</Text>
                <ActivityIndicator color={color.brandText} style={styles.spinner} />
                <Text style={styles.meta}>{"Each card is checked against your page before it's kept."}</Text>
              </>
            ) : stage.view.phase === 'failed' ? (
              <>
                <Text style={styles.heading}>No cards yet</Text>
                <Text style={styles.meta}>{stage.view.reason}</Text>
                <Button label="Try again" onPress={makeCards} />
              </>
            ) : (
              <>
                <Text style={styles.ready} testID="cards-ready">
                  {stage.view.cards} card{stage.view.cards === 1 ? '' : 's'} ready
                </Text>
                <Text style={styles.meta}>Every card links back to the page it came from.</Text>
                <Button label="Start review" onPress={() => router.replace('/review')} testID="review-now" />
                <Button variant="secondary" label="Back home" onPress={() => router.replace('/')} />
              </>
            )}
          </View>
        </Window>
      ) : null}
    </ScrollView>
  );
}

function ProgressBar({ value }: { value: number }) {
  return (
    <View style={styles.track}>
      <View style={[styles.fill, { width: `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%` }]} />
    </View>
  );
}

function PageEditor({
  page,
  hasPhoto,
  onSave,
  register,
  title,
}: {
  page: SourcePage;
  hasPhoto: boolean;
  onSave: (t: string) => Promise<unknown>;
  register: (flush: (() => Promise<void>) | null) => void;
  title: string;
}) {
  const calls = useMemo(() => studentApi(api), []);
  const [text, setText] = useState(page.extracted_text ?? '');
  const [saved, setSaved] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [image, setImage] = useState<string | null>(null);

  useEffect(() => {
    if (!hasPhoto) return;
    let alive = true;
    calls
      .pageImageUrl(page.id)
      .then((u) => alive && setImage(u))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [calls, page.id, hasPhoto]);

  const [savedText, setSavedText] = useState(page.extracted_text ?? '');

  const save = useCallback(async () => {
    setSaved('saving');
    try {
      await onSave(text);
      setSavedText(text);
      setSaved('saved');
    } catch (e) {
      setSaved('error');
      throw e;
    }
  }, [onSave, text]);

  useEffect(() => {
    register(text !== savedText ? save : null);
    return () => register(null);
  }, [register, save, text, savedText]);

  return (
    <Window title={`${title} · p.${page.page_no}`} solid style={styles.pageWindow}>
      <View style={styles.body}>
        {page.needs_review ? <Notice tone="info">This page was hard to read. Please check it.</Notice> : null}
        {image ? (
          <Pressable
            onPress={() => router.push({ pathname: '/page/[id]', params: { id: page.id, title: `p.${page.page_no}` } })}
            accessibilityRole="imagebutton"
            accessibilityLabel={`Photo of page ${page.page_no}, tap to enlarge`}>
            <Image source={{ uri: image }} style={styles.pageImage} contentFit="contain" />
          </Pressable>
        ) : null}
        <TextInput
          value={text}
          onChangeText={(t) => {
            setText(t);
            setSaved('idle');
          }}
          multiline
          style={styles.editor}
          keyboardAppearance="dark"
          accessibilityLabel={`Text read from page ${page.page_no}`}
          scrollEnabled={false}
        />
        {text !== savedText || saved !== 'idle' ? (
          <View style={styles.saveRow}>
            <Text style={styles.saveState}>
              {saved === 'saving' ? 'Saving…' : saved === 'saved' ? 'Saved' : saved === 'error' ? "Couldn't save — try again" : ''}
            </Text>
            {text !== savedText ? (
              <Pressable onPress={() => save().catch(() => undefined)} accessibilityRole="button" hitSlop={8} style={styles.saveButton}>
                <Text style={styles.saveText}>Save</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>
    </Window>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.bg },
  content: { padding: space[5], gap: space[4], paddingBottom: space[12] },
  body: { padding: space[5], gap: space[3] },
  heading: { color: color.text, fontSize: size.xl, fontWeight: '700' },
  ready: { color: color.text, fontSize: size['2xl'], fontWeight: weight.heavy },
  meta: { color: color.text2, fontSize: size.sm, lineHeight: 20 },
  lead: { color: color.text2, fontSize: size.base, lineHeight: 23 },
  spinner: { alignSelf: 'flex-start' },
  track: { height: 6, borderRadius: 3, backgroundColor: color.surface, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: color.brand },
  pageWindow: {},
  pageImage: { width: '100%', height: 220, borderRadius: radius.sm, backgroundColor: color.card },
  editor: {
    minHeight: 120,
    borderRadius: radius.md,
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
    padding: space[3],
    color: color.text,
    fontFamily: font.body,
    fontSize: size.sm,
    lineHeight: 21,
    textAlignVertical: 'top',
  },
  saveRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: space[3] },
  saveState: { color: color.text2, fontSize: 13 },
  saveButton: { paddingHorizontal: space[4], minHeight: 36, justifyContent: 'center', borderRadius: radius.md, backgroundColor: color.brand },
  saveText: { color: color.white, fontSize: size.sm, fontWeight: weight.semibold },
});
