import { MEDIA_COLORS, MEDIA_LABELS, coverColor, type MediaType } from "@canon/core";
import type { ReactNode } from "react";
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type ViewStyle } from "react-native";
import { font, radius, space, type, useTheme } from "./theme";

/** The placeholder cover colour for a work or franchise. coverColor gives CSS4 "hsl(h s l)"; React Native wants commas. */
export function coverTone(seed: string): string {
  return coverColor(seed).replace(/^hsl\((\S+) (\S+) (\S+)\)$/, "hsl($1, $2, $3)");
}

/** The canon wordmark, in Rausch. */
export function Wordmark() {
  const t = useTheme();
  return (
    <Text accessibilityRole="header" style={{ fontFamily: font.extrabold, fontSize: 26, letterSpacing: -1.1, color: t.accent }}>
      canon
    </Text>
  );
}

/** A magnifying glass drawn with two views, so the app needs no icon font. */
function SearchGlyph({ color }: { color: string }) {
  return (
    <View style={{ width: 16, height: 16 }}>
      <View style={{ width: 11, height: 11, borderRadius: 6, borderWidth: 2, borderColor: color }} />
      <View style={{ position: "absolute", right: 1, bottom: 0, width: 2.5, height: 6.5, borderRadius: 1, backgroundColor: color, transform: [{ rotate: "-45deg" }] }} />
    </View>
  );
}

/** A chevron drawn with two borders. `dir` is the way it points. */
export function Chevron({ color, dir = "right", size = 9 }: { color: string; dir?: "left" | "right"; size?: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderTopWidth: 2,
        borderRightWidth: 2,
        borderColor: color,
        transform: [{ rotate: dir === "right" ? "45deg" : "-135deg" }],
        marginHorizontal: size / 3,
      }}
    />
  );
}

/** The search pill: white, fully rounded, the one shadow, ending in the round Rausch search orb. */
export function SearchPill({ value, onChangeText, placeholder }: { value: string; onChangeText: (text: string) => void; placeholder: string }) {
  const t = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        height: 56,
        paddingLeft: space.lg,
        paddingRight: space.sm,
        borderRadius: radius.full,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: t.lineStrong,
        backgroundColor: t.surface,
        boxShadow: t.shadow,
      }}
    >
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={t.muted}
        accessibilityLabel={placeholder}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        clearButtonMode="while-editing"
        style={[type.caption, { flex: 1, color: t.ink, paddingVertical: 0 }]}
      />
      <View aria-hidden style={{ width: 40, height: 40, borderRadius: radius.full, backgroundColor: t.accent, alignItems: "center", justifyContent: "center" }}>
        <SearchGlyph color={t.onAccent} />
      </View>
    </View>
  );
}

/** A round icon button (back, close): soft grey fill, 40px, darker while pressed. */
export function IconButton({ label, onPress, children }: { label: string; onPress: () => void; children: ReactNode }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      style={({ pressed }) => ({
        width: 40,
        height: 40,
        borderRadius: radius.full,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: pressed ? t.lineStrong : t.strong,
      })}
    >
      {children}
    </Pressable>
  );
}

/** A 48px button with 8px corners: Rausch for the main action, white outlined in ink for the rest. */
export function Button({ label, onPress, variant = "primary", style }: { label: string; onPress: () => void; variant?: "primary" | "secondary"; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const primary = variant === "primary";
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        {
          height: 48,
          paddingHorizontal: space.lg,
          borderRadius: radius.sm,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: primary ? (pressed ? t.accentPressed : t.accent) : pressed ? t.soft : t.surface,
          borderWidth: primary ? 0 : 1,
          borderColor: t.ink,
        },
        style,
      ]}
    >
      <Text style={[type.button, { color: primary ? t.onAccent : t.ink }]}>{label}</Text>
    </Pressable>
  );
}

/** Pill with a medium dot: "● Games". */
export function MediumChip({ medium }: { medium: MediaType }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.full, borderWidth: 1, borderColor: t.lineStrong }}>
      <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: MEDIA_COLORS[medium] }} />
      <Text style={[type.badge, { color: t.ink }]}>{MEDIA_LABELS[medium]}</Text>
    </View>
  );
}

/** Where you are with a work: solid ink once logged, outlined while not. */
export function StatusPill({ label, logged }: { label: string; logged: boolean }) {
  const t = useTheme();
  return (
    <View
      style={{
        alignSelf: "flex-start",
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: radius.full,
        backgroundColor: logged ? t.ink : "transparent",
        borderWidth: logged ? 0 : 1,
        borderColor: t.lineStrong,
      }}
    >
      <Text style={[type.badge, { fontSize: 12, color: logged ? t.paper : t.muted }]}>{label}</Text>
    </View>
  );
}

/** A 2:3 cover with 8px corners: the artwork when there is some, else the work's placeholder colour. */
export function Poster({ seed, uri, width }: { seed: string; uri: string | null; width: number }) {
  return (
    <View style={{ width, aspectRatio: 2 / 3, borderRadius: radius.sm, overflow: "hidden", backgroundColor: coverTone(seed) }}>
      {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors /> : null}
    </View>
  );
}

/** The soft box for empty, loading and error states, with an optional action. */
export function Notice({ title, body, action, busy = false }: { title: string; body?: string; action?: ReactNode; busy?: boolean }) {
  const t = useTheme();
  return (
    <View style={{ alignItems: "center", gap: space.sm, padding: space.xl, borderRadius: radius.md, backgroundColor: t.soft }}>
      {busy ? <ActivityIndicator color={t.ink} /> : null}
      <Text style={[type.titleMd, { color: t.ink, textAlign: "center" }]}>{title}</Text>
      {body ? <Text style={[type.bodySm, { color: t.muted, textAlign: "center" }]}>{body}</Text> : null}
      {action ? <View style={{ marginTop: space.sm }}>{action}</View> : null}
    </View>
  );
}
