import { useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Image, Pressable, SafeAreaView, StyleSheet, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import {
  MEDIA_LABELS,
  createApiClient,
  describeUnits,
  formatRating,
  statusLabel,
  type FranchiseDetail,
  type FranchiseSummary,
} from "@canon/core";

// Same typed client and helpers as the web app, imported from packages/core.
const api = createApiClient(process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:4000");

export default function App() {
  const [list, setList] = useState<FranchiseSummary[] | null>(null);
  const [selected, setSelected] = useState<FranchiseDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.listFranchises().then(setList).catch((e: unknown) => setError(String(e)));
  }, []);

  const open = (slug: string) => {
    api
      .getFranchise(slug)
      .then((f) => setSelected(f))
      .catch((e: unknown) => setError(String(e)));
  };

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar style="auto" />
      <Text style={styles.logo}>canon</Text>
      {error && <Text style={styles.muted}>Can't reach the API ({error}). Check EXPO_PUBLIC_API_URL.</Text>}
      {!error && !list && <ActivityIndicator />}

      {selected ? (
        <FranchiseView franchise={selected} onBack={() => setSelected(null)} />
      ) : (
        <FlatList
          data={list ?? []}
          keyExtractor={(f) => f.id}
          contentContainerStyle={{ gap: 12, padding: 16 }}
          renderItem={({ item }) => (
            <Pressable style={styles.card} onPress={() => open(item.slug)} accessibilityRole="button">
              <Text style={styles.title}>{item.name}</Text>
              <Text style={styles.muted}>{item.workCount} works</Text>
            </Pressable>
          )}
        />
      )}
    </SafeAreaView>
  );
}

function FranchiseView({ franchise, onBack }: { franchise: FranchiseDetail; onBack: () => void }) {
  const entries = new Map(franchise.myEntries.map((e) => [e.workId, e]));
  return (
    <FlatList
      data={franchise.works}
      keyExtractor={(w) => w.id}
      contentContainerStyle={{ gap: 16, padding: 16 }}
      ListHeaderComponent={
        <View style={{ gap: 6, marginBottom: 8 }}>
          <Pressable onPress={onBack} accessibilityRole="button" style={{ paddingVertical: 8 }}>
            <Text style={styles.link}>‹ All franchises</Text>
          </Pressable>
          <Text style={styles.h1}>{franchise.name}</Text>
          {franchise.description ? <Text style={styles.muted}>{franchise.description}</Text> : null}
        </View>
      }
      renderItem={({ item: w }) => {
        const entry = entries.get(w.id);
        return (
          <View style={styles.row}>
            <View style={styles.poster}>
              {w.coverUrl ? <Image source={{ uri: w.coverUrl }} style={StyleSheet.absoluteFill} /> : null}
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.badge}>{MEDIA_LABELS[w.type]}</Text>
              <Text style={styles.title}>{w.title}</Text>
              <Text style={styles.muted}>
                {[w.releaseYear, describeUnits(w.progressUnit, w.totalUnits)].filter(Boolean).join(" · ")}
              </Text>
              <Text style={styles.muted}>Community {formatRating(w.averageRating)}</Text>
              <Text style={styles.bold}>{entry ? statusLabel(entry.status, w.type) : "Not logged"}</Text>
            </View>
          </View>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#ffffff" },
  logo: { fontSize: 24, fontWeight: "800", color: "#c8372d", paddingHorizontal: 16, paddingTop: 12 },
  h1: { fontSize: 28, fontWeight: "700", color: "#222222" },
  title: { fontSize: 16, fontWeight: "700", color: "#222222" },
  muted: { fontSize: 14, color: "#6a6a6a" },
  bold: { fontSize: 14, fontWeight: "700", color: "#222222", marginTop: 4 },
  link: { fontSize: 15, fontWeight: "600", color: "#222222" },
  badge: { fontSize: 12, fontWeight: "700", color: "#6a6a6a", textTransform: "uppercase" },
  card: { borderWidth: 1, borderColor: "#dddddd", borderRadius: 12, padding: 16, gap: 4 },
  row: { flexDirection: "row", gap: 12 },
  poster: { width: 80, aspectRatio: 2 / 3, borderRadius: 8, overflow: "hidden", backgroundColor: "#e5e5e5" },
});
