/**
 * One photographed problem: waits while it is solved, then shows the
 * solution. Also where Decks and "Earlier problems" open a problem, so a
 * solve that failed or never started can be tried again from here.
 */
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { api } from '@/api';
import { studentApi, type Solution } from '@/api/student';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { Window } from '@/components/Window';
import { messageFor } from '@/lib/errors';
import { mathText } from '@/lib/mathText';
import { badge, prettyExpr, problemText, SOLVE_POLL_MS, solveView, stepResult, type SolveView } from '@/solve/view';
import { color, font, radius, size, space, weight } from '@/theme/tokens';

export default function Problem() {
  const { sourceId } = useLocalSearchParams<{ sourceId: string }>();
  const id = String(sourceId);
  const calls = useMemo(() => studentApi(api), []);
  const [view, setView] = useState<SolveView | null>(null);
  const [solution, setSolution] = useState<Solution | null>(null);
  const [photo, setPhoto] = useState<{ pageId: string; url: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const polls = useRef(0);
  const loaded = useRef(false);

  const poll = useCallback(async () => {
    try {
      const next = solveView(await calls.solveStatus(id), polls.current);
      polls.current += 1;
      loaded.current = true;
      setView(next);
      if (next.phase === 'solved') setSolution(await calls.solution(next.solutionId));
    } catch (e) {
      // One dropped poll is not a failed solve; only say so before anything loaded.
      if (!loaded.current) setError(messageFor(e));
    }
  }, [calls, id]);

  useEffect(() => {
    Promise.resolve().then(poll);
  }, [poll]);

  const solving = !view || view.phase === 'solving';
  useEffect(() => {
    if (!solving || error) return;
    const t = setInterval(poll, SOLVE_POLL_MS);
    return () => clearInterval(t);
  }, [solving, error, poll]);

  // The photo, so the student can check what was read.
  useEffect(() => {
    let alive = true;
    calls
      .source(id)
      .then(async (src) => {
        const page = src.pages.find((p) => p.has_image);
        if (!page) return;
        const url = await calls.pageImageUrl(page.id);
        if (alive) setPhoto({ pageId: page.id, url });
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [calls, id]);

  async function solveAgain() {
    setStarting(true);
    setError(null);
    try {
      await calls.startSolve(id);
      polls.current = 0;
      setView({ phase: 'solving' });
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setStarting(false);
    }
  }

  function checkAgain() {
    polls.current = 0;
    setView({ phase: 'solving' });
  }

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
      {error ? <Notice tone="error">{error}</Notice> : null}

      {photo ? (
        <Pressable
          onPress={() => router.push({ pathname: '/page/[id]', params: { id: photo.pageId, title: 'Problem' } })}
          accessibilityRole="imagebutton"
          accessibilityLabel="The problem photo, tap to enlarge">
          <Image source={{ uri: photo.url }} style={styles.photo} contentFit="contain" />
        </Pressable>
      ) : null}

      {solving && !error ? (
        <Window title="solving…" solid testID="solving">
          <View style={styles.body}>
            <Text style={styles.heading}>Solving</Text>
            <ActivityIndicator color={color.brandText} style={styles.spinner} />
            <Text style={styles.meta}>Reading the problem, then working each step through a maths engine. Usually under a minute.</Text>
          </View>
        </Window>
      ) : null}

      {view?.phase === 'slow' ? (
        <Window title="still_solving" solid>
          <View style={styles.body}>
            <Text style={styles.heading}>Taking longer than usual</Text>
            <Text style={styles.meta}>It keeps going without this screen. Check back in a minute.</Text>
            <Button label="Check again" onPress={checkAgain} testID="check-again" />
          </View>
        </Window>
      ) : null}

      {view?.phase === 'failed' || view?.phase === 'not_started' ? (
        <Window title={view.phase === 'failed' ? 'not_solved' : 'problem'} solid>
          <View style={styles.body}>
            <Text style={styles.heading}>{view.phase === 'failed' ? "This one wasn't solved" : 'Not solved yet'}</Text>
            {view.phase === 'failed' ? <Text style={styles.meta}>{view.reason}</Text> : null}
            <Button label={view.phase === 'failed' ? 'Try again' : 'Solve it'} onPress={solveAgain} loading={starting} testID="solve-again" />
          </View>
        </Window>
      ) : null}

      {view?.phase === 'solved' && !solution ? <ActivityIndicator color={color.brandText} style={styles.spinner} /> : null}
      {solution ? <SolutionView s={solution} /> : null}
    </ScrollView>
  );
}

function SolutionView({ s }: { s: Solution }) {
  const b = badge(s);
  const tone = b.tone === 'success' ? color.success : color.warning;
  return (
    <>
      <Window title="solution" solid testID="solution">
        <View style={styles.body}>
          {s.problem ? <Text style={styles.problem}>{problemText(s.problem)}</Text> : null}
          <View style={[styles.badge, { borderLeftColor: tone }]}>
            <Text style={[styles.badgeText, { color: tone }]} testID="badge">
              {b.label}
            </Text>
            <Text style={styles.meta}>{b.detail}</Text>
          </View>
          {s.verified && s.mismatch && s.ai_answer ? (
            <Text style={styles.meta} testID="corrected">
              {`The AI's own answer was ${mathText(s.ai_answer)}. The engine's working disagrees, so the computed answer is shown.`}
            </Text>
          ) : null}
          {!s.verified && s.unverified_reason ? (
            <Text style={styles.meta} testID="unverified">
              {`Couldn't check ${s.unverified_reason}. Treat the unchecked steps as a guide, not a result.`}
            </Text>
          ) : null}
        </View>
      </Window>

      {s.steps.map((step, i) => {
        const result = stepResult(step);
        return (
          <Window key={i} title={`step ${i + 1}`} solid testID={`step-${i}`}>
            <View style={styles.body}>
              {step.explain ? <Text style={styles.explain}>{mathText(step.explain)}</Text> : null}
              {step.expression ? <Text style={styles.expr}>{prettyExpr(step.expression)}</Text> : null}
              {result ? (
                <Text style={styles.result}>= {result}</Text>
              ) : step.expression ? (
                <Text style={styles.unchecked}>Not checked{step.reason ? ` — ${step.reason}` : ''}</Text>
              ) : (
                <Text style={styles.meta}>Nothing to compute in this step.</Text>
              )}
            </View>
          </Window>
        );
      })}

      {s.computed_answer ? (
        <Window title="answer" solid testID="answer">
          <View style={styles.body}>
            <Text style={styles.answerLabel}>Computed answer</Text>
            <Text style={styles.answer}>{prettyExpr(s.computed_answer)}</Text>
          </View>
        </Window>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.bg },
  content: { padding: space[5], gap: space[4], paddingBottom: space[12] },
  body: { padding: space[5], gap: space[3] },
  photo: { width: '100%', height: 200, borderRadius: radius.md, backgroundColor: color.card },
  heading: { color: color.text, fontSize: size.xl, fontWeight: '700' },
  meta: { color: color.text2, fontSize: size.sm, lineHeight: 20 },
  spinner: { alignSelf: 'flex-start' },
  problem: { color: color.text, fontSize: size.lg, fontWeight: weight.semibold, lineHeight: 25 },
  badge: { borderLeftWidth: 3, paddingLeft: space[3], gap: 2 },
  badgeText: { fontSize: size.base, fontWeight: weight.heavy },
  explain: { color: color.text, fontSize: size.base, lineHeight: 23 },
  expr: { color: color.text2, fontFamily: font.mono, fontSize: size.sm, lineHeight: 20 },
  result: { color: color.text, fontSize: size.lg, fontWeight: weight.semibold },
  unchecked: { color: color.warning, fontSize: size.sm, lineHeight: 20 },
  answerLabel: { color: color.text2, fontSize: size.xs, fontWeight: weight.semibold, textTransform: 'uppercase', letterSpacing: 0.8 },
  answer: { color: color.text, fontSize: size['2xl'], fontWeight: weight.heavy },
});
