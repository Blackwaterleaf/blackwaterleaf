import { StatusBar } from "expo-status-bar";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useState } from "react";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

const WEB_APP_URL = "https://blackwaterleaf.com/";

export default function App() {
  const [opening, setOpening] = useState(true);

  const openWebApp = useCallback(async () => {
    setOpening(true);
    try {
      await WebBrowser.openBrowserAsync(WEB_APP_URL, {
        enableBarCollapsing: true,
        showTitle: false,
      });
    } finally {
      setOpening(false);
    }
  }, []);

  useEffect(() => {
    void openWebApp();
  }, [openWebApp]);

  return (
    <SafeAreaProvider>
      <StatusBar style="light" backgroundColor="#030806" />
      <SafeAreaView style={styles.safe}>
        <View style={styles.container}>
          <View style={styles.mark}><Text style={styles.markText}>B</Text></View>
          <Text style={styles.title}>BlackWaterLeaf</Text>
          <Text style={styles.copy}>
            Die vollständige BlackWaterLeaf-Web-App wird sicher geöffnet.
          </Text>
          <Text style={styles.detail}>
            Alle Web-Funktionen bleiben erhalten: Google-Login, Profil, KI,
            Uploads, Feed, Karte, Datenbank, Marktplatz und Admin-Bereich.
          </Text>
          <Pressable style={styles.primary} onPress={openWebApp}>
            <Text style={styles.primaryText}>{opening ? "Web-App öffnen …" : "Web-App öffnen"}</Text>
          </Pressable>
          <Pressable style={styles.secondary} onPress={() => Linking.openURL(WEB_APP_URL)}>
            <Text style={styles.secondaryText}>Im Browser öffnen</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#030806" },
  container: { flex: 1, alignItems: "center", justifyContent: "center", padding: 28 },
  mark: { width: 72, height: 72, borderRadius: 36, borderWidth: 1, borderColor: "#c7f35b99", backgroundColor: "#0d4e27", alignItems: "center", justifyContent: "center", marginBottom: 20 },
  markText: { color: "#c7f35b", fontSize: 36, fontWeight: "700" },
  title: { color: "#f3f8ef", fontSize: 28, fontWeight: "700", letterSpacing: 1.2 },
  copy: { color: "#f3f8ef", fontSize: 16, textAlign: "center", marginTop: 18, lineHeight: 23 },
  detail: { color: "#a6b8a2", fontSize: 13, textAlign: "center", lineHeight: 19, marginTop: 12, maxWidth: 350 },
  primary: { minWidth: 230, borderRadius: 14, borderWidth: 1, borderColor: "#c7f35b", backgroundColor: "#c7f35b", paddingVertical: 14, paddingHorizontal: 20, alignItems: "center", marginTop: 28 },
  primaryText: { color: "#030806", fontSize: 15, fontWeight: "700" },
  secondary: { paddingVertical: 14, paddingHorizontal: 20, marginTop: 6 },
  secondaryText: { color: "#c7f35b", fontSize: 14, fontWeight: "600" },
});
