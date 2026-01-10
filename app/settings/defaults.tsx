import { Card } from '@/components/ui/GlassCard';
import { Categories, CategoryKey, Colors, Spacing, Typography } from '@/constants/theme';
import { useAccountStore } from '@/store/account-store';
import { useSettingsStore } from '@/store/settings-store';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React from 'react';
import {
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function ManageDefaultsScreen() {
    const insets = useSafeAreaInsets();
    const { accounts } = useAccountStore();
    const { defaultAccountId, setDefaultAccountId, defaultCategoryId, setDefaultCategoryId } = useSettingsStore();

    return (
        <View style={[styles.container, { paddingTop: insets.top }]}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
                    <Ionicons name="arrow-back" size={24} color={Colors.text.primary} />
                </TouchableOpacity>
                <Text style={styles.title}>Manage Defaults</Text>
                <View style={styles.backBtn} />
            </View>

            <ScrollView contentContainerStyle={styles.content}>
                
                {/* Default Account */}
                <Animated.View entering={FadeInDown.delay(100)}>
                    <Text style={styles.sectionTitle}>Default Payment Account</Text>
                    <Card variant="filled" style={styles.card}>
                        {accounts.map((account) => {
                            const isSelected = defaultAccountId === account.id;
                            return (
                                <TouchableOpacity
                                    key={account.id}
                                    style={[styles.item, isSelected && styles.itemSelected]}
                                    onPress={() => setDefaultAccountId(account.id)}
                                >
                                    <View style={styles.itemInfo}>
                                        <View style={[styles.iconBox, { backgroundColor: account.color + '20' }]}>
                                             <Text style={{ fontSize: 20 }}>{account.icon}</Text>
                                        </View>
                                        <Text style={[styles.itemText, isSelected && styles.itemTextSelected]}>
                                            {account.name}
                                        </Text>
                                    </View>
                                    {isSelected && (
                                        <Ionicons name="checkmark-circle" size={24} color={Colors.primary.main} />
                                    )}
                                </TouchableOpacity>
                            );
                        })}
                    </Card>
                </Animated.View>

                {/* Default Category */}
                <Animated.View entering={FadeInDown.delay(200)}>
                     <Text style={styles.sectionTitle}>Default Category</Text>
                     <Card variant="filled" style={styles.card}>
                        {(Object.keys(Categories) as CategoryKey[]).map((key) => {
                            const category = Categories[key];
                            const isSelected = defaultCategoryId === key;
                            
                            // Don't show 'Other' as default if not needed, but user might want it.
                            // The user restricted categories to: Food, Transport, Shopping, Education.
                            // My theme.ts has these 4 + Other.
                            
                            return (
                                <TouchableOpacity
                                    key={key}
                                    style={[styles.item, isSelected && styles.itemSelected]}
                                    onPress={() => setDefaultCategoryId(key)}
                                >
                                    <View style={styles.itemInfo}>
                                        <View style={[styles.iconBox, { backgroundColor: category.color + '20' }]}>
                                             <Text style={{ fontSize: 20 }}>{category.icon}</Text>
                                        </View>
                                        <Text style={[styles.itemText, isSelected && styles.itemTextSelected]}>
                                            {category.label}
                                        </Text>
                                    </View>
                                     {isSelected && (
                                        <Ionicons name="checkmark-circle" size={24} color={Colors.primary.main} />
                                    )}
                                </TouchableOpacity>
                            );
                        })}
                     </Card>
                </Animated.View>

            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: Colors.surface.background,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: Spacing.lg,
        paddingVertical: Spacing.md,
    },
    backBtn: {
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
    },
    title: {
        ...Typography.headlineMedium,
        color: Colors.text.primary,
    },
    content: {
        padding: Spacing.lg,
        paddingBottom: 40,
    },
    sectionTitle: {
        ...Typography.labelLarge,
        color: Colors.text.secondary,
        marginTop: Spacing.lg,
        marginBottom: Spacing.sm,
    },
    card: {
        padding: 0,
        overflow: 'hidden',
    },
    item: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: Spacing.md,
        borderBottomWidth: 1,
        borderBottomColor: Colors.outline,
    },
    itemSelected: {
        backgroundColor: Colors.primary.container + '20', // subtle tint
    },
    itemInfo: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.md,
    },
    iconBox: {
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
    },
    itemText: {
        ...Typography.bodyMedium,
        color: Colors.text.primary,
    },
    itemTextSelected: {
        color: Colors.primary.main,
        fontWeight: '600',
    },
});
