import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { DOCK_TAB_COUNT, dockSlotGeometry, shouldStackDock, TRACK_PADDING } from "../components/navigation/dock-layout.ts";
import { applyThemeColor, BudgettPalettes, Categories, chartCategoryColor, expressiveColor, foregroundOnTint, mixColors, Spacing, themeColors } from "../constants/theme.ts";
import { clearReportHistory, readReportHistory } from "../store/report-history-cache.ts";

test("report drill-downs share requests and only reuse fresh results for the same user and range", async ({ mock }) => {
    let now = 0;
    mock.method(Date, "now", () => now);
    clearReportHistory();
    let reads = 0;
    const load = async () => { reads++; return []; };

    const stats = readReportHistory("owner", "month", load);
    stats.release();
    const category = readReportHistory("owner", "month", load);
    assert.equal(category.result, stats.result);
    await category.result;
    category.release();

    const back = readReportHistory("owner", "month", load);
    const otherUser = readReportHistory("other", "month", load);
    const otherPeriod = readReportHistory("owner", "year", load);
    assert.equal(back.result, stats.result);
    assert.notEqual(otherUser.result, stats.result);
    assert.notEqual(otherPeriod.result, stats.result);
    await Promise.all([back.result, otherUser.result, otherPeriod.result]);
    for (const read of [back, otherUser, otherPeriod]) read.release();
    assert.equal(reads, 3);

    now += 10_001;
    const refreshed = readReportHistory("owner", "month", load);
    assert.notEqual(refreshed.result, stats.result);
    await refreshed.result;
    refreshed.release();
    clearReportHistory();
});

test("abandoned or failed report loads are not cached as complete history", async ({ mock }) => {
    let now = 0;
    mock.method(Date, "now", () => now);
    clearReportHistory();
    const canceled = readReportHistory("owner", "month", async isActive => {
        assert.equal(isActive(), false);
        return [];
    });
    canceled.release();
    now = 251;
    assert.equal(await canceled.result, undefined);

    const failed = readReportHistory("owner", "month", async () => { throw new Error("offline"); });
    assert.notEqual(failed.result, canceled.result);
    await assert.rejects(failed.result, /offline/);
    failed.release();

    const retry = readReportHistory("owner", "month", async () => []);
    assert.notEqual(retry.result, failed.result);
    await retry.result;
    retry.release();
    clearReportHistory();
});

test("application screens and providers share Expo Router's navigation context", () => {
    for (const folder of ["app", "components", "config", "store"]) {
        const directory = fileURLToPath(new URL(`../${folder}/`, import.meta.url));
        for (const file of readdirSync(directory, { recursive: true, withFileTypes: true })) {
            if (!file.isFile() || !/\.[jt]sx?$/.test(file.name)) continue;
            assert.doesNotMatch(readFileSync(join(file.parentPath, file.name), "utf8"), /['"]@react-navigation\//, file.name);
        }
    }
});

test("the dock reserves enough space for five tabs, an expanded label, and the separate add button", () => {
    const stacks = (width, fontScale, horizontalInsets = 0) =>
        shouldStackDock(width - 2 * Spacing.sm - horizontalInsets, fontScale, DOCK_TAB_COUNT);

    assert.equal(stacks(320, 1), true);
    assert.equal(stacks(360, 1), true);
    assert.equal(stacks(390, 1), false);
    assert.equal(stacks(390, 1, 16), true);
    assert.equal(stacks(411, 1.3), false);
    assert.equal(stacks(411, 1.5), true);
});

test("animated dock slots keep adjacent hit areas throughout a retarget", () => {
    for (const allocation of [[1, 0, 0, 0, 0], [0.3, 0, 0, 0.7, 0], [0.18, 0, 0.4, 0.42, 0], [0, 0, 1, 0, 0],
        [0.2, 0, 0.3, 0, 0], [0, 0, 0, 0, 0]]) {
        let edge = TRACK_PADDING;
        for (let index = 0; index < DOCK_TAB_COUNT; index++) {
            const slot = dockSlotGeometry(index, 44, 80, allocation);
            assert.ok(Math.abs(slot.left - edge) < 1e-8);
            assert.ok(slot.width >= 44);
            edge += slot.width;
        }
        assert.ok(Math.abs(edge - (TRACK_PADDING + DOCK_TAB_COUNT * 44 + 80)) < 1e-8);
    }
});

function luminance(color) {
    const [red, green, blue] = color.slice(1).match(/../g).map(hex => {
        const channel = parseInt(hex, 16) / 255;
        return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(foreground, background) {
    const [light, dark] = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
    return (light + 0.05) / (dark + 0.05);
}

test("every theme pair keeps text legible on both accents and Home gradients", () => {
    for (const [scheme, base] of Object.entries(BudgettPalettes)) {
        for (const key of Object.keys(themeColors)) {
            const colors = applyThemeColor(base, key, scheme === "light");
            const { primary, secondary, surface } = colors;
            assert.notEqual(primary.main, secondary.main);
            for (const role of [primary, secondary]) {
                assert.ok(contrast(role.main, role.onMain) >= 4.5);
                assert.ok(contrast(role.container, role.onContainer) >= 4.5);
            }
            for (const background of [
                mixColors(primary.container, secondary.container, 0.36),
                mixColors(primary.container, surface.background, 0.48),
                mixColors(secondary.container, colors.errorContainer, 0.62),
                mixColors(secondary.container, colors.successContainer, 0.62),
            ]) {
                assert.ok(contrast(primary.onContainer, background) >= 4.5, `${scheme} ${key} on ${background}`);
            }
        }
    }
});

test("core labels and buttons meet AA contrast in all palettes", () => {
    for (const [scheme, colors] of Object.entries(BudgettPalettes)) {
        const textPairs = [
            [colors.text.primary, colors.surface.background],
            [colors.text.primary, colors.surface.containerHighest],
            [colors.text.secondary, colors.surface.container],
            [colors.text.muted, colors.surface.containerHigh],
            [colors.primary.onMain, colors.primary.main],
            [colors.primary.onContainer, colors.primary.container],
            [colors.add.text, colors.add.background],
            [colors.hero.text, colors.hero.background],
            [colors.income, colors.successContainer],
            [colors.expense, colors.errorContainer],
            [colors.warning, colors.warningContainer],
            ...Object.values(colors.accountTints).map(tint => [colors.text.secondary, tint]),
        ];

        for (const [foreground, background] of textPairs) {
            assert.ok(contrast(foreground, background) >= 4.5, `${scheme} ${foreground} on ${background}`);
        }
        for (const tone of ["blue", "green", "red", "yellow", "violet"]) {
            const { ink, background } = expressiveColor(colors, tone);
            assert.ok(contrast(ink, background) >= 4.5, `${scheme} ${tone}`);
        }
        for (const category of Object.keys(Categories)) {
            const tint = colors.categoryColors[category];
            assert.ok(tint, `${scheme} ${category}`);
            assert.ok(contrast(foregroundOnTint(tint, colors.text.primary), tint) >= 4.5);
            assert.ok(contrast(chartCategoryColor(colors, category), colors.surface.container) >= 3);
        }
        const custom = chartCategoryColor(colors, "custom_example", colors.surface.container);
        assert.ok(contrast(custom, colors.surface.container) >= 3);
    }
});
