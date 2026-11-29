/** Every scan, newest first. A tap opens its deck, its check screen or Solve. */
import { router, useFocusEffect, useIsFocused } from 'expo-router';
import { useBottomTabBarHeight } from 'expo-router/js-tabs';
import { ChevronRight } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { api } from '@/api';
import { studentApi, type SourceSummary } from '@/api/student';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { Window } from '@/components/Window';
import { useSources } from '@/decks/useSources';
import { destination, shortDate, statusLabel, summary } from '@/decks/view';
import { OFFLINE_NOTE } from '@/offline/fallback';
import { color, radius, size, space, weight } from '@/theme/tokens';

export default function Decks() {
  const calls = useMemo(() => studentApi(api), []);
  const tabBar = useBottomTabBarHeight();
  const { sources, error, offline, load } = useSources(calls, useIsFocused());
  const [refreshing, setRefreshing] = useState(false);

  // Back from a deck, the counts should already reflect what was deleted.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  function open(s: SourceSummary) {
    const to = destination(s);
    if (to.screen === 'deck') router.push({ pathname: '/deck/[sourceId]', params: { sourceId: to.sourceId } });
    else if (to.screen === 'check') router.push({ pathname: '/check/[sourceId]', params: { sourceId: to.sourceId } });
    else router.push({ pathname: '/problem/[sourceId]', params: { sourceId: to.sourceId } });
  }

  return (
    <FlatList
      style={styles.page}
      contentContainerStyle={[styles.content, { paddingBottom: tabBar + space[5] }]}
      data={sources ?? []}
      keyExtractor={(s) => s.id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={color.text2} />}
      ListHeaderComponent={
        error ? <Notice tone="error">{error}</Notice> : offline ? <Notice tone="info">{OFFLINE_NOTE}</Notice> : undefined
      }
      ListEmptyComponent={
        !sources ? (
          error ? undefined : <ActivityIndicator color={color.brandText} style={styles.loading} />
        ) : (
          <Window title="decks">
            <View style={styles.emptyBody}>
              <Text style={styles.emptyHeading}>Nothing scanned yet</Text>
              <Text style={styles.emptyText}>
                Photograph a few pages of slides or notes, and the cards made from them appear here.
              </Text>
              <Button label="Scan your first pages" onPress={() => router.push('/scan')} testID="scan-first" />
            </View>
          </Window>
        )
      }
      renderItem={({ item, index }) => (
        <Pressable
          onPress={() => open(item)}
          accessibilityRole="button"
          accessibilityLabel={`${item.title || 'Untitled scan'}, ${statusLabel(item.status)}, ${summary(item)}`}
          testID={`source-${item.id}`}
          style={({ pressed }) => [
            styles.row,
            index === 0 && styles.first,
            index === (sources?.length ?? 0) - 1 && styles.last,
            pressed && styles.pressed,
          ]}>
          <View style={styles.rowText}>
            <Text style={styles.rowTitle} numberOfLines={1}>
              {item.title || (item.mode === 'problem' ? 'A problem' : 'Untitled scan')}
            </Text>
            <Text style={styles.rowMeta} numberOfLines={1}>
              {summary(item)}
            </Text>
          </View>
          <View style={styles.rowEnd}>
            <Text style={[styles.status, { color: toneFor(item.status) }]}>{statusLabel(item.status)}</Text>
            <Text style={styles.date}>{shortDate(item.created_at)}</Text>
          </View>
          <ChevronRight color={color.text2} size={18} strokeWidth={2} />
        </Pressable>
      )}
    />
  );
}

/** Colour only supports the word next to it; it never carries it alone. */
function toneFor(status: string) {
  if (status === 'ready') return color.success;
  if (status === 'failed') return color.danger;
  if (status === 'extracting' || status === 'generating' || status === 'solving') return color.brandText;
  return color.text2;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.bg },
  content: { padding: space[5] },
  loading: { marginTop: space[8] },
  emptyBody: { padding: space[5], gap: space[3] },
  emptyHeading: { color: color.text, fontSize: size.lg, fontWeight: '700' },
  emptyText: { color: color.text2, fontSize: size.sm, lineHeight: 20, marginBottom: space[2] },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    padding: space[4],
    backgroundColor: color.surface,
    borderColor: color.border,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderBottomWidth: 1,
  },
  first: { borderTopWidth: 1, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  last: { borderBottomLeftRadius: radius.lg, borderBottomRightRadius: radius.lg },
  pressed: { backgroundColor: color.card },
  rowText: { flex: 1 },
  rowTitle: { color: color.text, fontSize: size.base, fontWeight: weight.semibold },
  rowMeta: { color: color.text2, fontSize: 13, marginTop: 2 },
  rowEnd: { alignItems: 'flex-end' },
  status: { fontSize: 13, fontWeight: weight.semibold },
  date: { color: color.text2, fontSize: size.xs, marginTop: 2 },
});
