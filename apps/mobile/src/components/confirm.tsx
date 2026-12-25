import { useState } from "react";
import { Modal, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "@/components/ui";
import { fonts, useColors } from "@/lib/theme";

interface Question { title: string; message: string; yes: string; no: string; onYes: () => void }

/** A yes/no sheet in barKode's own style, for the two actions that can't be undone. */
export function useConfirm() {
  const c = useColors();
  const { bottom } = useSafeAreaInsets();
  const [q, setQ] = useState<Question | null>(null);
  const sheet = (
    <Modal visible={!!q} transparent animationType="fade" onRequestClose={() => setQ(null)}>
      <Pressable onPress={() => setQ(null)} accessibilityLabel="Close" style={{ flex: 1, backgroundColor: "rgba(12,58,102,0.45)", justifyContent: "flex-end" }}>
        <Pressable accessible={false} style={{ backgroundColor: c.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 20 + bottom, gap: 12 }}>
          <Text accessibilityRole="header" style={{ fontFamily: fonts.display, fontSize: 24, color: c.text }}>{q?.title}</Text>
          <Text style={{ fontFamily: fonts.regular, fontSize: 16, lineHeight: 23, color: c.text2 }}>{q?.message}</Text>
          <View style={{ gap: 8 }}>
            <Button
              title={q?.yes ?? ""}
              variant="danger"
              onPress={() => {
                const go = q?.onYes;
                setQ(null);
                go?.();
              }}
            />
            <Button title={q?.no ?? ""} variant="secondary" onPress={() => setQ(null)} />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
  return { ask: setQ, sheet };
}
