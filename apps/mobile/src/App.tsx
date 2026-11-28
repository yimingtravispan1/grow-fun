import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";

/**
 * Placeholder while the mobile client is redesigned for IELTS/TOEFL practice.
 * The previous parent/child flow was removed; the web client is the reference
 * implementation of the exam practice flow. This screen only confirms that the
 * device can reach the API and lists the available task types.
 */
const API_URL = process.env.EXPO_PUBLIC_API_URL ?? "http://127.0.0.1:3000";

type Catalog = { tasks: Record<string, { exam: string; nameZh: string; skill: string }> };

export default function App() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`${API_URL}/v1/catalog`)
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
      .then(setCatalog)
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "network error"));
  }, []);

  const tasks = catalog ? Object.entries(catalog.tasks) : [];

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>GrowFun 雅思 / 托福备考</Text>
        <Text style={styles.body}>移动端正在按考试备考流程重新设计。请先使用 Web 端完成练习。</Text>
        {error && <Text style={styles.error}>无法连接 API（{API_URL}）：{error}</Text>}
        {tasks.map(([id, task]) => (
          <View key={id} style={styles.row}>
            <Text style={styles.exam}>{task.exam.toUpperCase()}</Text>
            <Text style={styles.body}>{task.nameZh}</Text>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#f7f7f4" },
  container: { padding: 20, gap: 12 },
  title: { fontSize: 24, fontWeight: "700", color: "#1d2b2a" },
  body: { fontSize: 16, color: "#33413f" },
  error: { fontSize: 14, color: "#a23b2a" },
  row: { flexDirection: "row", gap: 12, alignItems: "center" },
  exam: { width: 56, fontSize: 12, fontWeight: "700", color: "#2f6f62" },
});
