import { Platform } from "react-native";

const maxFileBytes = 20 * 1024 * 1024;

export async function pickFinanceFile() {
    const { getDocumentAsync } = await import("expo-document-picker");
    const result = await getDocumentAsync({ copyToCacheDirectory: true, multiple: false });
    if (result.canceled) return null;
    const selected = result.assets[0];
    if ((selected.size ?? 0) > maxFileBytes) throw new Error("Choose a file smaller than 20 MB.");
    if (Platform.OS === "web") {
        if (!selected.file) throw new Error("Could not open the selected file.");
        return selected.file.text();
    }
    const { File, Paths } = await import("expo-file-system");
    const file = new File(selected.uri);
    try {
        if (file.size > maxFileBytes) throw new Error("Choose a file smaller than 20 MB.");
        return await file.text();
    } finally {
        if (file.uri.startsWith(Paths.cache.uri) && file.exists) file.delete();
    }
}

