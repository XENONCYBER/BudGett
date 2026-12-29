import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { DOCK_TAB_COUNT, dockSlotGeometry, shouldStackDock, TRACK_PADDING } from "../components/navigation/dock-layout.ts";
import { BudgettPalettes, Categories, chartCategoryColor, expressiveColor, foregroundOnTint, Spacing } from "../constants/theme.ts";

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
    for (const allocation of [[1, 0, 0, 0, 0], [0.3, 0, 0, 0.7, 0], [0.18, 0, 0.4, 0.42, 0], [0, 0, 1, 0, 0]]) {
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
