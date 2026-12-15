// Helper for agents. In your own script:
//   const { openTab } = require('<tools>/tab.js');
//   const { page, done } = await openTab();   // a NEW tab of the shared logged-in browser, yours alone
//   ... use page ...
//   await done();                             // closes ONLY your tab
const { chromium } = require('playwright');
// This skill's own browser: port 9334 (advosy-ticket-review uses 9333), or ADVOSY_PORT when set. To borrow a browser
// that is already logged in (ticket review's, in the same session), run a command with ADVOSY_PORT=9333.
const PORT = Number(process.env.ADVOSY_PORT) || 9334;
async function openTab(port = PORT) {
  const browser = await chromium.connectOverCDP('http://127.0.0.1:' + port);
  const ctx = browser.contexts()[0];
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1280, height: 900 });
  // done(): close this tab, then drop the connection (the shared browser and the other tabs keep running)
  return { page, done: async () => { await page.close(); await browser.close().catch(() => {}); } };
}
module.exports = { openTab, PORT };
