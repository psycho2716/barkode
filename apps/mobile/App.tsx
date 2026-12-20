import { StatusBar } from "expo-status-bar";
import { StyleSheet, Text, View } from "react-native";
import { MAX_PASSENGERS_PER_RESERVATION } from "@barkode/shared";

export default function App() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>barKode</Text>
      <Text style={styles.body}>Reserve ferry tickets and board with a QR code.</Text>
      <Text style={styles.note}>Up to {MAX_PASSENGERS_PER_RESERVATION} passengers per reservation.</Text>
      <StatusBar style="auto" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", padding: 24, gap: 8 },
  title: { fontSize: 32, fontWeight: "700" },
  body: { fontSize: 16, textAlign: "center" },
  note: { fontSize: 13, color: "#64748b" },
});
