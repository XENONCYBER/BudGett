# Budgett — Context & Design Guidelines

## Material 3 Expressive (M3E) Design System

Budgett follows **Material 3 Expressive** — Google's latest design language that builds on Material 3 with bigger, bolder, more characterful expression. This document serves as the reference for all UI decisions.

---

### Color System

**Seed color:** Violet `#6750A4` — generates a full tonal palette for dark mode.

#### Tonal Surface Roles (Dark Mode)
| Role | Hex | Usage |
|------|-----|-------|
| `surface.background` | `#141218` | App background |
| `surface.container` | `#1D1B22` | Card/group surfaces |
| `surface.containerHigh` | `#282530` | Elevated surfaces, inputs |
| `surface.containerHighest` | `#332F3C` | Icon backgrounds, badges |

#### Primary Accents (Tone 80 — soft lavender)
| Role | Hex | Usage |
|------|-----|-------|
| `primary.main` | `#D0BCFF` | Interactive elements, focus rings |
| `primary.container` | `#4F378B` | Tonal backgrounds for primary actions |
| `primary.onContainer` | `#EADDFF` | Text/icons on primary containers |

#### Status Colors
- **Income/Success:** `#A6D48E` on `#2E4B22` container
- **Expense/Error:** `#FFB4AB` on `#8C1D18` container
- **Warning:** `#E7C449` on `#574400` container

#### Key Principle
> **Constant surfaces, colored text.** Never change a card's background color based on state (green for positive, red for negative). Instead, keep surfaces neutral (`surface.container`) and let only the **text** or **icon** carry the state color. This maintains visual consistency and reduces cognitive load.

---

### Shape System

M3E uses **big, friendly corners** that feel approachable and modern.

| Token | Value | Usage |
|-------|-------|-------|
| `Shape.xs` | 8px | Inner seams of connected groups |
| `Shape.sm` | 12px | Filter chips, small elements |
| `Shape.md` | 16px | Icon containers, small cards |
| `Shape.lg` | 24px | Cards, entry rows, connected group outer edges |
| `Shape.xl` | 28px | Large cards, bottom sheets |
| `Shape.xxl` | 32px | Hero blocks, modal tops |
| `Shape.full` | 9999px | Pills, FABs, fully rounded buttons |

#### Connected Groups
Connected groups are a signature M3E pattern. Multiple related surfaces sit close together (3px gap) with:
- **Outer edges:** Big, friendly corners (`Shape.lg` or `Shape.xxl`)
- **Inner seams:** Tight corners (`Shape.xs`)

```
┌──────────────────────────┐  ← borderTopLeftRadius: Shape.xxl
│     Identity Block       │
│                          │
└──────────────────────────┘  ← borderBottomLeftRadius: Shape.xs
          3px gap
┌──────────────────────────┐  ← borderTopLeftRadius: Shape.xs  
│     Balance Block        │
│                          │
└──────────────────────────┘  ← borderBottomLeftRadius: Shape.xxl
```

Use `groupedCorners()` and `groupedCornersH()` helpers from theme.ts:
```ts
import { groupedCorners, groupPositionFor } from '@/constants/theme';

// In a vertical list:
items.map((item, i) => (
  <View style={[styles.card, groupedCorners(groupPositionFor(i, items.length))]}>
    ...
  </View>
));
```

---

### Typography Scale

M3E uses **emphasized type** — bigger, bolder display fonts with negative letter-spacing for impact.

| Token | Size | Weight | Usage |
|-------|------|--------|-------|
| `displayLarge` | 52px | 800 | App title hero moments |
| `displayMedium` | 40px | 700 | Section heroes |
| `headlineLarge` | 28px | 700 | Page titles |
| `headlineMedium` | 22px | 700 | Card titles |
| `headlineSmall` | 18px | 600 | Section headings |
| `titleLarge` | 18px | 600 | Section titles |
| `titleMedium` | 16px | 600 | List item titles |
| `titleSmall` | 14px | 500 | Field labels (use with fontWeight 600) |
| `bodyLarge` | 16px | 400 | Body text |
| `bodyMedium` | 14px | 400 | Secondary body |
| `bodySmall` | 12px | 400 | Captions |
| `labelLarge` | 14px | 600 | Button labels |
| `labelMedium` | 12px | 500 | Chip labels, section labels |
| `labelSmall` | 11px | 500 | Timestamps, badges |

#### Field Labels
Field labels should use `Typography.titleSmall` with `fontWeight: '600'` and `Colors.text.primary`. This makes them clearly distinguishable from placeholder text and body content.

---

### Motion Tokens

M3E uses **springy, expressive motion** — visible overshoot for hero moments, snappy response for interactions.

| Token | Damping | Stiffness | Usage |
|-------|---------|-----------|-------|
| `springFast` | 18 | 320 | Press/selection feedback |
| `spring` | 16 | 200 | Default entrance/layout |
| `springSlow` | 18 | 120 | Large surface transitions |
| `springBouncy` | 12 | 260 | Hero moments (FAB, morphs) |

Use `FadeInDown.springify()` from `react-native-reanimated` for staggered entrances.

---

### Component Patterns

#### Chips (Filter, Input, Assist)

**Filter chips (active state):**
- Background: `Colors.secondary.container`
- Text: `Colors.secondary.onContainer`
- Leading check icon when selected
- Border: none (tonal fill replaces border)

**Input chips (selected people):**
- Background: `Colors.primary.container` with `borderWidth: 1.5` and `borderColor: Colors.primary.main`
- Text: `Colors.primary.onContainer`
- Avatar + name + check icon

**Assist chips (type badges):**
- Background: transparent
- Border: `1px solid Colors.outline`
- Leading colored dot (6px circle) instead of icon
- Text: `Colors.text.muted`, `Typography.labelSmall`

#### Contextual Action Bar (Selection Bar)

When items are selected (long-press), a contextual bar appears:
- Background: `Colors.surface.containerHigh`
- Corners: `Shape.xl` (not `Shape.full`)
- Subtle elevation shadow
- Close button: circle with `containerHighest` background
- Action buttons: tonal pills with icon + label
  - Edit: `Colors.primary.container`
  - Settle: `Colors.successContainer`  
  - Delete: `Colors.errorContainer`
- Selection count in `Typography.titleSmall` with `fontWeight: 700`

#### Bottom Sheets

- Background: `Colors.surface.containerHigh`
- Top corners: `Shape.xxl`
- Handle: 32×4px pill in `Colors.outlineVariant`
- Title: `Typography.headlineSmall`, centered

#### Cards & List Items

Use M3E connected groups for lists. Each item:
- Background: `Colors.surface.container`
- Corners: via `groupedCorners()` helper
- Gap between items: `Group.gap` (3px)
- Padding: `Spacing.md` (12px)

#### Profile / Detail Heroes

Use connected group pattern:
1. **Top segment:** Identity (avatar, name, subtitle) — `Shape.xxl` top, `Shape.xs` bottom
2. **Bottom segment:** Data (stats, balance) — `Shape.xs` top, `Shape.xxl` bottom

#### Section Labels

For settings/profile pages:
- Text: uppercase, `Typography.labelMedium`
- Color: `Colors.text.muted`
- Letter-spacing: `1`
- Margin-left: `Spacing.xs`
- Margin-bottom: `Spacing.sm`

#### Menu Items (Settings)

Each item should have:
- Tonal icon container: 40×40px, `Shape.md` radius, `Colors.surface.containerHighest` background
- Colored icon matching the feature's semantic meaning
- Title in `Typography.bodyLarge` with `fontWeight: 500`
- Optional subtitle in `Typography.bodySmall`, `Colors.text.muted`
- Chevron in `Colors.text.muted`
- Connected-group corners via position helpers

---

### Month Picker

The month picker uses a horizontal snapping `ScrollView` with month pills:
- **Unselected:** Transparent background, transparent border, `Colors.text.muted` text
- **Selected:** `Colors.primary.container` background, `Colors.primary.main` 2px border ring, `Colors.primary.onContainer` text
- **Current month (unselected):** Small 4px dot below in `Colors.primary.main`
- Always use `borderRadius: Shape.full` for pill shape
- Use inline styles for background/border to prevent Android borderRadius collapse in snapping ScrollViews

---

### Do's and Don'ts

#### ✅ Do
- Use connected groups for related content blocks
- Keep surfaces constant; let text/icons carry state color
- Use `Shape.full` for action buttons and chips
- Use spring animations for entrances (`FadeInDown.springify()`)
- Use tonal containers (`Colors.*.container`) for interactive element backgrounds
- Use `onContainer` colors for text/icons on container backgrounds
- Make field labels pronounced (`titleSmall`, `fontWeight: 600`, `text.primary`)

#### ❌ Don't
- Don't use plain red/green/blue backgrounds for state — use tonal containers
- Don't mix `Shape.full` and `Shape.lg` for the same element type
- Don't use `Colors.text.secondary` for field labels (too subtle)
- Don't use filled containers for type badges (too heavy) — use outlined chips
- Don't use sharp corners (< `Shape.xs`) on any visible surface
- Don't skip the 3px gap in connected groups
- Don't use conditional style objects for borderRadius in snapping ScrollViews (Android bug)
