/**
 * Practice questions from one scan, one at a time. The server marks every
 * answer; this screen shows the mark, the student's own words that earned
 * it, and then the right answer.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { api } from '@/api';
import { studentApi, type AttemptResult, type PracticeExercise } from '@/api/student';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { Window } from '@/components/Window';
import { messageFor } from '@/lib/errors';
import { mathText } from '@/lib/mathText';
import { answerToShow, criterionLine, hasAnswer, pendingNote, totals, verdict, type Tone } from '@/practice/marking';
import { color, font, radius, size, space, touch, weight } from '@/theme/tokens';

const KIND: Record<string, string> = { mcq: 'Multiple choice', numeric: 'Numeric', short: 'Short answer' };

export default function Practice() {
  const { sourceId } = useLocalSearchParams<{ sourceId: string }>();
  const id = String(sourceId);
  const calls = useMemo(() => studentApi(api), []);
  const [exercises, setExercises] = useState<PracticeExercise[] | null>(null);
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState('');
  const [result, setResult] = useState<AttemptResult | null>(null);
  const [results, setResults] = useState<AttemptResult[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const { exercises: list } = await calls.practice(id);
      setExercises(list);
      setIndex(0);
      setAnswer('');
      setResult(null);
      setResults([]);
    } catch (e) {
      setError(messageFor(e));
    }
  }, [calls, id]);

  useEffect(() => {
    Promise.resolve().then(load);
  }, [load]);

  const current = exercises?.[index];
  const finished = !!exercises?.length && index >= exercises.length;

  async function check() {
    if (!current || busy) return;
    if (!hasAnswer(answer)) return setError('Give an answer first.');
    setBusy(true);
    setError(null);
    try {
      const r = await calls.attempt(current.id, answer.trim());
      setResult(r);
      setResults((all) => [...all, r]);
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setBusy(false);
    }
  }

  function next() {
    setIndex((i) => i + 1);
    setAnswer('');
    setResult(null);
    setError(null);
  }

  return (
    <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={100}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {error ? <Notice tone="error">{error}</Notice> : null}

        {!exercises && !error ? <ActivityIndicator color={color.brandText} style={styles.loading} /> : null}

        {exercises && !exercises.length ? (
          <Window title="practice" solid>
            <View style={styles.body}>
              <Text style={styles.heading}>Nothing to practise yet</Text>
              <Text style={styles.meta}>This scan has no practice questions. Cards are still there to review.</Text>
              <Button variant="secondary" label="Back to the deck" onPress={() => router.back()} />
            </View>
          </Window>
        ) : null}

        {current ? (
          <Window title={`question ${index + 1} of ${exercises!.length}${current.page_no ? ` · p.${current.page_no}` : ''}`} solid testID="question">
            <View style={styles.body}>
              <Text style={styles.kind}>{KIND[current.type] ?? 'Question'}</Text>
              <Text style={styles.prompt}>{mathText(current.prompt)}</Text>

              <AnswerInput exercise={current} value={answer} onChange={setAnswer} result={result} />

              {result ? (
                <Marked exercise={current} result={result} />
              ) : (
                <Button label="Check answer" onPress={check} loading={busy} testID="check-answer" />
              )}

              {result ? (
                <Button
                  label={index + 1 < exercises!.length ? 'Next question' : 'See how you did'}
                  onPress={next}
                  testID="next"
                />
              ) : null}
            </View>
          </Window>
        ) : null}

        {finished ? <Finished results={results} onAgain={load} /> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function AnswerInput({
  exercise,
  value,
  onChange,
  result,
}: {
  exercise: PracticeExercise;
  value: string;
  onChange: (v: string) => void;
  result: AttemptResult | null;
}) {
  const locked = !!result;
  if (exercise.type === 'mcq' && exercise.options?.length) {
    return (
      <View style={styles.options} accessibilityRole="radiogroup">
        {exercise.options.map((o, i) => {
          const chosen = value === o;
          // After marking: the right option is green, a wrong pick is red.
          const right = locked && result!.correct_answer != null && sameOption(o, result!.correct_answer);
          const wrongPick = locked && chosen && !right && result!.correct === false;
          return (
            <Pressable
              key={i}
              onPress={() => !locked && onChange(o)}
              disabled={locked}
              accessibilityRole="radio"
              accessibilityState={{ checked: chosen, disabled: locked }}
              accessibilityLabel={`${mathText(o)}${right ? ', the right answer' : wrongPick ? ', your answer, not right' : ''}`}
              testID={`option-${i}`}
              style={[
                styles.option,
                chosen && styles.optionChosen,
                right && styles.optionRight,
                wrongPick && styles.optionWrong,
              ]}>
              <Text style={styles.optionLetter}>{String.fromCharCode(65 + i)}</Text>
              <Text style={styles.optionText}>{mathText(o)}</Text>
              {right ? <Text style={[styles.optionMark, { color: color.success }]}>Right answer</Text> : null}
              {wrongPick ? <Text style={[styles.optionMark, { color: color.danger }]}>Your answer</Text> : null}
            </Pressable>
          );
        })}
      </View>
    );
  }
  const numeric = exercise.type === 'numeric';
  return (
    <TextInput
      value={value}
      onChangeText={onChange}
      editable={!locked}
      multiline={!numeric}
      keyboardType={numeric ? 'numbers-and-punctuation' : 'default'}
      placeholder={numeric ? 'Your answer' : 'Your answer in a sentence or two'}
      placeholderTextColor={color.text2}
      keyboardAppearance="dark"
      accessibilityLabel="Your answer"
      testID="answer"
      style={[styles.input, !numeric && styles.inputLong, locked && styles.locked]}
    />
  );
}

/** The server compares options after trimming and case-folding; so does this. */
const sameOption = (a: string, b: string) => a.trim().replace(/\s+/g, ' ').toLowerCase() === b.trim().replace(/\s+/g, ' ').toLowerCase();

const TONE: Record<Tone, string> = {
  success: color.success,
  warning: color.warning,
  danger: color.danger,
  info: color.brandText,
};

function Marked({ exercise, result }: { exercise: PracticeExercise; result: AttemptResult }) {
  const v = verdict(result);
  const shown = answerToShow(exercise.type, result);
  return (
    <View style={styles.marked} testID="marked">
      <View style={[styles.verdict, { borderLeftColor: TONE[v.tone] }]}>
        <Text style={[styles.verdictText, { color: TONE[v.tone] }]} testID="verdict">
          {v.label}
        </Text>
        {result.pending ? (
          <Text style={styles.meta} testID="pending-note">
            {pendingNote(result)}
          </Text>
        ) : result.feedback && !result.criteria.length ? (
          <Text style={styles.meta}>{mathText(result.feedback)}</Text>
        ) : null}
      </View>

      {result.criteria.map((c, i) => {
        const line = criterionLine(c);
        return (
          <View key={i} style={styles.criterion}>
            <Text style={[styles.criterionMark, { color: line.met ? color.success : color.text2 }]}>{line.met ? '✓' : '–'}</Text>
            <Text style={styles.criterionText}>{mathText(line.text)}</Text>
          </View>
        );
      })}

      {shown ? (
        <View style={styles.answerBox} testID="right-answer">
          <Text style={styles.answerLabel}>{exercise.type === 'short' ? 'A full answer' : 'The answer'}</Text>
          <Text style={styles.answerText}>{mathText(shown)}</Text>
        </View>
      ) : null}

      {result.explanation ? <Text style={styles.explanation}>{mathText(result.explanation)}</Text> : null}

      {exercise.source_quote ? (
        <View style={styles.quote}>
          <Text style={styles.quoteText}>{mathText(exercise.source_quote)}</Text>
          {exercise.page_no ? <Text style={styles.quotePage}>Page {exercise.page_no}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

function Finished({ results, onAgain }: { results: AttemptResult[]; onAgain: () => void }) {
  const t = totals(results);
  return (
    <Window title="practice_done" solid testID="finished">
      <View style={styles.body}>
        <Text style={styles.heading}>Done</Text>
        <Text style={styles.score} testID="score">
          {t.marked ? `${t.earned} of ${t.marked}` : 'Nothing marked yet'}
        </Text>
        <Text style={styles.meta}>
          {t.marked ? 'Partly right answers count for part of a point.' : ''}
          {t.pending
            ? `${t.marked ? ' ' : ''}${t.pending} answer${t.pending === 1 ? ' is' : 's are'} saved to be marked later, on Home.`
            : ''}
        </Text>
        <Button label="Practise again" onPress={onAgain} testID="again" />
        <Button variant="secondary" label="Back to the deck" onPress={() => router.back()} />
      </View>
    </Window>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.bg },
  content: { padding: space[5], gap: space[4], paddingBottom: space[12] },
  loading: { marginTop: space[8] },
  body: { padding: space[5], gap: space[3] },
  heading: { color: color.text, fontSize: size.xl, fontWeight: '700' },
  score: { color: color.text, fontSize: size['3xl'], fontWeight: weight.heavy },
  meta: { color: color.text2, fontSize: size.sm, lineHeight: 20 },
  kind: { color: color.text2, fontSize: size.xs, fontWeight: weight.semibold, textTransform: 'uppercase', letterSpacing: 0.8 },
  prompt: { color: color.text, fontSize: size.lg, fontWeight: weight.semibold, lineHeight: 25 },
  options: { gap: space[2] },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    minHeight: touch.min,
    padding: space[3],
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.surface,
  },
  optionChosen: { borderColor: color.brand, backgroundColor: color.brandTint },
  optionRight: { borderColor: color.success },
  optionWrong: { borderColor: color.danger },
  optionLetter: { color: color.text2, fontFamily: font.mono, fontSize: size.sm },
  optionText: { color: color.text, fontSize: size.base, flex: 1, lineHeight: 22 },
  optionMark: { fontSize: size.xs, fontWeight: weight.semibold },
  input: {
    minHeight: touch.field,
    borderRadius: radius.md,
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
    paddingHorizontal: 14,
    paddingVertical: space[3],
    fontSize: size.base,
    color: color.text,
  },
  inputLong: { minHeight: 110, textAlignVertical: 'top', lineHeight: 22 },
  locked: { opacity: 0.7 },
  marked: { gap: space[3] },
  verdict: { borderLeftWidth: 3, paddingLeft: space[3], gap: 4 },
  verdictText: { fontSize: size.lg, fontWeight: weight.heavy },
  criterion: { flexDirection: 'row', gap: space[2] },
  criterionMark: { fontSize: size.base, fontWeight: weight.heavy, width: 16 },
  criterionText: { color: color.text, fontSize: size.sm, lineHeight: 20, flex: 1 },
  answerBox: { backgroundColor: color.surface, borderRadius: radius.md, padding: space[3], gap: 4 },
  answerLabel: { color: color.text2, fontSize: size.xs, fontWeight: weight.semibold },
  answerText: { color: color.text, fontSize: size.base, lineHeight: 22 },
  explanation: { color: color.text, fontSize: size.sm, lineHeight: 21 },
  quote: { borderLeftWidth: 2, borderLeftColor: color.brand, paddingLeft: space[3], gap: 2 },
  quoteText: { color: color.text2, fontSize: 13, lineHeight: 19, fontStyle: 'italic' },
  quotePage: { color: color.text2, fontSize: size.xs, fontFamily: font.mono },
});
