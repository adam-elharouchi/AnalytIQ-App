import { Linking, StyleSheet, Text, View } from 'react-native';

import { color, size, space } from '@/theme/tokens';

import { Button } from './Button';
import { Screen } from './Screen';
import { Window } from './Window';
import { Wordmark } from './Wordmark';

/**
 * Shown when the server says this build is too old (426, D-051) or when
 * /api/v1/app/config's minimum is above it. Nothing else is reachable:
 * an old build talking to a newer API is how data gets mangled.
 */
export function UpdateRequiredScreen({ storeUrl }: { storeUrl: string | null }) {
  return (
    <Screen centered>
      <View style={styles.head}>
        <Wordmark />
      </View>
      <Window title="update_required" solid>
        <View style={styles.body}>
          <Text style={styles.title}>Time to update</Text>
          <Text style={styles.text}>
            This version of AnalytIQ is no longer supported. Update the app to keep studying — your
            cards and scans are safe on our side.
          </Text>
          {storeUrl ? (
            <Button label="Open the store" onPress={() => Linking.openURL(storeUrl)} testID="open-store" />
          ) : (
            <Text style={styles.text}>Find AnalytIQ in your app store and tap Update.</Text>
          )}
        </View>
      </Window>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { alignItems: 'center', marginBottom: space[8] },
  body: { padding: space[5], gap: space[4] },
  title: { color: color.text, fontSize: size.xl, fontWeight: '700' },
  text: { color: color.text2, fontSize: size.base, lineHeight: 23 },
});
