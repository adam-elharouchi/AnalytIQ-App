/**
 * The review session (mockup screen 3, D-056): the card is a window titled
 * with where it came from; tap to reveal; the ratings sit right under it.
 */
import { router } from 'expo-router';
import { X } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api } from '@/api';
import { studentApi, type Rating } from '@/api/student';
import { AskCard } from '@/components/AskCard';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { Window } from '@/components/Window';
import { mathText } from '@/lib/mathText';
import { refreshNow } from '@/reminders';
import { phoneReminders } from '@/reminders/device';
import { loadPrefs, savePrefs } from '@/reminders/prefs';
import { useReminderOffer } from '@/reminders/useReminderOffer';
import { cardTitle, current, humanInterval, progress } from '@/review/session';
import { offlineStore } from '@/review/sqliteStore';
import { useReview } from '@/review/useReview';
import { color, font, radius, size, space, touch, weight } from '@/theme/tokens';

const RATINGS: { rating: Rating; label: string; key: 'again' | 'hard' | 'good' | 'easy'; tint: string }[] = [
  { rating: 1, label: 'Again', key: 'again', tint: color.danger },
  { rating: 2, label: 'Hard', key: 'hard', tint: color.warning },
  { rating: 3, label: 'Good', key: 'good', tint: color.success },
  { rating: 4, label: 'Easy', key: 'easy', tint: color.brandText },
];

export default function Review() {
  const calls = useMemo(() => studentApi(api), []);
  const store = useMemo(() => offlineStore(), []);
  const { state, status, message, busy, offline, rate, reload } = useReview(calls, store);
  const [revealedId, setRevealedId] = useState<string | null>(null);
  const card = current(state);
  // Keyed to the card, so the next card always starts hidden.
  const revealed = !!card && revealedId === `${card.id}:${state.index}`;

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  // After a session the due counts have changed: re-plan the reminders.
  useEffect(() => {
    if (status === 'done') refreshNow();
  }, [status]);
  const offerDeps = useMemo(
    () => ({ load: loadPrefs, save: savePrefs, device: phoneReminders, refresh: refreshNow }),
    [],
  );
  const offer = useReminderOffer(offerDeps, status === 'done' ? state.reviewed : 0);

  // The Ask box is the last thing on the screen, so the keyboard would cover
  // it. The screen shrinks above the keyboard, and once the keyboard is up
  // (or an answer arrives) the scroll moves to the box. It is the only text
  // field here, so any keyboard on this screen is for it.
  const scroll = useRef<ScrollViewInstance>(null);
  const showAsk = () => setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 250);
  useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidShow', showAsk);
    return () => sub.remove();
  }, []);

  return (
    <SafeAreaView style={styles.page} edges={['top', 'bottom']}>
      <View style={styles.top}>
        <Pressable onPress={close} accessibilityRole="button" accessibilityLabel="End review" hitSlop={8} style={styles.close}>
          <X color={color.text2} size={24} strokeWidth={1.8} />
        </Pressable>
        <View style={styles.track} accessibilityLabel={`${state.reviewed} of ${state.total} reviewed`}>
          <View style={[styles.fill, { width: `${Math.round(progress(state) * 100)}%` }]} />
        </View>
        <Text style={styles.count}>{state.total ? `${Math.min(state.reviewed + 1, state.total)}/${state.total}` : ''}</Text>
      </View>

      <KeyboardAvoidingView style={styles.grow} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView
          ref={scroll}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive">
        {message ? <Notice tone={status === 'error' ? 'error' : 'info'}>{message}</Notice> : null}

        {status === 'loading' ? (
          <View style={styles.center}>
            <ActivityIndicator color={color.brandText} />
          </View>
        ) : null}

        {status === 'error' ? <Button label="Try again" onPress={reload} /> : null}

        {status === 'done' ? (
          <Window title="session_complete" solid>
            <View style={styles.doneBody}>
              <Text style={styles.doneTitle}>
                {state.reviewed ? `You reviewed ${state.reviewed} card${state.reviewed === 1 ? '' : 's'}.` : 'Nothing was due.'}
              </Text>
              <Text style={styles.doneText}>
                {state.reviewed ? 'Each one comes back when it is due.' : 'New cards appear here after you scan a page.'}
              </Text>
              {offer.state === 'offering' ? (
                <View style={styles.offer} testID="reminder-offer">
                  <Text style={styles.offerText}>
                    {`Want a reminder when cards are due? One a day at ${String(offer.time.hour).padStart(2, '0')}:${String(offer.time.minute).padStart(2, '0')}, only when there's something to review.`}
                  </Text>
                  <Button label="Remind me" onPress={offer.accept} testID="reminder-accept" />
                  <Button variant="secondary" label="Not now" onPress={offer.decline} testID="reminder-decline" />
                </View>
              ) : null}
              {offer.state === 'accepted' ? (
                <Notice tone="success">Reminders are on. Change the time in Settings.</Notice>
              ) : null}
              {offer.state === 'blocked' ? (
                <Notice tone="info">Notifications are off for AnalytIQ. You can turn them on in Settings.</Notice>
              ) : null}
              <Button label="Back home" onPress={close} testID="back-home" />
            </View>
          </Window>
        ) : null}

        {status === 'reviewing' && card ? (
          <>
            <Pressable
              onPress={() => setRevealedId(`${card.id}:${state.index}`)}
              disabled={revealed}
              accessibilityRole="button"
              accessibilityHint={revealed ? undefined : 'Shows the answer'}
              testID="card">
              <Window title={cardTitle(card)} solid>
                <View style={styles.cardBody}>
                  <Text style={styles.front}>{mathText(card.front)}</Text>
                  {revealed ? (
                    <>
                      <View style={styles.rule} />
                      <Text style={styles.back}>{mathText(card.back)}</Text>
                      {card.source_quote ? (
                        <>
                          <Text style={styles.fromLabel}>From your slide{card.page_no ? `, page ${card.page_no}` : ''}</Text>
                          <View style={styles.quote}>
                            <Text style={styles.quoteText}>“{mathText(card.source_quote)}”</Text>
                          </View>
                          {card.source_page_id ? (
                            <Pressable
                              onPress={() => router.push({ pathname: '/page/[id]', params: { id: card.source_page_id!, title: cardTitle(card) } })}
                              accessibilityRole="link"
                              hitSlop={8}
                              style={styles.viewPage}>
                              <Text style={styles.viewPageText}>See the page</Text>
                            </Pressable>
                          ) : null}
                        </>
                      ) : null}
                    </>
                  ) : (
                    <Text style={styles.tapHint}>Tap to show the answer</Text>
                  )}
                </View>
              </Window>
            </Pressable>

            {revealed ? (
              <>
                <Text style={styles.ask}>How well did you know it?</Text>
                <View style={styles.ratings}>
                  {RATINGS.map((r) => (
                    <Pressable
                      key={r.rating}
                      onPress={() => rate(r.rating)}
                      disabled={busy}
                      accessibilityRole="button"
                      accessibilityLabel={`${r.label}, comes back in ${humanInterval(card.intervals[r.key]) || 'a while'}`}
                      testID={`rate-${r.key}`}
                      style={({ pressed }) => [styles.rate, pressed && styles.ratePressed, busy && styles.rateBusy]}>
                      <Text style={[styles.rateLabel, { color: r.tint }]}>{r.label}</Text>
                      <Text style={styles.rateInterval}>{humanInterval(card.intervals[r.key])}</Text>
                    </Pressable>
                  ))}
                </View>
                {/* Keyed to the card: a new card starts a new conversation. */}
                {!offline ? <AskCard key={`${card.id}:${state.index}`} cardId={card.id} pageNo={card.page_no} onActive={showAsk} /> : null}
              </>
            ) : (
              <View style={styles.revealButton}>
                <Button label="Show answer" onPress={() => setRevealedId(`${card.id}:${state.index}`)} testID="show-answer" />
              </View>
            )}
          </>
        ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.bg },
  grow: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: space[4], paddingVertical: space[2] },
  close: { width: touch.min, height: touch.min, alignItems: 'center', justifyContent: 'center' },
  track: { flex: 1, height: 4, borderRadius: 2, backgroundColor: color.surface, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: color.brand },
  count: { color: color.text2, fontSize: 13, minWidth: 40, textAlign: 'right' },
  content: { padding: space[5], paddingTop: space[4], flexGrow: 1 },
  center: { paddingVertical: space[12], alignItems: 'center' },
  cardBody: { padding: space[5] },
  front: { color: color.text, fontSize: size.xl, fontWeight: '700', lineHeight: 28 },
  tapHint: { color: color.text2, fontSize: size.sm, marginTop: space[6] },
  rule: { height: 1, backgroundColor: color.border, marginVertical: space[5] },
  back: { color: color.text, fontSize: size.lg, lineHeight: 26, fontFamily: font.body },
  fromLabel: { color: color.text2, fontSize: size.xs, marginTop: space[5], marginBottom: 6 },
  quote: { borderLeftWidth: 2, borderLeftColor: color.brand, paddingLeft: space[3] },
  quoteText: { color: '#c9d2e3', fontSize: size.sm, lineHeight: 21 },
  viewPage: { minHeight: touch.min, justifyContent: 'center', alignSelf: 'flex-start' },
  viewPageText: { color: color.brandText, fontSize: size.sm, fontWeight: weight.semibold },
  ask: { color: color.text2, fontSize: 13, textAlign: 'center', marginTop: space[5], marginBottom: space[3] },
  ratings: { flexDirection: 'row', gap: space[2] },
  rate: {
    flex: 1,
    height: 60,
    borderRadius: radius.md,
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ratePressed: { backgroundColor: color.card },
  rateBusy: { opacity: 0.6 },
  rateLabel: { fontSize: size.sm, fontWeight: weight.semibold },
  rateInterval: { color: color.text2, fontSize: 11, marginTop: 2 },
  revealButton: { marginTop: space[5] },
  doneBody: { padding: space[5], gap: space[3] },
  doneTitle: { color: color.text, fontSize: size.xl, fontWeight: '700' },
  doneText: { color: color.text2, fontSize: size.base, lineHeight: 23 },
  offer: { gap: space[3], paddingTop: space[3], borderTopWidth: 1, borderTopColor: color.border },
  offerText: { color: color.text, fontSize: size.sm, lineHeight: 21 },
});
