/**
 * "Ask about this card" (mockup screen 3, D-056/D-058): the Practice
 * Playground's assistant, rebuilt as a tutor for the card on screen. Every
 * answer that used the student's page ends with the page's own words; one
 * that did not says so.
 */
import { ArrowUp } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { api } from '@/api';
import { ApiError } from '@/api/client';
import { studentApi } from '@/api/student';
import { citationLine, historyForRequest, MAX_QUESTION_CHARS, questionError, type Turn } from '@/ask/conversation';
import { messageFor } from '@/lib/errors';
import { mathText } from '@/lib/mathText';
import { color, size, space, weight } from '@/theme/tokens';

import { Window } from './Window';

/**
 * `onActive` fires when the student starts typing and when an answer
 * arrives, so the screen can scroll the box into view above the keyboard.
 */
export function AskCard({ cardId, pageNo, onActive }: { cardId: string; pageNo: number | null; onActive?: () => void }) {
  const calls = useMemo(() => studentApi(api), []);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [left, setLeft] = useState<number | null>(null);

  async function send() {
    const problem = questionError(draft);
    if (problem) return setError(problem);
    if (busy) return;
    const question = draft.trim();
    const history = historyForRequest(turns);
    setError(null);
    setBusy(true);
    setTurns((t) => [...t, { role: 'user', text: question }]);
    setDraft('');
    try {
      const res = await calls.ask(cardId, question, history);
      setTurns((t) => [
        ...t,
        { role: 'assistant', text: res.answer, citation: res.citation, fromPage: res.from_page },
      ]);
      setLeft(res.questions_left_today);
      onActive?.();
    } catch (e) {
      // Give the question back so nothing typed is lost.
      setTurns((t) => t.slice(0, -1));
      setDraft(question);
      setError(e instanceof ApiError && e.status === 0 ? 'Asking needs a connection.' : messageFor(e));
    } finally {
      setBusy(false);
    }
  }

  const badge = (
    <View style={styles.badgeRow}>
      <View style={styles.badge} accessibilityElementsHidden>
        <Text style={styles.badgeText}>IQ</Text>
      </View>
      <Text style={styles.heading} accessibilityRole="header">
        Ask about this card
      </Text>
    </View>
  );

  return (
    <Window title={pageNo ? `p.${pageNo}` : ''} badge={badge} solid style={styles.window} testID="ask-window">
      <View style={styles.body}>
        {turns.map((t, i) =>
          t.role === 'user' ? (
            <Text key={i} style={[styles.msg, styles.me]}>
              {t.text}
            </Text>
          ) : (
            <View key={i} style={[styles.msg, styles.ai]}>
              <Text style={styles.aiText}>{mathText(t.text)}</Text>
              {t.citation ? (
                <Text style={styles.cite}>{citationLine(t.citation)}</Text>
              ) : (
                <Text style={styles.general}>General explanation — not from your page</Text>
              )}
            </View>
          ),
        )}
        {busy ? <ActivityIndicator color={color.brandText} style={styles.thinking} /> : null}
        {error ? (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}

        <View style={styles.ask}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder={turns.length ? 'Ask a follow-up…' : 'Ask anything about this card…'}
            placeholderTextColor={color.text2}
            keyboardAppearance="dark"
            maxLength={MAX_QUESTION_CHARS}
            multiline
            style={styles.input}
            accessibilityLabel="Your question about this card"
            onFocus={onActive}
            testID="ask-input"
          />
          <Pressable
            onPress={send}
            disabled={busy || !draft.trim()}
            accessibilityRole="button"
            accessibilityLabel="Send question"
            hitSlop={6}
            testID="ask-send"
            style={[styles.send, (busy || !draft.trim()) && styles.sendOff]}>
            <ArrowUp color={color.white} size={18} strokeWidth={2.5} />
          </Pressable>
        </View>
        {left !== null && left <= 5 ? (
          <Text style={styles.left}>
            {left} question{left === 1 ? '' : 's'} left today
          </Text>
        ) : null}
      </View>
    </Window>
  );
}

const styles = StyleSheet.create({
  window: { marginTop: space[4] },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  heading: { color: color.text, fontSize: 12, fontWeight: weight.semibold },
  badge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: color.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: color.white, fontSize: 9, fontWeight: weight.heavy },
  body: { padding: space[3], gap: space[2] },
  msg: { maxWidth: '88%', borderRadius: 12, paddingVertical: space[2], paddingHorizontal: 11 },
  me: {
    alignSelf: 'flex-end',
    backgroundColor: color.brand,
    color: color.white,
    fontSize: 13,
    lineHeight: 19,
    borderBottomRightRadius: 4,
    overflow: 'hidden',
  },
  ai: {
    alignSelf: 'flex-start',
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
    borderBottomLeftRadius: 4,
  },
  aiText: { color: color.text, fontSize: 13, lineHeight: 19 },
  cite: { color: color.brandText, fontSize: 11, marginTop: 5, lineHeight: 16 },
  general: { color: color.text2, fontSize: 11, marginTop: 5, fontStyle: 'italic' },
  thinking: { alignSelf: 'flex-start', marginLeft: space[2] },
  error: { color: color.danger, fontSize: 13 },
  ask: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    borderRadius: 20,
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
    paddingLeft: 14,
    paddingRight: 4,
    paddingVertical: 4,
    minHeight: 40,
  },
  input: { flex: 1, color: color.text, fontSize: size.sm, maxHeight: 96, paddingVertical: 6 },
  send: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: color.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendOff: { opacity: 0.4 },
  left: { color: color.text2, fontSize: 11, textAlign: 'right' },
});
