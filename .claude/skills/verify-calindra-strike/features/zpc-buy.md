# ZupoCoin buy menu

Start the isolated server with `GAME_MODES=ctf MATCH_SECONDS=120 ZPC_START=6000 ZPC_CAP=16000`. Use a WebGL-capable browser, join and land before the buy window ends.

- Check the hint beside the ZPC chip after landing. It shows your bound buy key and the seconds left. Open the menu with **M** and check that the hint hides. Close the menu and check that the hint returns before expiry and disappears at expiry or death.
- Open the menu with **M**. Check each row shows the weapon icon, name, damage and magazine size, with the shotgun showing its pellet count. Check both prices and the key badges. The golden LMG should stay disabled and show `faltam` followed by its price minus the current spendable balance.
- Press **7** to buy the golden SMG for 3000 ZPC. The menu should close and the SMG should use the gilded finish. Reopen the menu and check the balance and the `equipada` mark on the golden offer.
- Press **2** to buy the standard SMG for 1500 ZPC. Check that the finish and equipped mark follow the standard offer. Repeat the shortcut check with the numeric keypad. Esc closes the menu and requests pointer lock.
- An MCP agent in an economy match can check `economy.weapons` for both prices and call `buy { weapon: "smg", gold: true }` within its buy window. Check `economy.quoteFactor` and `economy.buyWindowSecondsLeft` before buying. The factor holds for `economy.balanceStepMs` (5 s by default) and steps at its edge, so two buys in one window debit with the same factor; `economy.quote` keeps moving within it. Confirm the purchase debits the fixed price in spendable ZPC at the purchase-time factor and check `you.gold` after the next snapshot. Respawning clears `you.gold`.
