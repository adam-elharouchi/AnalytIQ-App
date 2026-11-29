# Store screenshots

`ios-6.9/` — App Store, 6.9-inch iPhone (1320 × 2868), taken 2026-11-29 on
the iPhone 18 Pro Max simulator from the reviewer account
(`appreview@myanalytiq.com`, D-070), with the standard 9:41 status bar.
Google Play accepts the same images for phones.

Suggested order on the listing: 4-review, 1-home, 2-deck, 3-practice,
5-solve, 6-settings.

To retake: sign the reviewer account in on the Pro Max simulator, run
`xcrun simctl status_bar <udid> override --time 9:41 --batteryState charged --batteryLevel 100 --wifiBars 3 --cellularMode active --cellularBars 4`,
then `xcrun simctl io <udid> screenshot --type=png <file>`. Don't rate cards
or submit answers on that account, so reviewers see it as set up.
