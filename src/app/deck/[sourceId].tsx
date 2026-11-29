/**
 * Everything made from one scan, each item with the sentence it came from.
 * The student can fix a card, set it aside, or delete it.
 */
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { api } from '@/api';
import { studentApi, type Deck, type DeckCard, type DeckExercise } from '@/api/student';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { Window } from '@/components/Window';
import { deckView, droppedLine } from '@/decks/view';
import { messageFor } from '@/lib/errors';
import { offlineCache } from '@/offline/cache';
import { OFFLINE_NOTE, withOfflineFallback } from '@/offline/fallback';
import { mathText } from '@/lib/mathText';
import { color, font, radius, size, space, touch, weight } from '@/theme/tokens';

/** The website checks every 2.5 s while cards are being written. */
export const DECK_POLL_MS = 2500;

const EXERCISE_KIND: Record<string, string> = { mcq: 'Multiple choice', numeric: 'Numeric', short: 'Short answer' };

export default function DeckScreen() {
  const { sourceId } = useLocalSearchParams<{ sourceId: string }>();
  const id = String(sourceId);
  const calls = useMemo(() => studentApi(api), []);
  const [deck, setDeck] = useState<Deck | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showDropped, setShowDropped] = useState(false);
  const [starting, setStarting] = useState(false);
  const [offline, setOffline] = useState(false);
  const latest = useRef(0);

  const load = useCallback(async () => {
    const mine = ++latest.current;
    try {
      const next = await withOfflineFallback(`deck:${id}`, () => calls.deck(id), offlineCache);
      if (mine === latest.current) {
        setDeck(next.data);
        setOffline(next.offline);
        setError(null);
      }
    } catch (e) {
      if (mine === latest.current) setError(messageFor(e));
    }
  }, [calls, id]);

  useEffect(() => {
    Promise.resolve().then(load);
  }, [load]);

  const view = deck ? deckView(deck) : null;
  const making = !offline && view?.phase === 'making';
  useEffect(() => {
    if (!making) return;
    const t = setInterval(load, DECK_POLL_MS);
    return () => clearInterval(t);
  }, [making, load]);

  async function makeCards() {
    setError(null);
    setStarting(true);
    try {
      await calls.generate(id);
      await load();
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setStarting(false);
    }
  }

  /** Swaps one card for the server's copy, or drops it. */
  const replaceCard = (cardId: string, next: DeckCard | null) =>
    setDeck((d) =>
      d
        ? {
            ...d,
            cards: next
              ? d.cards.map((c) => (c.id === cardId ? { ...c, ...next } : c))
              : d.cards.filter((c) => c.id !== cardId),
          }
        : d,
    );

  const title = deck?.source.title || 'Deck';
  const windowTitle = (deck?.source.title || 'deck').slice(0, 32);
  const active = deck?.cards.filter((c) => c.status !== 'suspended').length ?? 0;

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title }} />
      {error ? <Notice tone="error">{error}</Notice> : null}
      {offline ? <Notice tone="info">{OFFLINE_NOTE}</Notice> : null}

      {!deck && !error ? <ActivityIndicator color={color.brandText} style={styles.loading} /> : null}

      {view?.phase === 'making' ? (
        <Window title="writing_cards…" solid>
          <View style={styles.body}>
            <Text style={styles.heading}>Writing your cards</Text>
            <ActivityIndicator color={color.brandText} style={styles.spinner} />
            <Text style={styles.meta}>{"Each card is checked against your page before it's kept. You can leave this screen — it keeps going."}</Text>
          </View>
        </Window>
      ) : null}

      {view?.phase === 'failed' ? (
        <Window title="not_finished" solid>
          <View style={styles.body}>
            <Text style={styles.heading}>{"That didn't finish"}</Text>
            <Text style={styles.meta}>{view.reason}</Text>
            <Button label="Try again" onPress={makeCards} loading={starting} testID="retry-generate" />
          </View>
        </Window>
      ) : null}

      {view?.phase === 'empty' ? (
        <Window title={windowTitle} solid>
          <View style={styles.body}>
            <Text style={styles.heading}>Nothing made yet</Text>
            <Text style={styles.meta}>These pages have been read. Make cards and practice questions from them.</Text>
            <Button label="Make cards" onPress={makeCards} loading={starting} testID="make-cards" />
          </View>
        </Window>
      ) : null}

      {deck && view?.phase === 'ready' ? (
        <>
          <Window title={windowTitle} testID="deck-summary">
            <View style={styles.body}>
              <Text style={styles.ready}>
                {deck.cards.length} card{deck.cards.length === 1 ? '' : 's'}
                {deck.exercises?.length
                  ? ` · ${deck.exercises.length} question${deck.exercises.length === 1 ? '' : 's'}`
                  : ''}
              </Text>
              <Text style={styles.meta} testID="grounding">
                {view.dropped
                  ? `${view.dropped} more ${view.dropped === 1 ? 'was' : 'were'} dropped because ${view.dropped === 1 ? 'it' : 'they'} couldn't be traced to your pages.`
                  : 'Every item was traced back to a sentence on your pages.'}
              </Text>
              {view.dropped && deck.generation?.rejected_samples?.length ? (
                <>
                  <Pressable onPress={() => setShowDropped((v) => !v)} accessibilityRole="button" hitSlop={8}>
                    <Text style={styles.link}>{showDropped ? 'Hide what was dropped' : 'See what was dropped'}</Text>
                  </Pressable>
                  {showDropped
                    ? deck.generation.rejected_samples.map((r, i) => (
                        <Text key={i} style={styles.dropped}>
                          {mathText(droppedLine(r))}
                        </Text>
                      ))
                    : null}
                </>
              ) : null}
              <Button
                label="Start review"
                onPress={() => router.push('/review')}
                disabled={!active}
                testID="deck-review"
              />
              {deck.exercises?.length ? (
                <Button
                  variant="secondary"
                  label={`Practise ${deck.exercises.length} question${deck.exercises.length === 1 ? '' : 's'}`}
                  onPress={() => router.push({ pathname: '/practice/[sourceId]', params: { sourceId: id } })}
                  testID="deck-practice"
                />
              ) : null}
            </View>
          </Window>

          {deck.cards.length ? <Text style={styles.section}>Cards</Text> : null}
          {deck.cards.map((c) => (
            <CardItem key={c.id} card={c} windowTitle={windowTitle} onChange={replaceCard} />
          ))}

          {deck.exercises?.length ? <Text style={styles.section}>Practice questions</Text> : null}
          {deck.exercises?.map((e) => <ExerciseItem key={e.id} exercise={e} windowTitle={windowTitle} />)}
        </>
      ) : null}
    </ScrollView>
  );
}

function CardItem({
  card,
  windowTitle,
  onChange,
}: {
  card: DeckCard;
  windowTitle: string;
  onChange: (id: string, next: DeckCard | null) => void;
}) {
  const calls = useMemo(() => studentApi(api), []);
  const [editing, setEditing] = useState(false);
  const [front, setFront] = useState(card.front);
  const [back, setBack] = useState(card.back);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const suspended = card.status === 'suspended';

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setBusy(false);
    }
  }

  function save() {
    // The server refuses an empty side too; saying so here saves a round trip.
    if (!front.trim() || !back.trim()) return setError('A card needs both a front and a back.');
    const fields: { front?: string; back?: string } = {};
    if (front !== card.front) fields.front = front;
    if (back !== card.back) fields.back = back;
    return run(async () => {
      if (fields.front !== undefined || fields.back !== undefined) onChange(card.id, await calls.updateCard(card.id, fields));
      setEditing(false);
    });
  }

  function cancel() {
    setEditing(false);
    setFront(card.front);
    setBack(card.back);
    setError(null);
  }

  const toggleSuspend = () =>
    run(async () => onChange(card.id, await calls.updateCard(card.id, { status: suspended ? 'active' : 'suspended' })));

  const remove = () =>
    Alert.alert('Delete this card?', "It won't come up in review again.", [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          run(async () => {
            await calls.deleteCard(card.id);
            onChange(card.id, null);
          }),
      },
    ]);

  const label = card.type === 'cloze' ? 'Fill the blank' : 'Flashcard';
  const where = card.page_no ? ` · p.${card.page_no}` : '';

  return (
    <Window title={`${windowTitle}${where}`} solid style={suspended && styles.dim} testID={`card-${card.id}`}>
      <View style={styles.body}>
        <View style={styles.tags}>
          <Text style={styles.tag}>{label}</Text>
          {card.user_edited ? <Text style={styles.tag}>Edited</Text> : null}
          {suspended ? <Text style={[styles.tag, styles.tagWarn]}>Set aside</Text> : null}
        </View>

        {editing ? (
          <>
            <Text style={styles.fieldLabel}>Front</Text>
            <TextInput
              value={front}
              onChangeText={setFront}
              multiline
              style={styles.editor}
              keyboardAppearance="dark"
              accessibilityLabel="Front of the card"
              testID="edit-front"
            />
            <Text style={styles.fieldLabel}>Back</Text>
            <TextInput
              value={back}
              onChangeText={setBack}
              multiline
              style={styles.editor}
              keyboardAppearance="dark"
              accessibilityLabel="Back of the card"
              testID="edit-back"
            />
          </>
        ) : (
          <>
            <Text style={styles.front}>{mathText(card.front)}</Text>
            <Text style={styles.back}>{mathText(card.back)}</Text>
            {card.source_quote ? (
              <View style={styles.quote}>
                <Text style={styles.quoteText}>{mathText(card.source_quote)}</Text>
                {card.page_no ? <Text style={styles.quotePage}>Page {card.page_no}</Text> : null}
              </View>
            ) : null}
          </>
        )}

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <View style={styles.actions}>
          {editing ? (
            <>
              <Action label="Cancel" onPress={cancel} disabled={busy} />
              <Action label="Save" onPress={save} primary disabled={busy} testID="save-card" />
            </>
          ) : (
            <>
              <Action label="Edit" onPress={() => setEditing(true)} disabled={busy} testID="edit-card" />
              <Action label={suspended ? 'Bring back' : 'Set aside'} onPress={toggleSuspend} disabled={busy} testID="suspend-card" />
              <Action label="Delete" onPress={remove} danger disabled={busy} testID="delete-card" />
            </>
          )}
        </View>
      </View>
    </Window>
  );
}

function ExerciseItem({ exercise, windowTitle }: { exercise: DeckExercise; windowTitle: string }) {
  const where = exercise.page_no ? ` · p.${exercise.page_no}` : '';
  return (
    <Window title={`${windowTitle}${where}`} solid>
      <View style={styles.body}>
        <View style={styles.tags}>
          <Text style={styles.tag}>{EXERCISE_KIND[exercise.type] ?? 'Question'}</Text>
        </View>
        <Text style={styles.front}>{mathText(exercise.prompt)}</Text>
        {exercise.options?.map((o, i) => (
          <Text key={i} style={styles.option}>
            {String.fromCharCode(65 + i)}. {mathText(o)}
          </Text>
        ))}
        {exercise.source_quote ? (
          <View style={styles.quote}>
            <Text style={styles.quoteText}>{mathText(exercise.source_quote)}</Text>
            {exercise.page_no ? <Text style={styles.quotePage}>Page {exercise.page_no}</Text> : null}
          </View>
        ) : null}
      </View>
    </Window>
  );
}

function Action({
  label,
  onPress,
  primary,
  danger,
  disabled,
  testID,
}: {
  label: string;
  onPress: () => void;
  primary?: boolean;
  danger?: boolean;
  disabled?: boolean;
  testID?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      hitSlop={6}
      testID={testID}
      style={({ pressed }) => [styles.action, primary && styles.actionPrimary, pressed && styles.actionPressed, disabled && styles.dim]}>
      <Text style={[styles.actionText, primary && styles.actionTextPrimary, danger && styles.actionTextDanger]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.bg },
  content: { padding: space[5], gap: space[4], paddingBottom: space[12] },
  loading: { marginTop: space[8] },
  body: { padding: space[5], gap: space[3] },
  heading: { color: color.text, fontSize: size.xl, fontWeight: '700' },
  ready: { color: color.text, fontSize: size['2xl'], fontWeight: weight.heavy },
  meta: { color: color.text2, fontSize: size.sm, lineHeight: 20 },
  spinner: { alignSelf: 'flex-start' },
  link: { color: color.brandText, fontSize: size.sm, fontWeight: weight.semibold },
  dropped: { color: color.text2, fontSize: 13, lineHeight: 19 },
  section: {
    color: color.text2,
    fontSize: 13,
    fontWeight: weight.semibold,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginTop: space[2],
  },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  tag: {
    color: color.text2,
    fontSize: size.xs,
    fontWeight: weight.semibold,
    paddingHorizontal: space[2],
    paddingVertical: 2,
    borderRadius: radius.pill,
    backgroundColor: color.surface,
    overflow: 'hidden',
  },
  tagWarn: { color: color.warning },
  front: { color: color.text, fontSize: size.base, fontWeight: weight.semibold, lineHeight: 23 },
  back: { color: color.text, fontSize: size.base, lineHeight: 23 },
  option: { color: color.text, fontSize: size.sm, lineHeight: 21 },
  quote: { borderLeftWidth: 2, borderLeftColor: color.brand, paddingLeft: space[3], gap: 2 },
  quoteText: { color: color.text2, fontSize: 13, lineHeight: 19, fontStyle: 'italic' },
  quotePage: { color: color.text2, fontSize: size.xs, fontFamily: font.mono },
  fieldLabel: { color: color.text2, fontSize: size.xs, fontWeight: weight.semibold },
  editor: {
    minHeight: 64,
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
  error: { color: color.danger, fontSize: 13 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: space[2], marginTop: space[1] },
  action: { minHeight: touch.min, paddingHorizontal: space[3], justifyContent: 'center', borderRadius: radius.md },
  actionPrimary: { backgroundColor: color.brand },
  actionPressed: { backgroundColor: color.surface },
  actionText: { color: color.text, fontSize: size.sm, fontWeight: weight.semibold },
  actionTextPrimary: { color: color.white },
  actionTextDanger: { color: color.danger },
  dim: { opacity: 0.55 },
});
