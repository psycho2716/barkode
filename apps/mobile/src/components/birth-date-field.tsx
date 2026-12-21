import { formatManila, manilaDate } from "@barkode/shared";
import { useState } from "react";
import { FlatList, Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { fonts, useColors } from "@/lib/theme";
import { Button, T } from "./ui";

const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function dateParts(iso: string) {
  const [year = 0, month = 1, day = 1] = iso.split("-").map(Number);
  return { year, month, day };
}

function countTo(length: number) {
  return Array.from({ length }, (_, i) => i + 1);
}

function DateColumn({ label, items, value, show, choose }: {
  label: string;
  items: number[];
  value: number;
  show: (number: number) => string;
  choose: (number: number) => void;
}) {
  const c = useColors();
  const { fontScale } = useWindowDimensions();
  const rowHeight = Math.max(48, Math.ceil(24 * fontScale + 16));
  return (
    <View style={{ flex: 1, gap: 4 }}>
      <T size={13} bold>{label}</T>
      <FlatList
        accessibilityLabel={label}
        data={items}
        extraData={value}
        initialScrollIndex={Math.max(0, items.indexOf(value) - 2)}
        getItemLayout={(_, index) => ({ length: rowHeight, offset: rowHeight * index, index })}
        keyExtractor={String}
        style={{ borderWidth: 1, borderRadius: 8, borderColor: c.border }}
        renderItem={({ item }) => {
          const selected = item === value;
          return (
            <Pressable
              onPress={() => choose(item)}
              accessibilityRole="radio"
              accessibilityLabel={`${label} ${show(item)}`}
              accessibilityState={{ selected }}
              style={{ height: rowHeight, alignItems: "center", justifyContent: "center", backgroundColor: selected ? c.soft : c.card }}
            >
              <T bold={selected} color={selected ? c.link : c.text}>{show(item)}</T>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

export function BirthDateField({ value, onChange, error }: { value: string; onChange: (value: string) => void; error?: string | null }) {
  const c = useColors();
  const today = dateParts(manilaDate(new Date()));
  const [draft, setDraft] = useState<ReturnType<typeof dateParts> | null>(null);
  const display = value ? formatManila(`${value}T04:00:00Z`, "date") : "Choose birth date";
  const year = Math.min(draft?.year || today.year - 30, today.year);
  const lastMonth = year === today.year ? today.month : 12;
  const month = Math.min(draft?.month ?? 1, lastMonth);
  const lastDay = year === today.year && month === today.month ? today.day : new Date(Date.UTC(year, month, 0)).getUTCDate();
  const day = Math.min(draft?.day ?? 1, lastDay);
  const minYear = Math.min(today.year - 130, year);

  const close = () => setDraft(null);
  const confirm = () => {
    onChange(`${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`);
    close();
  };

  return (
    <View style={{ gap: 4 }}>
      <Text style={{ color: c.text, fontFamily: fonts.medium, fontSize: 14 }}>Birth date</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Birth date: ${display}`}
        accessibilityHint={error ?? "Opens the date picker"}
        onPress={() => setDraft(dateParts(value || `${today.year - 30}-01-01`))}
        style={[styles.field, { backgroundColor: c.card, borderColor: error ? c.danger : c.borderStrong }]}
      >
        <T color={value ? c.text : c.muted}>{display}</T>
      </Pressable>
      {error ? <T color={c.danger} size={13}>{error}</T> : null}
      {draft ? (
        <Modal transparent statusBarTranslucent navigationBarTranslucent onRequestClose={close}>
          <SafeAreaView style={styles.overlay}>
            <View accessibilityViewIsModal style={[styles.dialog, { backgroundColor: c.card, borderColor: c.border }]}>
              <Text accessibilityRole="header" style={{ color: c.text, fontFamily: fonts.semibold, fontSize: 20 }}>Choose birth date</Text>
              <View style={styles.columns}>
                <DateColumn label="Year" items={Array.from({ length: today.year - minYear + 1 }, (_, i) => today.year - i)} value={year} show={String} choose={(next) => setDraft({ year: next, month, day })} />
                <DateColumn label="Month" items={countTo(lastMonth)} value={month} show={(value) => months[value - 1]!} choose={(next) => setDraft({ year, month: next, day })} />
                <DateColumn label="Day" items={countTo(lastDay)} value={day} show={String} choose={(next) => setDraft({ year, month, day: next })} />
              </View>
              <View style={styles.actions}>
                <View style={styles.action}><Button title="Cancel" variant="secondary" onPress={close} /></View>
                <View style={styles.action}><Button title="Set date" onPress={confirm} /></View>
              </View>
            </View>
          </SafeAreaView>
        </Modal>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { minHeight: 48, borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, justifyContent: "center" },
  overlay: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "#0008", padding: 16 },
  dialog: { width: "100%", maxWidth: 440, borderWidth: 1, borderRadius: 12, padding: 16, gap: 14 },
  columns: { height: 250, flexDirection: "row", gap: 8 },
  actions: { flexDirection: "row", gap: 8 },
  action: { flex: 1 },
});
