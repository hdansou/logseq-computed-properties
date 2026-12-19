async ({ page }) => {
  const fs = require('node:fs');
  const dir = process.env.FRAMES; const SEG = process.env.SEG || 'B'; const MOD = process.env.MOD || 'Control';
  const wait = (ms) => page.waitForTimeout(ms);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const q = (s) => ev((s) => logseq.api.datascript_query(s), s);
  const R = { graph: await ev(() => logseq.api.get_current_graph().name), seg: SEG };
  if (R.graph !== 'logseq_db_computed-walk') return R;
  const RULES = 'Plugin settings: Computed properties';
  const cdp = await page.context().newCDPSession(page);
  const size = (w, h) => cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2240 / w, mobile: false });
  const overlay = (k) => ev((k) => {
    document.getElementById('cp-demo')?.remove();
    const root = document.createElement('div');
    root.id = 'cp-demo';
    root.innerHTML = `
      <style>
        #cp-demo * { box-sizing: border-box; font-family: Inter, -apple-system, 'Helvetica Neue', sans-serif; }
        #cp-card { position: fixed; inset: 0; z-index: 99998; background: #101418; color: #fff; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: ${10 * k}px; opacity: 0; pointer-events: none; transition: opacity .4s; }
        #cp-card.on { opacity: 1; }
        #cp-card h1 { font-size: ${40 * k}px; font-weight: 700; letter-spacing: -1px; margin: 0; }
        #cp-card p { font-size: ${17 * k}px; color: #9fb3c8; margin: 0; }
        #cp-card code { font-family: 'SF Mono', Menlo, 'DejaVu Sans Mono', monospace; font-size: ${16 * k}px; background: #1d2630; color: #7ee0b5; padding: ${7 * k}px ${14 * k}px; border-radius: 8px; margin-top: ${9 * k}px; }
        #cp-cap { position: fixed; left: 50%; top: ${8 * k}px; transform: translateX(-50%); z-index: 99997; background: rgba(16,20,24,.95); color: #fff; font-size: ${17 * k}px; font-weight: 500; padding: ${8 * k}px ${18 * k}px; border-radius: 12px; opacity: 0; transition: opacity .3s; white-space: nowrap; box-shadow: 0 6px 24px rgba(0,0,0,.25); }
        #cp-cap.on { opacity: 1; }
        #cp-cur { position: fixed; z-index: 99996; width: ${16 * k}px; height: ${16 * k}px; margin: ${-8 * k}px 0 0 ${-8 * k}px; border-radius: 50%; background: rgba(255,120,60,.45); border: 2px solid rgba(255,120,60,.95); left: 65%; top: 73%; transition: left .5s ease, top .5s ease, transform .15s; pointer-events: none; }
        #cp-cur.down { transform: scale(.6); }
        .cp__sidebar-help-btn, .help-btn, .ui__toaster, .ui__notifications, .cp__header .injected-ui-item-toolbar { display: none !important; }
        ::-webkit-scrollbar { display: none; }
      </style>
      <div id="cp-card"><h1></h1><p></p><code style="display:none"></code></div>
      <div id="cp-cap"></div><div id="cp-cur"></div>`;
    document.body.appendChild(root);
  }, k);
  const card = (h, p, code) => ev(([h, p, code]) => {
    const c = document.getElementById('cp-card');
    if (h === null) return c.classList.remove('on');
    c.querySelector('h1').textContent = h; c.querySelector('p').textContent = p;
    const k = c.querySelector('code'); k.style.display = code ? '' : 'none'; k.textContent = code || '';
    c.classList.add('on');
  }, [h, p, code]);
  const cap = async (t) => {
    await ev(() => document.getElementById('cp-cap').classList.remove('on'));
    if (!t) return;
    await wait(200);
    await ev((t) => { const c = document.getElementById('cp-cap'); c.textContent = t; c.classList.add('on'); }, t);
  };
  const point = async (loc, on) => {
    const b = await loc.boundingBox();
    await ev(([x, y]) => { const c = document.getElementById('cp-cur'); c.style.left = x + 'px'; c.style.top = y + 'px'; }, [b.x + Math.min(b.width / 2, 90), on ? b.y + b.height / 2 : b.y + b.height + 7]);
    await wait(600);
  };
  const press = async () => { await ev(() => document.getElementById('cp-cur').classList.add('down')); await wait(120); await ev(() => document.getElementById('cp-cur').classList.remove('down')); };
  const click = async (loc) => { await point(loc, true); await press(); await loc.click(); await wait(300); };
  const pill = (item, key) => page.locator('.ls-block', { hasText: item }).first().locator('.bottom-property-pill', { hasText: key }).first();
  const go = async (name) => { await ev((n) => logseq.api.push_state('page', { name: n }), name); await wait(900); };
  const frames = [];
  cdp.on('Page.screencastFrame', (f) => { frames.push([f.metadata.timestamp, f.data]); cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); });
  const start = () => cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 2240, maxHeight: 1260, everyNthFrame: 1 });
  const marks = []; let t0 = 0; const mark = (n) => marks.push([n, ((Date.now() - t0) / 1000).toFixed(1)]);
  const plugin = () => ev(() => { const p = [...LSPluginCore._registeredPlugins.values()].find((p) => p.id === 'logseq-computed-properties'); return p ? p.status + ' ' + p.options.version : null; });
  let tail = 0.4;
  try {
    if (SEG === 'A') {
      await size(1120, 630); await go('Order 1042'); await wait(800); await overlay(1.4);
      await card('Computed Properties', 'Formulas and rollups for Logseq DB graphs'); await wait(700);
      await start(); t0 = Date.now();
      await wait(2600); await card(null); await wait(600);
      mark('install'); await cap('Install it from the marketplace');
      await click(page.locator('.cp__header .toolbar-plugins-manager-trigger').first()); await wait(400);
      await click(page.getByRole('menuitem', { name: 'Plugins' }).first()); await wait(1300);
      await click(page.locator('.cp__plugins-page').getByText('Marketplace', { exact: true }).first()); await wait(2500);
      await click(page.locator('.cp__plugins-page input').first());
      await page.keyboard.type('Computed Properties', { delay: 45 }); await wait(1800);
      const item = page.locator('.cp__plugins-item-card', { hasText: 'Computed Properties' }).first();
      R.cardText = (await item.innerText()).replace(/\n+/g, ' | ').slice(0, 160);
      const install = item.getByText(/^install$/i).first();
      await click(install);
      for (let i = 0; i < 60; i++) { R.plugin = await plugin(); if (R.plugin && /^(loaded|error)/.test(R.plugin)) break; await wait(500); }
      mark('installed'); await cap('Installed. It works in the desktop app and in the web app');
      await wait(3000);
      await cap(null); await page.keyboard.press('Escape'); await wait(700);
    } else {
      R.plugin = await plugin();
      // ---- start state (not recorded)
      for (const [u] of await q(`[:find ?u :where [?p :block/title "${RULES}"] [?b :block/page ?p] [?b :block/uuid ?u]]`)) await ev((u) => logseq.api.remove_block(u), u);
      await wait(1500);
      for (const k of ['total', 'order-total', 'size']) for (const [u] of await q(`[:find ?u :where [?b :user.property/${k} _] [?b :block/uuid ?u]]`)) await ev(([u, k]) => logseq.api.remove_block_property(u, 'user.property/' + k), [u, k]);
      const nb = (await q('[:find ?u :where [?b :block/title "Notebook"] [?b :block/uuid ?u]]'))[0][0];
      await ev((u) => logseq.api.upsert_block_property(u, 'user.property/quantity', 3), nb);
      const itemTag = (await q('[:find ?u :where [?t :db/ident :user.class/Item] [?t :block/uuid ?u]]'))[0][0];
      await wait(1200);
      await size(960, 540); await go('Order 1042'); await wait(1200); await overlay(1.2);
      const rulesPage = async () => (await q(`[:find ?u :where [?p :block/title "${RULES}"] [?p :block/uuid ?u]]`))[0]?.[0];
      const newLine = async () => { const b = await ev((rp) => logseq.api.append_block_in_page(rp, ''), await rulesPage()); await wait(500); return b.uuid; };
      const typeIn = async (uuid, text, replace) => {
        const row = page.locator(`.ls-block[blockid="${uuid}"]`).first();
        await point(row); await press();
        await ev((u) => logseq.api.edit_block(u), uuid); await wait(350);
        if (replace) { await page.keyboard.press(MOD + '+a'); await wait(250); }
        await page.keyboard.type(text, { delay: 36 });
        await wait(800); await page.keyboard.press('Escape'); await wait(500);
        return (await ev((u) => logseq.api.get_block(u), uuid)).title;
      };
      await start(); t0 = Date.now(); await wait(400);
      mark('order'); await cap('An order with three items. No totals yet.');
      await point(pill('Notebook', 'Total')); await wait(2600);
      mark('palette'); await cap('Rules live on one page. Open it from the command palette');
      await page.keyboard.press(MOD + '+Shift+p'); await wait(900);
      await page.keyboard.type('Computed properties: open rules', { delay: 40 }); await wait(1300);
      await page.keyboard.press('Enter'); await wait(2200);
      R.rulesPage = !!(await rulesPage());
      const l1 = await newLine();
      mark('rule1'); await cap('One rule per line: Tag.Property = formula');
      R.rule1 = await typeIn(l1, 'Item.Total = Quantity * Unit price'); await wait(900);
      await go('Order 1042');
      mark('totals'); await cap('Every item gets its total, stored as a real property');
      await point(pill('Fountain pen', 'Total')); await wait(2800);
      mark('edit'); await cap('Change a number. The result follows.');
      const qty = pill('Notebook', 'Quantity').locator('.ls-number');
      await point(qty); await press(); await qty.click(); await wait(300);
      await page.keyboard.press(MOD + '+a'); await page.keyboard.type('10', { delay: 140 }); await wait(250);
      await page.keyboard.press('Enter'); await wait(300); await page.keyboard.press('Escape');
      await point(pill('Notebook', 'Total')); await wait(2400);
      R.totals = await q('[:find ?t ?v :where [?b :user.property/total ?e] [?e :logseq.property/value ?v] [?b :block/title ?t]]');
      await go(RULES); const l2 = await newLine();
      mark('rollup'); await cap('A rollup adds up the nodes that link to a node');
      R.rule2bad = await typeIn(l2, 'Order.Order total = sum(Item.Totl via Order)');
      mark('problem'); await cap('A mistake? The message shows under the rule');
      await wait(3800);
      R.marks = await ev(() => [...document.querySelectorAll('style')].map((s) => s.textContent).filter((t) => /Totl|content:/.test(t) && /blockid/.test(t)).map((t) => t.slice(0, 260)));
      mark('fix'); await cap('Fix it, and the rule runs');
      R.rule2 = await typeIn(l2, 'Order.Order total = sum(Item.Total via Order)', true); await wait(1200);
      await go('Order 1042');
      mark('ordertotal'); await cap('The order adds up its items');
      await point(page.locator('.property-value, .property-value-inner').first()); await wait(2800);
      R.orderTotal = await q('[:find ?v :where [?b :user.property/order-total ?e] [?e :logseq.property/value ?v]]');
      await go(RULES); const l3 = await newLine();
      mark('fn'); await cap('Text, dates, lists and logic: 53 functions');
      R.rule3 = await typeIn(l3, 'Item.Size = if(Total > 30, "Large", "Small")'); await wait(900);
      await go('Order 1042');
      mark('size'); await cap('Each item is now Large or Small');
      await point(page.locator('.ls-block', { hasText: 'Notebook' }).first().getByText('Large').first()); await wait(3000);
      R.sizes = await q('[:find ?t ?v :where [?b :user.property/size ?e] [?e :block/title ?v] [?b :block/title ?t]]');
      mark('table'); await cap('Results are ordinary properties: sort, filter and query them');
      await go(itemTag); await wait(1600);
      R.scrolled = await ev(() => { let n = 0; for (const e of document.querySelectorAll('#main-content-container *')) if (e.scrollWidth > e.clientWidth + 20 && /auto|scroll/.test(getComputedStyle(e).overflowX)) { const h = [...e.querySelectorAll('*')].find((x) => x.children.length === 0 && x.textContent.trim() === 'Quantity'); if (!h) continue; e.scrollTo({ left: h.getBoundingClientRect().left - e.getBoundingClientRect().left + e.scrollLeft - 50, behavior: 'smooth' }); n++; } return n; });
      await wait(4200);
      await cap(null);
      mark('end'); await card('Computed Properties', '53 functions · rollups · results stored as real properties', 'Plugins → Marketplace → Computed Properties');
      await wait(900); tail = 3.6;
    }
    mark('stop');
  } catch (e) { R.error = String(e).slice(0, 500); }
  await cdp.send('Page.stopScreencast');
  await wait(300);
  let list = 'ffconcat version 1.0\n';
  frames.forEach(([ts, data], i) => {
    const name = `f${String(i).padStart(5, '0')}.jpg`;
    fs.writeFileSync(`${dir}/${name}`, Buffer.from(data, 'base64'));
    const next = frames[i + 1]?.[0] ?? ts + tail;
    list += `file '${name}'\nduration ${Math.max(0.01, next - ts).toFixed(3)}\n`;
  });
  if (frames.length) list += `file 'f${String(frames.length - 1).padStart(5, '0')}.jpg'\n`;
  fs.writeFileSync(`${dir}/list.txt`, list);
  await ev(() => document.getElementById('cp-demo')?.remove());
  await cdp.send('Emulation.clearDeviceMetricsOverride');
  R.frames = frames.length; R.seconds = frames.length ? +(frames.at(-1)[0] - frames[0][0]).toFixed(1) : 0; R.marksT = marks;
  return R;
}
