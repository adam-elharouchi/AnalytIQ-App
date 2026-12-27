import { router, useFocusEffect, useIsFocused } from 'expo-router';
import { useBottomTabBarHeight } from 'expo-router/js-tabs';
import { ChevronRight, Flame } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { api } from '@/api';
import { studentApi, type RecentSource } from '@/api/student';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { ScanThumb } from '@/components/ScanThumb';
import { Window } from '@/components/Window';
import { openScan } from '@/decks/open';
import { scanTitle } from '@/decks/view';
import { useHome } from '@/home/useHome';
import { mathText } from '@/lib/mathText';
import { useUnmarked } from '@/practice/useUnmarked';
import { color, radius, size, space, touch, weight } from '@/theme/tokens';

/** A rough guide for the time line, not a measurement: ~20 s a card. */
const SECONDS_PER_CARD = 20;

export default function Home() {
  const calls = useMemo(() => studentApi(api), []);
  const tabBar = useBottomTabBarHeight();
  const { data, error, load } = useHome(calls, useIsFocused());
  const unmarked = useUnmarked(calls);
  const loadUnmarked = unmarked.load;
  const [refreshing, setRefreshing] = useState(false);

  // Back from a review session, the count should already be lower.
  useFocusEffect(
    useCallback(() => {
      load();
      loadUnmarked();
    }, [load, loadUnmarked]),
  );

  async function refresh() {
    setRefreshing(true);
    await Promise.all([load(), loadUnmarked()]);
    setRefreshing(false);
  }

  const due = data?.due_today ?? 0;
  const minutes = Math.max(1, Math.round((due * SECONDS_PER_CARD) / 60));

  return (
    <ScrollView
      style={styles.page}
      contentContainerStyle={[styles.content, { paddingBottom: tabBar + space[5] }]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={color.text2} />}>
      {error ? <Notice tone="error">{error}</Notice> : null}

      <Window title="due_today" style={styles.block} testID="due-window">
        <View style={styles.dueBody}>
          <View style={styles.dueRow}>
            <Text style={styles.dueCount} testID="due-count">
              {data ? due : '–'}
            </Text>
            <Text style={styles.dueLabel}>{due === 1 ? 'card due' : 'cards due'}</Text>
            {data && data.streak_days > 0 ? (
              <View style={styles.streak} accessibilityLabel={`${data.streak_days} day streak`}>
                <Flame color={color.warning} size={16} strokeWidth={2} />
                <Text style={styles.streakText}>{data.streak_days}</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.meta}>
            {!data
              ? 'Loading…'
              : due
                ? `About ${minutes} minute${minutes === 1 ? '' : 's'} · ${data.reviewed_today} of ${data.daily_goal} reviewed today`
                : data.reviewed_today
                  ? `All caught up — ${data.reviewed_today} reviewed today.`
                  : 'Nothing due. Scan a page to make some cards.'}
          </Text>
          <Button
            label="Start review"
            onPress={() => router.push('/review')}
            disabled={!data || !due}
            testID="start-review"
          />
        </View>
      </Window>

      <View style={styles.block}>
        <Button variant="secondary" label="Scan new pages" onPress={() => router.push('/scan')} testID="scan-new" />
      </View>

      {unmarked.attempts.length ? (
        <>
          <Text style={styles.section}>Answers to mark</Text>
          <View style={styles.list} testID="unmarked">
            {unmarked.attempts.map((a, i) => {
              const outcome = unmarked.outcomes[a.id];
              return (
                <View key={a.id} style={[styles.markRow, i < unmarked.attempts.length - 1 && styles.rowBorder]}>
                  <Text style={styles.rowTitle} numberOfLines={2}>
                    {mathText(a.prompt)}
                  </Text>
                  <Text style={styles.rowMeta} numberOfLines={2}>
                    You wrote: {a.answer}
                  </Text>
                  {outcome?.kind === 'marked' ? (
                    <Text style={styles.markDone} testID={`marked-${a.id}`}>
                      {outcome.label}
                      {outcome.feedback ? ` — ${outcome.feedback}` : ''}
                    </Text>
                  ) : (
                    <>
                      {outcome?.kind === 'error' ? <Text style={styles.markError}>{outcome.message}</Text> : null}
                      <Pressable
                        onPress={() => unmarked.mark(a.id)}
                        disabled={!!unmarked.marking}
                        accessibilityRole="button"
                        accessibilityLabel="Mark this answer"
                        testID={`mark-${a.id}`}
                        style={({ pressed }) => [styles.markButton, pressed && styles.markPressed, !!unmarked.marking && styles.dim]}>
                        <Text style={styles.markText}>{unmarked.marking === a.id ? 'Marking…' : 'Mark it now'}</Text>
                      </Pressable>
                    </>
                  )}
                </View>
              );
            })}
          </View>
        </>
      ) : null}

      {data?.recent_sources.length ? (
        <>
          <Text style={styles.section}>Recent scans</Text>
          <View style={styles.list}>
            {data.recent_sources.map((s, i) => (
              <Pressable
                key={s.id}
                onPress={() => open(s)}
                accessibilityRole="button"
                accessibilityLabel={`${scanTitle(s)}, ${pagesAndStatus(s)}`}
                testID={`recent-${s.id}`}
                style={({ pressed }) => [
                  styles.row,
                  i === 0 && styles.firstRow,
                  i === data.recent_sources.length - 1 ? styles.lastRow : styles.rowBorder,
                  pressed && styles.rowPressed,
                ]}>
                <ScanThumb pageId={s.thumb_page_id} calls={calls} loadedWith={data} />
                <View style={styles.rowText}>
                  <Text style={styles.rowTitle} numberOfLines={1}>
                    {scanTitle(s)}
                  </Text>
                  <Text style={styles.rowMeta}>{pagesAndStatus(s)}</Text>
                </View>
                <ChevronRight color={color.text2} size={18} strokeWidth={2} />
              </Pressable>
            ))}
          </View>
        </>
      ) : null}
    </ScrollView>
  );
}

/** A server that doesn't say what the scan is can't tell us its screen; Decks can. */
function open(s: RecentSource) {
  if (!s.mode) router.push('/decks');
  else openScan({ id: s.id, mode: s.mode, status: s.status, cards: s.cards ?? 0, exercises: s.exercises ?? 0 });
}

function pagesAndStatus(s: RecentSource): string {
  return `${s.page_count} page${s.page_count === 1 ? '' : 's'} · ${statusLabel(s.status)}`;
}

/** The API's source statuses, in words. */
function statusLabel(status: string): string {
  switch (status) {
    case 'ready':
      return 'ready';
    case 'extracting':
      return 'reading pages…';
    case 'generating':
      return 'making cards…';
    case 'failed':
      return 'needs attention';
    default:
      return status.replace(/_/g, ' ');
  }
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.bg },
  content: { padding: space[5] },
  block: { marginBottom: space[4] },
  dueBody: { padding: space[4], paddingTop: space[5] },
  dueRow: { flexDirection: 'row', alignItems: 'baseline', gap: space[2] },
  dueCount: { color: color.text, fontSize: 44, fontWeight: weight.heavy, letterSpacing: -1.2 },
  dueLabel: { color: color.text2, fontSize: size.base, flex: 1 },
  streak: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'center',
    paddingHorizontal: space[2],
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: color.surface,
  },
  streakText: { color: color.text, fontSize: size.sm, fontWeight: weight.semibold },
  meta: { color: color.text2, fontSize: size.sm, marginTop: 4, marginBottom: space[4], lineHeight: 20 },
  section: {
    color: color.text2,
    fontSize: 13,
    fontWeight: weight.semibold,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginTop: space[4],
    marginBottom: space[2],
  },
  list: { backgroundColor: color.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: color.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], padding: space[4] },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: color.border },
  // The list's border is 1 wide, so the rows inside it round a little less.
  firstRow: { borderTopLeftRadius: radius.lg - 1, borderTopRightRadius: radius.lg - 1 },
  lastRow: { borderBottomLeftRadius: radius.lg - 1, borderBottomRightRadius: radius.lg - 1 },
  rowPressed: { backgroundColor: color.card },
  markRow: { padding: space[4], gap: 4 },
  markButton: {
    alignSelf: 'flex-start',
    minHeight: touch.min,
    justifyContent: 'center',
    paddingHorizontal: space[4],
    marginTop: space[2],
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color.borderStrong,
  },
  markPressed: { backgroundColor: color.card },
  markText: { color: color.text, fontSize: size.sm, fontWeight: weight.semibold },
  markDone: { color: color.text, fontSize: size.sm, lineHeight: 20, marginTop: space[2] },
  markError: { color: color.danger, fontSize: 13, lineHeight: 19, marginTop: space[2] },
  dim: { opacity: 0.5 },
  rowText: { flex: 1 },
  rowTitle: { color: color.text, fontSize: size.base, fontWeight: weight.semibold },
  rowMeta: { color: color.text2, fontSize: 13, marginTop: 2 },
});
