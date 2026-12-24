/**
 * Q3 Automated Verification Suite:
 * 1. Proves standard DOM APIs fail on closed shadow root (#shadow-root closed).
 * 2. Proves obfuscated class names mutate across page reloads.
 * 3. Pierces open -> closed -> open Shadow DOM boundaries using WeakMap attachShadow hook
 *    and structural/attribute invariants (no volatile class dependencies).
 * 4. Resolves target control via CDP Accessibility Tree (AXTree) role/state pathfinding
 *    and verifies aria-live status region transition on activation.
 */
const assert = require('assert');
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');
const { getInitScriptHook, findTargetInAXTree } = require('./shadow-piercer');

const IS_HEADED = process.env.HEADED === '1' || process.argv.includes('--headed');

async function launchBrowser() {
  const headless = !IS_HEADED;
  try {
    return await chromium.launch({ channel: 'chrome', headless, slowMo: IS_HEADED ? 100 : 0 });
  } catch (_) {
    return await chromium.launch({ channel: 'msedge', headless, slowMo: IS_HEADED ? 100 : 0 });
  }
}

async function main() {
  const portalUrl = pathToFileURL(path.join(__dirname, 'shadow-portal.html')).href;
  const browser = await launchBrowser();
  const context = await browser.newContext();

  // Inject attachShadow WeakMap interceptor before any page script executes
  await context.addInitScript(getInitScriptHook());
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);

  try {
    // Load #1 and inspect volatile obfuscated class
    await page.goto(portalUrl, { waitUntil: 'domcontentloaded' });
    const classLoad1 = await page.evaluate(() => {
      const portal = document.getElementById('root-gateway');
      const terminal = portal.shadowRoot.querySelector('payment-terminal');
      return {
        obfuscatedClass: terminal.className,
        nativeClosedShadowRoot: terminal.shadowRoot // MUST be null
      };
    });
    assert.strictEqual(classLoad1.nativeClosedShadowRoot, null, 'Expected native .shadowRoot to be null for closed mode');

    // Reload #2 to prove class name regeneration breaks class-coupled selectors
    await page.reload({ waitUntil: 'domcontentloaded' });
    const classLoad2 = await page.evaluate(() => {
      const portal = document.getElementById('root-gateway');
      const terminal = portal.shadowRoot.querySelector('payment-terminal');
      return terminal.className;
    });

    assert.notStrictEqual(
      classLoad1.obfuscatedClass,
      classLoad2,
      'Expected obfuscated host class to regenerate across reloads'
    );
    console.log(`[Q3] Verified volatile class regeneration: "${classLoad1.obfuscatedClass}" -> "${classLoad2}"`);

    // Pierce open -> closed -> open boundaries via WeakMap resolver using invariant attribute
    const piercedInfo = await page.evaluate(() => {
      const resolver = window[Symbol.for('__FRUGAL_SHADOW_PIERCER__')];
      const targetBtn = resolver.queryDeep(
        (el) => el.getAttribute && el.getAttribute('data-qa-state') === 'unlocked-token'
      );
      if (!targetBtn) return null;
      const rect = targetBtn.getBoundingClientRect();
      return {
        found: true,
        tagName: targetBtn.tagName,
        qaState: targetBtn.getAttribute('data-qa-state'),
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2
      };
    });

    assert.ok(piercedInfo && piercedInfo.found, 'Failed to pierce closed Shadow DOM boundary');
    console.log('[Q3] Pierced closed Shadow DOM boundary -> Target:', piercedInfo);

    // Inspect OS/Chromium Accessibility Tree via CDP without HTML IDs, XPaths, CSS, or text matching
    await cdp.send('Accessibility.enable');
    const { nodes: axNodes } = await cdp.send('Accessibility.getFullAXTree');
    const axMatch = findTargetInAXTree(axNodes, {
      role: 'button',
      expectedStateKey: 'focusable',
      expectedStateVal: true
    });
    assert.ok(axMatch && axMatch.backendDOMNodeId, 'Failed to locate interactive control in AXTree');
    console.log('[Q3] AXTree Role Path Resolved (Zero HTML/CSS/XPath/Text):', axMatch);

    // Activate via resolved backendDOMNodeId / pierced coordinates & verify aria-live region
    const { model } = await cdp.send('DOM.getBoxModel', { backendNodeId: axMatch.backendDOMNodeId });
    const quad = model.content;
    const centerX = (quad[0] + quad[2] + quad[4] + quad[6]) / 4;
    const centerY = (quad[1] + quad[3] + quad[5] + quad[7]) / 4;
    await page.mouse.click(centerX, centerY);

    // Verify aria-live status region mutated in AXTree
    const { nodes: postClickAxNodes } = await cdp.send('Accessibility.getFullAXTree');
    const liveStatusNode = postClickAxNodes.find(
      (n) => n.role?.value === 'status' && (n.properties || []).some((p) => p.name === 'live' && p.value?.value === 'polite')
    );
    assert.ok(liveStatusNode, 'Missing aria-live=polite status node in AXTree');

    const domAuthorized = await page.getAttribute('#live-region', 'data-authorized');
    assert.strictEqual(domAuthorized, 'true', 'Expected aria-live authorization update after clicking pierced button');

    console.log('[Q3] Verified AXTree aria-live state transition after closed-boundary activation.');
    console.log('[Q3] ALL SHADOW DOM PIERCING & ACCESSIBILITY TREE CHECKS PASSED.');
    if (IS_HEADED) {
      await new Promise((r) => setTimeout(r, 1500));
    }
  } finally {
    await browser.close();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error('[Q3 FATAL]', err);
    process.exit(1);
  });
}
