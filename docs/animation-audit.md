# Budgett animation audit and implementation plan

## Scope and evidence

This audit covers the Expo app. It covers stack navigation, tab and drill-down transitions, dock and Add feedback, blur, sheets and keyboard movement, expandable accounts, charts, lists, and form feedback. The Kotlin migration is outside this audit.

The reported slowdown affects the installed Android app across screens, including steady scrolling and ordinary interactions. The reported frame rate is an estimate. Source review found several ways motion could compete with rendering, but no physical Android device or trace was available in this workspace. The exact frame rate, the release-only trigger, and the effect of each change still need a same-device comparison. Expo Go, an installed APK, and a Metro bundle export provide different kinds of evidence.

The phone comparison narrowed the slowdown to screens with the dock. Turning blur off made a noticeable difference in the installed APK. A first pass used a shallower native blur radius for the Android dock. The next pass removes Dimezis's optional grain overlay from the native Android blur renderer, so scrolling under the dock no longer needs that extra draw. The renderer still samples live content on every applicable frame, with the same radius and tint as the preceding pass. The last known smooth release is `6ccd80bbd1db921e6413ec34673b6e2a4252644d`. It used a solid dock and an earlier Expo runtime. Match the runtime and settings in the two latest APKs when measuring this change, with the historical APK as a reference for how the app felt.

## Implemented in this pass

| Area | Finding | Change |
| --- | --- | --- |
| Stack screen transitions | Some routes forced a 150 ms side slide, others used system motion, and Add used a different fade with an inherited gesture setup. The stack duration override is iOS-specific. | Use the platform's native push and pop for ordinary detail screens. Opening Add uses a bottom entrance that matches its vertical dismissal. Reduce Motion skips navigation animations. |
| Tab and drill-down transitions | Category breakdowns, people details, and settlements were hidden tab routes with hard cuts. | Give hidden destinations a short 150 ms fade while keeping the dock mounted. Primary tabs switch immediately and use the moving dock indicator for feedback. |
| Dock | The pill width, label width, and label margin all animated during selection. Release feedback used an overshooting spring. | Use one 180 ms selection timeline for the entire dock. It translates out-of-flow slots so the active label can expand without moving siblings through Flexbox. Press feedback is separate and the active-only label design stays. |
| Live blur | Scroll and overlay states previously gated blur and produced a tint-only interval. | Keep enabled blur live during scrolling, transitions, and overlays. The dock retains its source until the next tab provides one. The header still reveals its blur at the scroll threshold. Strength and opacity still come from Appearance. |
| People, History, and Edit profile | Staggered row entrances and delayed whole-section springs stacked on top of the page transition. A late data load could start another wave of entrance animations. | Remove those entrances so content shows as soon as it is ready. Keep focused selection feedback and make the existing Stats view fade shorter. |
| Shared data and rendering | Metadata-only Firestore snapshots recreated balance and transaction collections. The app also kept the global recent-transactions feed running on screens that do not consume it. | Preserve list references when only metadata changes, while publishing cache confirmation and failures. Scope the recent feed to Activity, Stats, category details, and the transaction receipt route. Keep the global account listener for live balances. |
| Long content | Category details mounted every matching row. Home mounted all wallet cards, and Home and Budgets rebuilt summaries during unrelated UI updates. | Window the category history by date and the wallet rail horizontally. Memoize reported totals and budget chart data. The FAB now uses scale feedback without animating shadow geometry or rotating the icon. |
| Common form and sheet feedback | Some forms observed the entire preferences store, and sheet transitions differed by tonal styling. | Subscribe to the preferences those forms use. Share the same Reanimated entrance across option sheets and honor Reduce Motion. |

### Installed Android build check

- The project's Expo SDK 58 pins for Reanimated, Worklets, and Screens match the SDK's bundled-native-module declarations. A dependency mismatch was not found in the current workspace.
- Expo Go and the installed APK run under different Android packages with separate local preferences. Compare the same revision, dataset, blur strength, tint, and device settings before attributing the difference to release optimizations. Push registration also uses a different path when the Budgett server is enabled. Verify the build environment rather than assuming both modes run identical workloads.
- The `profile-android` EAS profile inherits the arm64 internal release settings and enables Android shell profiling in that build's manifest. It retains release minification, resource shrinking, the normal package ID, and the native runtime. Use test data and install it over the app only if you intend to replace the currently installed APK. Regular APK and Play Store profiles retain their existing manifest behavior.
- Profile the install-only regression with `npx eas build --platform android --profile profile-android`. A new profiling APK, Android device, and same-device comparison are needed to identify the actual bottleneck. Use the ordinary preview profile for the distribution build.

### Dock frame capture

Install the profiling APK on an Android 12+ phone with USB debugging enabled. Open Activity and let its first load finish. Starting in the repo root, run the following and scroll Activity repeatedly for the next 15 seconds with the selected tab unchanged. The capture stays in local files.

```bash
adb shell -T perfetto --txt -c - -o /data/misc/perfetto-traces/budgett-dock.perfetto-trace < scripts/android-dock-trace.pbtxt
adb pull /data/misc/perfetto-traces/budgett-dock.perfetto-trace budgett-dock-live.perfetto-trace
```

Capture the same gesture on the previous APK at the same blur strength, tint, and refresh rate. Capture rapid tab switching separately to distinguish dock animation from continuous blur. In Perfetto, inspect the `com.budgett.app` FrameTimeline track, missed-frame share, and RenderThread slices. Keep live blur on during these comparisons. If the missed-frame share stays high with the dock stationary, use the trace to decide whether a smaller blur capture region is worth a native implementation.

### Motion changes after the app-wide pass

| Surface | Change | Device check |
| --- | --- | --- |
| Option sheets | Drive the scrim and surface from one 220 ms entrance. The split, contact entry, and default category sheets reverse that progress on a short dismissal. Coalesce focus-reveal requests and keep keyboard sizing separate. | Open Split expense and Add recurring entry with a keyboard, switch fields, then dismiss during the entrance. Test a short screen and system Reduce Motion. |
| Account dropdown | Reveal the menu over 150 ms with a 6 dp movement and a small scale change. The origin follows the trigger above or below the field. Selection closes immediately. | Open near the top and bottom of the viewport, then choose or dismiss before the transition completes. |
| Wallet accordion | Run a damped layout spring for explicit expansion or collapse. A persistent chevron retargets through rapid taps. Reveal details with a fade and keep background balance changes immediate. | Alternate between two wallets rapidly, collapse the last one, and verify that fresh balances are displayed without a card moving on its own. |
| Budget pace chart | Smooth the selected dot and guide on the UI thread while keeping the path and amount stable. Reuse the line and filled area geometry when selecting another point. | Tap several points quickly, select a different month, rotate or resize, and repeat with Reduce Motion. |

## P0 — Reproduce and measure the installed-build slowdown

1. Record the phone model, Android version, active display refresh rate, battery or power mode, APK version, and EAS profile. Match refresh rate, system animator scale, Reduce Motion, account data, and blur settings across runs.
2. Compare the reported APK, Expo Go using the same app data and settings, and a release APK built from these changes. Use the profiling release APK with `npx eas build --platform android --profile profile-android` on an arm64 phone. Use the existing `preview` profile for other supported architectures. Record the build ID. Keep the baseline APK available and use test records.
3. With Android Studio System Trace or Perfetto FrameTimeline on Android 12+, capture roughly 15 seconds per scenario. Repeat each scenario at least three times and separate first visits from warm repeats. Begin with Home → wallet details → Back, Activity → transaction details → Back, Stats → category breakdown → Back, and Home → Add → Close. Then record steady scrolling on Home, Activity, People, Stats, Budgets, and Settings. Include horizontal wallet and budget swipes, a large category history, a sheet with the keyboard, and rapid dock switches.
4. Repeat the same APK tests with blur off and with its usual strength. Leave tint opacity unchanged. Inspect both sustained scroll and first render after scroll stops. If frame pacing changes, inspect GPU and RenderThread work. Check whether frames are late or whether the display presents at a lower refresh rate. If it does not, check app frame deadlines, JS work when the destination mounts, and the display or power policy. Compare frame deadlines to the phone's actual refresh rate. A 60 Hz frame budget is about 16.7 ms.
5. Record the median and 95th-percentile frame time, missed-frame share, and whether any traces show a sustained 33 ms cadence while the display runs at 60 Hz. Compare before and after on the same hardware. A targeted fix should reduce missed frames on the affected paths and preserve navigation, touch feedback, and back behavior.

## P1 — Review and fix motion by interaction

| Surface and entry point | Audit finding or test | Implementation and acceptance |
| --- | --- | --- |
| Root stack, nested accounts stack, hidden tab routes | Push, pop, system Back, swipe cancellation, and two rapid destination changes can expose different platform behavior. | Review the implemented native transitions first. Follow the Android and iOS defaults for ordinary pages. Test rapid reversals, interruption, backgrounding mid-transition, and live blur while the destination settles. |
| Dock and Add control | Slot placement now uses one animated timeline. Active label space moves between adjacent hit areas without animating the dock row’s flex layout. | Interrupt a tab change with a third tap and check that every intermediate slot remains reachable. Repeat at narrow widths and larger type scales. |
| Translucent headers and dock | Live capture stays enabled across scrolling, transitions, and overlays when enabled in settings. | Compare a test run with blur manually disabled to identify rendering cost. Keep the enabled experience live, and verify tint and strength remain independent. |
| Option sheets, dropdowns, and dialogs | OptionSheet and the legacy contact detail modal use different native presentations. The picker and keyboard can remeasure during opening. | Start with Add recurring entry, Split expense, Advanced filters, and the account dropdown. Check the shared sheet entrance and keyboard behavior on-device. Keep the keyboard and content layout in sync, keep the focused field visible, and allow closing mid-entry without jumping. Use an immediate change or short fade under reduced motion. |
| Accounts expansion and wallet rail | Expandable account cards use a damped spring. Expanding one can shift every following card. The Home rail uses native scroll snapping. | Stress-test tapping different cards while one is still moving. If the trace shows expensive relayout, reduce how much of the list animates. Preserve the native rail, scroll position, and tap targets. |
| Stats, Budgets, and category charts | Stats changes panes with a fade. Category history is now windowed by date, and Budgets reuses totals and series between unrelated UI updates. | Test rapid date, currency, and category changes and confirm that populated histories preserve their grouping. Profile chart rendering before introducing a graphics dependency. |
| Activity, People, and contact history | Activity and category details now use sectioned lists, and People and Home wallets use windowed lists. Contact history currently caps rendered rows and grows in batches. | Profile populated and empty accounts separately. Compare contacts with many loaded entries before virtualizing history. Preserve multi-select and scroll restoration, and avoid restarting row motion after a live update. |
| Transaction receipt, edit state, and save feedback | The receipt uses a brief confirmation animation. The action can also update balances and list data. | Keep feedback close to the saved action. Test cancel, repeated Save taps, and returning to Activity. Show the confirmed amount without animating through intermediate financial values. |

## Review and release checks

- **Build and interaction design** use Expo Animation for platform navigation, interruptible gestures, press feedback, and Reduce Motion. Use the existing Reanimated and Expo Router stack.
- **Motion review** use Emil Kowalski's audit, review, and interruption passes. Check origin, duration, easing, reversal, and whether motion clarifies the state change. Audit prior motion before adding new motion.
- **Performance** use Callstack's profiling workflow and Software Mansion's performance guide. Use a trace to choose a fix before changing native features or dependency versions.
- **Release acceptance** test the release APK on the reporting phone and another Android device if available. Check touch targets, scroll restoration, menu positioning, data loading, and reduced motion. Treat the export and automated tests as build and logic checks.

## Performance implementation and next experiments

| Order | Work | Evidence and acceptance |
| --- | --- | --- |
| 1. Remove recurring render work | Implemented. The Home dashboard reuses the Coming up list until the underlying records, wallet names, currency, or date change. Planner and finance subscriptions preserve record arrays when only Firestore sync metadata changes. The quick-transaction form subscribes to the records and preferences it reads. | Check that first load, offline data, server confirmation, writes, reconnects, and account switches update normally. Confirm the already-visible rows remain stable during unrelated UI updates. |
| 2. Isolate Android blur | Profile steady scrolling with the dock stationary at the same tint and strength in the last affected APK and the lighter-dock build. Repeat with blur disabled. Test a non-docked screen with only the header blur as a control. Compare frame misses and RenderThread or GPU time. | If jank tracks dock blur, use a diagnostic build with only the dock effect removed to separate its cost from the header. Keep the live effect in regular builds while evaluating smaller capture areas or native rendering changes. Check back navigation, keyboard, overlays, and repeatedly scrolling past the header threshold. |
| 3. Isolate dock motion | Trace rapid tab changes with blur off, then at the normal blur strength. Check UI thread layout work separately from native rendering. | If resizing hit areas still contributes to missed frames, test moving the visible pill with transforms while keeping hit areas stable. Preserve full-width hit targets, active-only labels, no selection on routes outside the dock, and reduced motion. |
| 4. Profile data-heavy screens | Started. Stats and category drill-downs reuse matching Firestore requests and recent complete results. The cache is scoped to the signed-in user and date range, expires after ten seconds, and is cleared when leaving reports. Trend point selection reuses chart data. Open contact entries now render in a windowed list with their existing selection and Show more actions. | Use a React render profile for list churn and a release trace for frame pacing. Compare Stats → category → Stats with a multi-page range and count Firestore reads. Check retry, account changes, and leaving reports to edit an entry. On a contact with a long history, verify scrolling, long-press selection, Show more, and editing from entry details. Measure Home, Budgets, and Accounts separately before tuning them. |
| 5. Measure startup and size separately | On the same phone measure cold launch to a usable Home screen and warm launch to usable content. Compare APK size with the same `preview-arm64` profile. Review bundle and native library sizes separately if either metric regresses. | Re-check offline launch and routing into a detail screen. Record build and device settings with the measurements so the next release can be compared directly. |

## References

- [Expo Animation skill](https://github.com/expo/skills/blob/main/plugins/expo/skills/expo-animation/SKILL.md)
- [Improve Animations audit and review](https://aiforui.dev/skills/improve-animations)
- [Animate Expo interaction recipes](https://github.com/emilkowalski/skills/blob/main/skills/animate-expo/RECIPES.md)
- [Callstack React Native Best Practices](https://github.com/callstackincubator/agent-skills/blob/main/skills/react-native-best-practices/SKILL.md)
- [Expo Router native Stack options](https://docs.expo.dev/router/advanced/stack/)
- [Reanimated performance guide](https://docs.swmansion.com/react-native-reanimated/docs/guides/performance/)
- [React Native performance overview](https://reactnative.dev/docs/performance)
- [Android Studio jank detection](https://developer.android.com/studio/profile/jank-detection)
- [Perfetto FrameTimeline](https://perfetto.dev/docs/data-sources/frametimeline)

- [Android manifest profileable element](https://developer.android.com/guide/topics/manifest/profileable-element)
- [Expo Go and development build differences](https://docs.expo.dev/develop/development-builds/faq/)

- [Material 3 Expressive motion](https://m3.material.io/styles/motion/overview/how-it-works)
- [Animation interruption review](https://github.com/emilkowalski/skills/blob/main/skills/improve-animations/INTERRUPT.md)
- [Reanimated spring configuration](https://docs.swmansion.com/react-native-reanimated/docs/animations/withSpring/)
- [Callstack frame-rate measurement](https://github.com/callstackincubator/agent-skills/blob/main/skills/react-native-best-practices/references/js-measure-fps.md)
- [Vercel React Native performance skills](https://github.com/vercel-labs/agent-skills/tree/main/skills/react-native-skills)
