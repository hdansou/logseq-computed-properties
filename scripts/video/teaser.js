async ({ page }) => {
  const fs = require('node:fs');
  const dir = process.env.FRAMES;
  const wait = (ms) => page.waitForTimeout(ms);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const q = (s) => ev((s) => logseq.api.datascript_query(s), s);
  const R = { graph: await ev(() => logseq.api.get_current_graph().name) };
  if (R.graph !== 'logseq_db_computed-teaser') return R;
  const RULES = 'Plugin settings: Computed properties';
  // ---- reset to the start state (not recorded)
  let rp = (await q(`[:find ?u :where [?p :block/title "${RULES}"] [?p :block/uuid ?u]]`))[0]?.[0];
  if (!rp) rp = (await ev((t) => logseq.api.create_page(t, {}, { redirect: false }), RULES)).uuid;
  for (const [u] of await q(`[:find ?u :where [?p :block/title "${RULES}"] [?b :block/page ?p] [?b :block/uuid ?u]]`)) await ev((u) => logseq.api.remove_block(u), u);
  await wait(1500);
  for (const k of ['total', 'order-total']) for (const [u] of await q(`[:find ?u :where [?b :user.property/${k} _] [?b :block/uuid ?u]]`)) await ev(([u, k]) => logseq.api.remove_block_property(u, 'user.property/' + k), [u, k]);
  const nb = (await q('[:find ?u :where [?b :block/title "Notebook"] [?b :block/uuid ?u]]'))[0][0];
  await ev((u) => logseq.api.upsert_block_property(u, 'user.property/quantity', 3), nb);
  const line1 = (await ev((rp) => logseq.api.append_block_in_page(rp, ''), rp)).uuid;
  await wait(1500);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 800, height: 450, deviceScaleFactor: 2.8, mobile: false });
  await ev(() => logseq.api.push_state('page', { name: 'Order 1042' }));
  await wait(1500);
  await ev(() => {
    document.getElementById('cp-demo')?.remove();
    const root = document.createElement('div');
    root.id = 'cp-demo';
    root.innerHTML = `
      <style>
        #cp-demo * { box-sizing: border-box; font-family: Inter, -apple-system, 'Helvetica Neue', sans-serif; }
        #cp-card { position: fixed; inset: 0; z-index: 99998; background: #101418; color: #fff; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; opacity: 0; pointer-events: none; transition: opacity .4s; }
        #cp-card.on { opacity: 1; }
        #cp-card h1 { font-size: 40px; font-weight: 700; letter-spacing: -1px; margin: 0; }
        #cp-card p { font-size: 17px; color: #9fb3c8; margin: 0; }
        #cp-card code { font-family: 'SF Mono', Menlo, monospace; font-size: 16px; background: #1d2630; color: #7ee0b5; padding: 7px 14px; border-radius: 8px; margin-top: 12px; }
        #cp-cap { position: fixed; left: 50%; top: 8px; transform: translateX(-50%); z-index: 99997; background: rgba(16,20,24,.95); color: #fff; font-size: 17px; font-weight: 500; padding: 8px 18px; border-radius: 12px; opacity: 0; transition: opacity .3s; white-space: nowrap; box-shadow: 0 6px 24px rgba(0,0,0,.25); }
        #cp-cap.on { opacity: 1; }
        #cp-cur { position: fixed; z-index: 99996; width: 16px; height: 16px; margin: -8px 0 0 -8px; border-radius: 50%; background: rgba(255,120,60,.45); border: 2px solid rgba(255,120,60,.95); left: 520px; top: 330px; transition: left .5s ease, top .5s ease, transform .15s; pointer-events: none; }
        #cp-cur.down { transform: scale(.6); }
        .cp__sidebar-help-btn, .help-btn, .ui__toaster, .ui__notifications { display: none !important; }
        ::-webkit-scrollbar { display: none; }
      </style>
      <div id="cp-card"><h1></h1><p></p><code style="display:none"></code></div>
      <div id="cp-cap"></div><div id="cp-cur"></div>`;
    document.body.appendChild(root);
  });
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
  const point = async (loc) => {
    const b = await loc.boundingBox();
    await ev(([x, y]) => { const c = document.getElementById('cp-cur'); c.style.left = x + 'px'; c.style.top = y + 'px'; }, [b.x + Math.min(b.width / 2, 90), b.y + b.height + 7]);
    await wait(600);
  };
  const press = async () => { await ev(() => document.getElementById('cp-cur').classList.add('down')); await wait(120); await ev(() => document.getElementById('cp-cur').classList.remove('down')); };
  const pill = (item, key) => page.locator('.ls-block', { hasText: item }).first().locator('.bottom-property-pill', { hasText: key }).first();
  const go = async (name) => { await ev((n) => logseq.api.push_state('page', { name: n }), name); await wait(900); };
  const typeRule = async (uuid, text) => {
    await go(RULES);
    const row = page.locator(`.ls-block[blockid="${uuid}"]`).first();
    await point(row); await press();
    await ev((u) => logseq.api.edit_block(u), uuid); await wait(350);
    await page.keyboard.type(text, { delay: 38 });
    await wait(900);
    await page.keyboard.press('Escape');
    await wait(500);
  };
  const frames = [];
  cdp.on('Page.screencastFrame', (f) => { frames.push([f.metadata.timestamp, f.data]); cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); });
  await card('Computed Properties', 'Formulas and rollups for Logseq DB graphs');
  await wait(700);
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 2240, maxHeight: 1260, everyNthFrame: 1 });
  const marks = []; const t0 = Date.now(); const mark = (n) => marks.push([n, ((Date.now() - t0) / 1000).toFixed(1)]);
  try {
    await wait(1700);
    await card(null); await wait(500);
    mark('order'); await cap('An order with three items. No totals yet.');
    await point(pill('Notebook', 'Total')); await wait(1500);
    mark('rule1'); await cap('Write one rule');
    await typeRule(line1, 'Item.Total = Quantity * Unit price');
    await go('Order 1042');
    mark('totals'); await cap('Every item gets its total, stored as a real property');
    await point(pill('Fountain pen', 'Total')); await wait(1900);
    mark('edit'); await cap('Change a number. The result follows.');
    const qty = pill('Notebook', 'Quantity').locator('.ls-number');
    await point(qty); await press(); await qty.click(); await wait(300);
    await page.keyboard.press('Meta+a'); await page.keyboard.type('10', { delay: 140 }); await wait(250);
    await page.keyboard.press('Enter'); await wait(300); await page.keyboard.press('Escape');
    await point(pill('Notebook', 'Total')); await wait(1700);
    R.totals = await q('[:find ?t ?v :where [?b :user.property/total ?e] [?e :logseq.property/value ?v] [?b :block/title ?t]]');
    const line2 = (await ev((rp) => logseq.api.append_block_in_page(rp, ''), rp)).uuid;
    mark('rule2'); await cap('Roll up across linked nodes');
    await typeRule(line2, 'Order.Order total = sum(Item.Total via Order)');
    await go('Order 1042');
    mark('rollup'); await cap('The order adds up its items');
    await point(page.locator('.property-value, .property-value-inner').first()); await wait(2000);
    R.orderTotal = await q('[:find ?v :where [?b :user.property/order-total ?e] [?e :logseq.property/value ?v]]');
    await cap(null);
    mark('end'); await card('Computed Properties', '53 functions · rollups · results stored as real properties', 'Plugins → Marketplace → Computed Properties');
    await wait(900);
    mark('stop');
  } catch (e) { R.error = String(e).slice(0, 400); }
  await cdp.send('Page.stopScreencast');
  await wait(300);
  let list = 'ffconcat version 1.0\n';
  frames.forEach(([ts, data], i) => {
    const name = `f${String(i).padStart(5, '0')}.jpg`;
    fs.writeFileSync(`${dir}/${name}`, Buffer.from(data, 'base64'));
    const next = frames[i + 1]?.[0] ?? ts + 3.2;
    list += `file '${name}'\nduration ${Math.max(0.01, next - ts).toFixed(3)}\n`;
  });
  if (frames.length) list += `file 'f${String(frames.length - 1).padStart(5, '0')}.jpg'\n`;
  fs.writeFileSync(`${dir}/list.txt`, list);
  await ev(() => document.getElementById('cp-demo')?.remove());
  await cdp.send('Emulation.clearDeviceMetricsOverride');
  R.frames = frames.length; R.seconds = frames.length ? +(frames.at(-1)[0] - frames[0][0]).toFixed(1) : 0; R.marks = marks;
  return R;
}
