import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { C, MONO, RADIUS } from "../theme/obsidian";

interface State {
  hasError: boolean;
  message: string;
}

/**
 * Production crash shield for TripInside Android.
 * Prevents unexpected runtime errors from closing the app abruptly.
 */
export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: "" };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || "Unexpected rendering error." };
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <View style={styles.root}>
        <View style={styles.card}>
          <View style={styles.iconBox}>
            <Ionicons name="warning-outline" size={26} color={C.amber} />
          </View>
          <Text style={styles.kicker}>SAFE RECOVERY</Text>
          <Text style={styles.title}>Something slipped</Text>
          <Text style={styles.sub} numberOfLines={3}>
            {this.state.message}
          </Text>
          <Pressable
            onPress={() => this.setState({ hasError: false, message: "" })}
            accessibilityRole="button"
            accessibilityLabel="Reload TripInside"
            style={styles.btn}
          >
            <Ionicons name="refresh" size={16} color="#061829" />
            <Text style={styles.btnTxt}>Reload TripInside</Text>
          </Pressable>
        </View>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg, alignItems: "center", justifyContent: "center", padding: 24 },
  card: {
    width: "100%", maxWidth: 360, backgroundColor: C.surface, borderRadius: RADIUS.xl,
    padding: 26, borderWidth: 1, borderColor: C.border, alignItems: "center", gap: 10,
  },
  iconBox: {
    width: 56, height: 56, borderRadius: 28, backgroundColor: C.amberSoft,
    alignItems: "center", justifyContent: "center", marginBottom: 4,
  },
  kicker: { ...MONO, fontSize: 10, color: C.amber, fontWeight: "700", letterSpacing: 1.5 },
  title: { fontSize: 24, fontWeight: "700", color: C.text },
  sub: { fontSize: 13, color: C.textSub, textAlign: "center", lineHeight: 19 },
  btn: {
    marginTop: 8, flexDirection: "row", alignItems: "center", gap: 6,
    paddingHorizontal: 22, paddingVertical: 13, borderRadius: RADIUS.pill, backgroundColor: C.cyan,
  },
  btnTxt: { fontSize: 14, fontWeight: "700", color: "#061829" },
});
