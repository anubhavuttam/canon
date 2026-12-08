import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, BackHandler, FlatList, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { useFonts } from "expo-font";
import { Inter_400Regular } from "@expo-google-fonts/inter/400Regular";
import { Inter_500Medium } from "@expo-google-fonts/inter/500Medium";
import { Inter_600SemiBold } from "@expo-google-fonts/inter/600SemiBold";
import { Inter_700Bold } from "@expo-google-fonts/inter/700Bold";
import { Inter_800ExtraBold } from "@expo-google-fonts/inter/800ExtraBold";
import {
  createApiClient,
  describeUnits,
  formatRating,
  statusLabel,
  type FranchiseDetail,
  type FranchiseSummary,
} from "@canon/core";
import { font, radius, space, type, useTheme } from "./theme";
import { Button, Chevron, IconButton, MediumChip, Notice, Poster, SearchPill, StatusPill, Wordmark, coverTone } from "./ui";

// Same typed client and helpers as the web app, imported from shared/core.
const api = createApiClient(process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:4000");

export default function App() {
  // Inter ships inside the app bundle, so this is a local load (no network). Each weight is imported on its
  // own so only these five files are bundled. If loading fails, the app still opens rather than staying blank.
  const [fontsLoaded, fontError] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold });
  if (!fontsLoaded && !fontError) return null;
  return (
    <SafeAreaProvider>
      <Root />
    </SafeAreaProvider>
  );
}

function Root() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [list, setList] = useState<FranchiseSummary[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [selected, setSelected] = useState<FranchiseDetail | null>(null);
  // The franchise being opened, so its card shows a spinner and a second tap is ignored.
  const [opening, setOpening] = useState<string | null>(null);
  const [openError, setOpenError] = useState<string | null>(null);

  const loadList = useCallback(() => {
    setListError(null);
    setList(null);
    api.listFranchises().then(setList).catch((e: unknown) => setListError(String(e)));
  }, []);

  useEffect(loadList, [loadList]);

  const open = (slug: string) => {
    if (opening) return;
    setOpening(slug);
    setOpenError(null);
    api
      .getFranchise(slug)
      .then(setSelected)
      .catch((e: unknown) => setOpenError(String(e)))
      .finally(() => setOpening(null));
  };

  // Android's back button and gesture leave the franchise screen before they leave the app. Only Android
  // has one; elsewhere BackHandler is a stub.
  useEffect(() => {
    if (!selected || Platform.OS !== "android") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      setSelected(null);
      return true;
    });
    return () => sub.remove();
  }, [selected]);

  return (
    <View style={{ flex: 1, backgroundColor: t.paper, paddingTop: insets.top }}>
      <StatusBar style="auto" />
      <View style={[styles.topBar, { borderBottomColor: t.line }]}>
        <Wordmark />
      </View>
      {selected ? (
        <FranchiseScreen franchise={selected} onBack={() => setSelected(null)} bottomInset={insets.bottom} />
      ) : (
        <FranchiseList
          list={list}
          error={listError}
          onRetry={loadList}
          onOpen={open}
          opening={opening}
          openError={openError}
          bottomInset={insets.bottom}
        />
      )}
    </View>
  );
}

function FranchiseList({
  list,
  error,
  onRetry,
  onOpen,
  opening,
  openError,
  bottomInset,
}: {
  list: FranchiseSummary[] | null;
  error: string | null;
  onRetry: () => void;
  onOpen: (slug: string) => void;
  opening: string | null;
  openError: string | null;
  bottomInset: number;
}) {
  const t = useTheme();
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = (list ?? []).filter((f) => !q || f.name.toLowerCase().includes(q));

  const empty = error ? (
    <Notice title="Can't reach canon" body={`Check EXPO_PUBLIC_API_URL. (${error})`} action={<Button label="Try again" onPress={onRetry} />} />
  ) : !list ? (
    <Notice title="Loading franchises" busy />
  ) : q ? (
    <Notice title="No franchise matches" body={`Nothing called "${query.trim()}" yet.`} />
  ) : (
    <Notice title="No franchises yet" body="Import the catalogue, then reload." action={<Button label="Reload" onPress={onRetry} variant="secondary" />} />
  );

  return (
    <FlatList
      data={shown}
      keyExtractor={(f) => f.id}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={{ gap: space.md, paddingHorizontal: space.lg, paddingTop: space.lg, paddingBottom: space.xxl + bottomInset }}
      ListHeaderComponent={
        <View style={{ gap: space.lg, marginBottom: space.xs }}>
          <SearchPill value={query} onChangeText={setQuery} placeholder="Search franchises" />
          <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" }}>
            <Text accessibilityRole="header" style={[type.displayMd, { color: t.ink }]}>
              Browse franchises
            </Text>
            {list && list.length > 0 ? <Text style={[type.bodySm, { color: t.muted }]}>{shown.length}</Text> : null}
          </View>
          {openError ? (
            <Text accessibilityRole="alert" style={[type.bodySm, { color: t.accentText }]}>
              Couldn't open that franchise. Try again. ({openError})
            </Text>
          ) : null}
        </View>
      }
      ListEmptyComponent={empty}
      renderItem={({ item }) => (
        <Pressable
          onPress={() => onOpen(item.slug)}
          accessibilityRole="button"
          accessibilityLabel={`${item.name}, ${item.workCount} works`}
          accessibilityState={{ busy: opening === item.slug, disabled: opening !== null }}
          android_ripple={{ color: t.line }}
          style={({ pressed }) => [
            styles.card,
            { borderColor: t.line, backgroundColor: pressed && Platform.OS === "ios" ? t.soft : t.surface },
          ]}
        >
          <View style={[styles.tile, { backgroundColor: coverTone(item.slug) }]}>
            <Text style={styles.tileInitial}>{item.name.charAt(0)}</Text>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[type.titleMd, { color: t.ink }]} numberOfLines={2}>
              {item.name}
            </Text>
            <Text style={[type.bodySm, { color: t.muted }]}>{item.workCount} works</Text>
          </View>
          {opening === item.slug ? <ActivityIndicator color={t.ink} /> : <Chevron color={t.muted} />}
        </Pressable>
      )}
    />
  );
}

function FranchiseScreen({ franchise, onBack, bottomInset }: { franchise: FranchiseDetail; onBack: () => void; bottomInset: number }) {
  const t = useTheme();
  const entries = new Map(franchise.myEntries.map((e) => [e.workId, e]));
  const years = franchise.works.map((w) => w.releaseYear).filter((y): y is number => y != null);
  const span = years.length ? (Math.min(...years) === Math.max(...years) ? `${years[0]}` : `${Math.min(...years)}–${Math.max(...years)}`) : null;

  return (
    <FlatList
      data={franchise.works}
      keyExtractor={(w) => w.id}
      contentContainerStyle={{ paddingHorizontal: space.lg, paddingTop: space.base, paddingBottom: space.xxl + bottomInset }}
      ItemSeparatorComponent={() => <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: t.lineStrong }} />}
      ListHeaderComponent={
        <View style={{ gap: space.md, marginBottom: space.base }}>
          <View style={{ alignSelf: "flex-start" }}>
            <IconButton label="All franchises" onPress={onBack}>
              <Chevron color={t.ink} dir="left" size={10} />
            </IconButton>
          </View>
          <Text accessibilityRole="header" style={[type.displayXl, { color: t.ink, marginTop: space.xs }]}>
            {franchise.name}
          </Text>
          <Text style={[type.bodySm, { color: t.muted }]}>{[`${franchise.works.length} works`, span].filter(Boolean).join(" · ")}</Text>
          {franchise.description ? <Text style={[type.bodyMd, { color: t.ink }]}>{franchise.description}</Text> : null}
          <Text accessibilityRole="header" style={[type.displaySm, { color: t.ink, marginTop: space.lg }]}>
            Every version, in release order
          </Text>
        </View>
      }
      ListEmptyComponent={<Notice title="No works yet" body="This franchise has nothing in the catalogue so far." />}
      renderItem={({ item: w }) => {
        const entry = entries.get(w.id);
        const rating = formatRating(w.averageRating);
        return (
          <View style={styles.row}>
            <Poster seed={w.slug} uri={w.coverUrl} width={76} />
            <View style={{ flex: 1, gap: space.xs }}>
              <MediumChip medium={w.type} />
              <Text style={[type.titleMd, { color: t.ink, marginTop: space.xxs }]}>{w.title}</Text>
              <Text style={[type.bodySm, { color: t.muted }]}>
                {[w.releaseYear, describeUnits(w.progressUnit, w.totalUnits)].filter(Boolean).join(" · ")}
              </Text>
              <Text style={[type.caption, { color: t.ink }]}>
                {w.averageRating == null ? "No ratings yet" : `${rating} · ${w.ratingCount} ${w.ratingCount === 1 ? "rating" : "ratings"}`}
              </Text>
              <View style={{ marginTop: space.xs }}>
                <StatusPill label={entry ? statusLabel(entry.status, w.type) : "Not logged"} logged={Boolean(entry)} />
              </View>
            </View>
          </View>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  topBar: {
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.base,
    padding: space.base,
    borderWidth: 1,
    borderRadius: radius.md,
    overflow: "hidden",
  },
  tile: {
    width: 56,
    height: 56,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  tileInitial: { color: "#ffffff", fontFamily: font.bold, fontSize: 22 },
  row: { flexDirection: "row", gap: space.base, paddingVertical: space.base },
});
