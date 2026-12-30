# Budgett homepage component plan

Keep the current Home order and behavior. The budget hero replaces Cash in wallets, followed by My Wallets, the existing shortcut groups, This month, and Coming up. Pair the rounded yellow app icon with a compact, bold Budgett wordmark in the header. The floating dock, separate Add button, profile shortcut, and existing links stay in their current positions.

| Component | Reference and visual design | Data and interactions |
| --- | --- | --- |
| Budget left | Image 4. Draw the contour and thick progress arc in one coordinate system. Reserve the right edge for the arc, fit the amount to the available width and let spent and limit wrap below. | Use the same currency, limit precedence, and spending definition as Budgets. Overspending uses the expense color and an explicit label. An empty or unconfirmed budget gets an explicit setup or sync state. The card opens Budgets. |
| My Wallets | Image 3. Broad, full-color cards with the name and icon at the top, balance at the bottom, a curved upper edge, faint seams, and a raised clasp that projects past the right edge. Use butter yellow for bank and emerald for UPI, with other account types distinguished by tone. | Keep snapping, the next card peek, custom icons and clasp accents, reorder, and the separate Add wallet card. Add a right chevron to View all. Use each wallet’s assigned currency and existing detail route. |
| This month | Image 1. A wavy chart surface blending the theme pair with the active transaction color, a Spending / Income selector, a large amount, and a simple cumulative line. Two smaller cards show Income and Net. | Derive both series from the existing monthly transaction feed. Keep currencies separate and stop the chart at today or the latest recorded entry. Allow chart point selection and show a clear loading or empty state. |
| Coming up | Image 2. A wavy panel in the selected theme with rose bills, mint expected income, and gold investment deductions. Put Due or Expected in a smaller filled chip and align the amounts on the right. | Keep existing due-date sorting, up to three items, card-statement links, and Planner links. Show legitimate sync and empty states and preserve currency information. |

Show paired swatches in Appearance. Use the selected primary for the budget and selected controls, and its companion for Net, Reorder and gradient accents. Keep transaction colors tied to their meaning. Use the corresponding light or dark color roles, including dark roles on the AMOLED canvas.

Animate the budget usage arc and chart-mode feedback using the shared motion timings and system Reduce Motion. Keep wallet movement on the existing native scroll snap and use subdued press feedback in the agenda. Avoid replaying whole-screen entrances or adding new blur layers during scroll. Use native views and the installed chart and vector libraries instead of embedding the generated mockups.

Verify populated, empty, syncing, and over-budget states. Check a narrow screen, larger text, currency separation, and all component entry points. Compare the result with the four mockups in dark mode and check readability in the existing light and AMOLED themes.
