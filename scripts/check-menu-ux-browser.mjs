const argument = name => process.argv.find(value => value.startsWith(`--${name}=`))?.slice(name.length + 3);
const playwrightPath = argument('playwright');
const browserPath = argument('browser');
if (!playwrightPath || !browserPath) throw new Error('Provide --playwright=/absolute/path/to/playwright/index.mjs and --browser=/absolute/path/to/chromium');
const {chromium, firefox} = await import(pathToFileURL(playwrightPath).href);
import {readFile, mkdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const output=path.resolve(argument('output-dir') || '/tmp/plumepilot-menu-ux-preview');
await mkdir(output,{recursive:true});
const manifest=JSON.parse(await readFile(path.join(root,'manifest.json'),'utf8'));
const base="https://plumepilot-fixture.test/";
const exportProgressOnly = process.argv.includes('--export-progress-only');
const floatingExportRecoveryOnly = process.argv.includes('--floating-export-recovery-only');
const commissionYearOnly = process.argv.includes('--commission-year-only');
const commissionObservationOnly = process.argv.includes('--commission-observation-only');
const commissionIntervalOnly = process.argv.includes('--commission-interval-only');
const useFirefox = (exportProgressOnly || commissionYearOnly) && process.argv.includes('--firefox');
const browser=await (useFirefox ? firefox : chromium).launch({executablePath:browserPath,headless:true,
  ...(useFirefox ? { channel: 'moz-firefox' }
    : exportProgressOnly || commissionYearOnly ? { chromiumSandbox: true } : { args: ['--no-sandbox','--disable-gpu','--disable-dev-shm-usage'] }) });
const errors=[];
const contexts=[];

async function pair(style='standard',size='medium',theme='light',platform='pegaso',reducedMotion='reduce', initialPreferences={}) {
  const courseKey=`${platform}:COURSE`;
  let stored={enabled:true,stopAtTests:false,autoCompleteTests:false,visualStyle:style,menuSize:size,themePreference:theme,
    floatingMenuEnabled:true,autoplayChapterLimitEnabled:false,autoplayChapterLimits:{[courseKey]:3},
    autoplayChapterLimitStatuses:{[courseKey]:{courseCode:'COURSE',platformId:platform,limit:3,maximum:12,completed:0,enabled:false,reached:false}},
    autoplayStopAt70Enabled:false,autoplayStopAt70BypassedCourses:{},commissionCheckEnabled:false, ...initialPreferences};
  const context=await browser.newContext({viewport:{width:1280,height:900},reducedMotion});
  contexts.push(context);
  if (exportProgressOnly || floatingExportRecoveryOnly || commissionYearOnly || commissionObservationOnly || commissionIntervalOnly) {
    context.setDefaultTimeout(10000);
    await context.route(/^https?:\/\//, route => route.abort());
  }
  await context.route(base+'**',async route=>{
    const file=path.join(root,new URL(route.request().url()).pathname);
    const bytes=await readFile(file);
    const types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.png':'image/png','.webp':'image/webp','.mp3':'audio/mpeg','.ttf':'font/ttf'};
    await route.fulfill({body:bytes,contentType:types[path.extname(file)]||'application/octet-stream',headers:{'Access-Control-Allow-Origin':'*'}});
  });
  context.on('page',page=>page.on('pageerror',error=>errors.push(error.stack)));
  await context.route('https://*.multiversity.click/**',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><html><head><meta charset="utf-8"></head><body><h1 style="font:20px system-ui;color:#aaa">Course fixture</h1><div class="flex-wrap bg-platform-light-gray"></div></body></html>'}));
  await context.exposeBinding('__swWrite',async(_,values)=>{
    const changes={};
    for(const [key,value]of Object.entries(values)){changes[key]={oldValue:stored[key],newValue:value};stored[key]=value;}
    if(Object.keys(values).some(key=>key.startsWith('autoplayChapter'))&&!('autoplayChapterLimitStatuses'in values)) {
      const status=stored.autoplayChapterLimitStatuses[courseKey];
      const next={...status,enabled:stored.autoplayChapterLimitEnabled,limit:stored.autoplayChapterLimits[courseKey],...(stored.autoplayChapterLimitSessions?.[courseKey]||{})};
      changes.autoplayChapterLimitStatuses={newValue:{[courseKey]:next}};
      stored.autoplayChapterLimitStatuses={[courseKey]:next};
    }
    for(const page of context.pages())await page.evaluate(changes=>window.__swApply(changes),changes);
  });
  await context.addInitScript(({base,manifest,stored,platform})=>{
    const courseKey=`${platform}:COURSE`;
    window.__swStore=stored;
    window.__commands=[];
    let nextOperationId = 0;
    const changeListeners=[],messageListeners=[];
    window.__swReceive = (message, sender = {}) => new Promise(resolve => {
      const handled = messageListeners.map(listener => listener(message, sender, resolve));
      if (!handled.includes(true)) resolve(null);
    });
    const status=()=>window.__swStore.autoplayChapterLimitStatuses?.[courseKey];
    const progress=()=>({courseCode:'COURSE',platformId:platform,available:true,percent:43});
    window.__swApply=changes=>{
      for(const[key,change]of Object.entries(changes))window.__swStore[key]=change.newValue;
      for(const fn of changeListeners)fn(changes,'local');
      if(changes.autoplayChapterLimitStatuses) window.postMessage({type:'PEGASO_CHAPTER_LIMIT_STATUS',status:status()},'*');
    };
    const local={
      get(keys,cb){
        const read = window.__swRead().then(values => {
          window.__swStore = values;
          const result = typeof keys==='object'&&!Array.isArray(keys) ? {...keys} : {};
          for (const key of (typeof keys==='string' ? [keys] : Array.isArray(keys) ? keys : Object.keys(keys||values))) {
            if (key in values) result[key]=values[key];
          }
          return result;
        });
        if (cb) read.then(cb); else return read;
      },
      set(values,cb){return window.__swWrite(values).then(()=>cb?.());},
      remove(keys,cb){return window.__swWrite(Object.fromEntries((Array.isArray(keys)?keys:[keys]).map(key=>[key,null]))).then(()=>cb?.());},
    };
    const response=message=>{
      window.__commands.push(message);
      if (message.type === 'PEGASO_ACQUIRE_OPERATION') {
        if (window.__rejectOperation) return {accepted:false, reason:'Fixture rejection'};
        return {accepted:true, operation:{id:`fixture-${++nextOperationId}`, kind:message.kind, phase:'running'}};
      }
      if (message.type === 'PEGASO_START_EXPORT' && window.__rejectExport)
        return { accepted: false };
      if(message.type==='PEGASO_GET_OPERATION')return {accepted:true,operation:window.__swStore.pegasoActiveOperation||null};
      if(message.type==='PEGASO_CHAPTER_LIMIT_STATUS_REQUEST')return {accepted:true,status:status()};
      if(message.type==='PEGASO_COURSE_PROGRESS_STATUS_REQUEST')return {accepted:true,status:progress()};
      if (message.type === 'PEGASO_COMMISSION_OBSERVATION_GET') {
        if (window.__rejectNextObservation) {
          window.__rejectNextObservation = false;
          window.__observationRejected = true;
          return { accepted: false };
        }
        return {
          accepted: true, commissionUnseenExamIds: window.__swStore.commissionUnseenExamIds ?? [],
          commissionExamsCapturedAt: window.__swStore.commissionExamsCapturedAt,
          commissionExams: window.__swStore.commissionExams ?? [{ exam_id: 1, title_exam: 'Fixture exam',
            result: 'caricato-promosso', date_exam: '2026-03-04' }],
        };
      }
      if(message.type==='STUDYWING_SOUND_PREVIEW') return {accepted:true,played:true};
      if(message.type==='STUDYWING_ACHIEVEMENT_CLAIM')return {accepted:false,reason:'fixture'};
      return {accepted:true};
    };
    window.chrome={storage:{local,onChanged:{addListener:fn=>changeListeners.push(fn)}},runtime:{
      id: 'fixture', getURL:pathname=>base+pathname,getManifest:()=>manifest,
      onMessage:{addListener:fn=>messageListeners.push(fn)},
      sendMessage(message,cb){const value=response(message);if(cb)queueMicrotask(()=>cb(value));else return Promise.resolve(value);},
    },tabs:{query(_options,cb){
      const tabs=[{id:1,windowId:1,incognito:false,url:`https://lms.${platform}.multiversity.click/videolezioni/COURSE`}];
      if(cb)queueMicrotask(()=>cb(tabs));else return Promise.resolve(tabs);
    },
      sendMessage(_id,message,options,cb){if(typeof options==='function')cb=options;queueMicrotask(()=>cb?.(response(message)));},create(){}},windows:{create(){}}};
    window.addEventListener('message',event=>{
      if(event.source!==window)return;
      if (event.data?.type === 'PEGASO_OBJECTIVES_COMMAND') window.__commands.push(event.data);
      if(event.data?.type==='PEGASO_CHAPTER_LIMIT_STATUS_REQUEST')window.postMessage({type:'PEGASO_CHAPTER_LIMIT_STATUS',status:status()},'*');
      if(event.data?.type==='PEGASO_COURSE_PROGRESS_STATUS_REQUEST')window.postMessage({type:'PEGASO_COURSE_PROGRESS_STATUS',status:progress()},'*');
    });
    // Test-only access: production uses a closed shadow root.
    const attach=Element.prototype.attachShadow;
    Element.prototype.attachShadow=function(options){return attach.call(this,{...options,mode:'open'});};
  },{base,manifest,stored,platform});
  await context.exposeBinding('__swRead', () => stored);
  const popup=await context.newPage();await popup.setViewportSize({width:500,height:600});await popup.goto(base+'popup.html');
  const floating=await context.newPage();await floating.goto(`https://lms.${platform}.multiversity.click/videolezioni/COURSE`);
  const isolatedScripts = manifest.content_scripts.find(entry => entry.js.includes('floating-menu.js')).js;
  for (const script of isolatedScripts) await floating.addScriptTag({url:base+script});
  await floating.locator('#studywing-floating-menu-host .launcher').click();
  await popup.locator('#courseProgressValue').filter({hasText:'43%'}).waitFor();
  await floating.locator('[data-role="course-progress-value"]').filter({hasText:'43%'}).waitFor();
  await popup.evaluate(()=>document.fonts.ready);
  if(style==='gaming')await floating.waitForFunction(()=>[...document.fonts].some(font=>
    font.family==='Pixelify Sans'&&font.status==='loaded'));
  await floating.evaluate(()=>document.fonts.ready);
  let operationRevision = 0;
  async function set(values) {
    // Model the background response plus its invalidation signal. Menus no
    // longer take operation authority from a storage value.
    if (Object.hasOwn(values, 'pegasoActiveOperation') && !Object.hasOwn(values, 'pegasoOperationChanged')) {
      values = { ...values, pegasoOperationChanged: ++operationRevision };
    }
    await popup.evaluate(values => chrome.storage.local.set(values), values);
  }
  return { popup, floating, context, set };
}

async function checkPresentation(page, scope, style, size) {
  const copy={small:11,medium:12,large:13}[size];
  const action={small:13,medium:14,large:15}[size];
  const result=await page.locator(scope).evaluate(root=>{
    const styles=selector=>[...root.querySelectorAll(selector)].map(element=>{
      const css=getComputedStyle(element);
      return {label:element.getAttribute('aria-label')||element.textContent.trim()||element.name,
        size:parseFloat(css.fontSize),font:css.fontFamily,accent:css.accentColor};
    });
    return {
      inputs:styles('input[type="checkbox"],input[type="radio"]'),
      actions:styles('.ux-primary,.ux-navigation,.ux-back,.secondary-button,.action,.bookmark-action,.data-button'),
      headings:styles('.ux-heading,.ux-detail-title,.ux-completion > summary,.course-progress-heading > span'),
      settings:styles('.ux-setting-title,.chapter-limit-row,.chapter-limit-controls > span,.preference-group-heading,.preference-subsection-summary,.toggle-row > span,.test-choice-list label'),
    };
  });
  assert.equal(new Set(result.inputs.map(input=>input.accent)).size,1,'all checkboxes/radios share the theme accent');
  assert.notEqual(result.inputs[0].accent,'auto','native blue must not leak into any preference');
  for(const [role,expected]of [['actions',action],['headings',action],['settings',copy]])
    for(const item of result[role]) {
      assert.equal(item.size,expected,`${style}/${size}/${role}: ${item.label}`);
      assert.equal(item.font.includes('Pixelify Sans'),style==='gaming',`${role}: ${item.label} uses the selected style`);
    }
  const incomplete=page.locator('[data-action="find-first-incomplete"],#findFirstIncomplete');
  assert.equal(await incomplete.evaluate(e=>getComputedStyle(e).borderRadius),style==='gaming'?'0px':'7px');
  if(style==='gaming')assert.equal(await page.evaluate(()=>[...document.fonts].some(font=>
    font.family==='Pixelify Sans'&&font.status==='loaded')),true,'Gaming uses the loaded font, not only a declared family');
}

async function checkExpansionScroll(page, scope, completion) {
  const summary=page.locator(completion+' > summary');
  await summary.scrollIntoViewIfNeeded();
  const before=await page.locator(scope).evaluate(root=>{
    const scroll=root.closest('.panel')?.querySelector('.body')||document.scrollingElement;
    return scroll.scrollTop;
  });
  await summary.click();
  await page.waitForTimeout(150); // Allow native disclosure, layout and reduced-motion scrolling to settle.
  const after=await page.locator(scope).evaluate((root,selector)=>{
    const scroll=root.closest('.panel')?.querySelector('.body')||document.scrollingElement;
    const rect=root.querySelector(selector).getBoundingClientRect();
    const viewport=scroll===document.scrollingElement?{bottom:innerHeight}:scroll.getBoundingClientRect();
    return {top:scroll.scrollTop,bottom:rect.bottom,viewportBottom:viewport.bottom,pageScroll:window.scrollY};
  },completion);
  assert.ok(after.top>before,'opening a submenu at the bottom scrolls to reveal its content');
  assert.ok(after.bottom<=after.viewportBottom+1,'short expanded section is fully visible');
  if(scope==='#studywing-panel')assert.equal(after.pageScroll,0,'floating expansion must not scroll the LMS page');
  const closingTop=after.top;
  await summary.click();
  await page.waitForTimeout(80);
  // Shrinking content may clamp scrollTop naturally; it must never scroll further down.
  const closedTop=await page.locator(scope).evaluate(root=>(root.closest('.panel')?.querySelector('.body')||document.scrollingElement).scrollTop);
  assert.ok(closedTop<=closingTop,'closing does not trigger expansion scrolling');
}

async function capturePopup(page, filename) {
  const viewport=page.viewportSize();
  // Capture the whole document without the viewport's fixed Gaming frame cutting
  // across an element screenshot that extends beyond the original viewport.
  const height=await page.locator('.container').evaluate(e=>Math.ceil(e.scrollHeight)+10);
  await page.setViewportSize({...viewport,height});
  await page.evaluate(()=>document.scrollingElement.scrollTop=0);
  await page.locator('.container').screenshot({path:filename});
  await page.setViewportSize(viewport);
}

async function checkActionAnimation() {
  const { popup, floating, context, set } = await pair('gaming', 'medium', 'light', 'pegaso', 'no-preference');
  const failures = [];
  for (const [page, selector] of [[popup, '#completeObjectives'], [floating, '[data-action="objectives"]']]) {
    await page.bringToFront();
    const group = page.locator('[data-menu-group="completion"]');
    await group.evaluate(group => { group.parentElement.open = true; });
    const button = page.locator(selector);
    const sprite = button.locator('.objectives-sprite');
    await sprite.evaluate(sprite => {
      window.__sprite = sprite;
      window.__spriteEvents = [];
      window.__layoutMoves = 0;
      const observer = new MutationObserver(records => { window.__layoutMoves += records.length; });
      observer.observe(sprite.closest('[data-menu-item]').parentElement, { childList: true });
      for (const type of ['animationstart', 'animationend', 'animationcancel']) {
        sprite.addEventListener(type, event => {
          if (event.animationName === 'objectives-arrow') window.__spriteEvents.push(type);
        });
      }
    });
    const events = () => page.evaluate(() => window.__spriteEvents);
    const settle = () => page.evaluate(() => new Promise(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const checkNoAction = async expected => {
      await settle();
      assert.deepEqual(await events(), expected, selector);
      assert.equal(await sprite.evaluate(node => node.classList.contains('is-playing')), false);
    };
    const start = async () => {
      await page.evaluate(() => { window.__commands.length = 0; });
      await button.click();
      const command = await page.waitForFunction(() => window.__commands.find(message =>
        message.type === 'PEGASO_OBJECTIVES_COMMAND' && message.action === 'start'));
      const { operationId: id } = await command.jsonValue();
      const operation = { id, kind: 'objectives', phase: 'running', message: 'Acquired' };
      await set({ pegasoActiveOperation: operation });
      return operation;
    };
    const confirm = operation => set({ pegasoActiveOperation: { ...operation, message: 'Started' } });

    const operation = await start();
    await set({ pegasoActiveOperation: operation });
    await checkNoAction([]);
    await confirm(operation);
    await page.waitForFunction(() => window.__spriteEvents.includes('animationstart'));
    await button.focus();
    await sprite.evaluate(sprite => {
      window.__initialAnimation = sprite.getAnimations().find(animation => animation.animationName === 'objectives-arrow');
      window.__initialAnimation.pause();
      window.__layoutMoves = 0;
    });
    await set({ pegasoActiveOperation: { ...operation, message: 'Objective 2' } });
    await set({ pegasoActiveOperation: { ...operation, message: 'Objective 2' } });
    const afterProgress = await sprite.evaluate(sprite => ({
      sameSprite: sprite === window.__sprite,
      sameAnimation: sprite.getAnimations().includes(window.__initialAnimation),
      focused: sprite.closest('button') === sprite.getRootNode().activeElement,
      layoutMoves: window.__layoutMoves,
    }));
    if (!afterProgress.sameSprite || !afterProgress.sameAnimation || !afterProgress.focused || afterProgress.layoutMoves) {
      failures.push({ selector, afterProgress });
      await set({ pegasoActiveOperation: null });
      continue;
    }
    await page.evaluate(() => window.__initialAnimation.play());
    await page.waitForFunction(() => window.__spriteEvents.includes('animationend'));
    await set({ pegasoActiveOperation: { ...operation, message: 'Objective 3' } });
    await set({ pegasoActiveOperation: null });
    const completed = ['animationstart', 'animationend'];
    await checkNoAction(completed);

    const rejected = await start();
    await set({ pegasoActiveOperation: null });
    await checkNoAction(completed);
    assert.notEqual(rejected.id, operation.id);
    await page.evaluate(() => { window.__commands.length = 0; window.__rejectOperation = true; });
    await button.click();
    await page.waitForFunction(() => window.__commands.some(message => message.type === 'PEGASO_ACQUIRE_OPERATION'));
    await button.waitFor({ state: 'visible' });
    assert.equal(await button.isEnabled(), true);
    await checkNoAction(completed);
    await page.evaluate(() => { window.__rejectOperation = false; });

    const subsequent = await start();
    await confirm(subsequent);
    await page.waitForFunction(() => window.__spriteEvents.filter(type => type === 'animationstart').length === 2);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForFunction(() => window.__spriteEvents.includes('animationcancel'));
    await set({ pegasoActiveOperation: null });
    const interrupted = [...completed, 'animationstart', 'animationcancel'];
    const reduced = await start();
    await confirm(reduced);
    await checkNoAction(interrupted);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await set({ pegasoActiveOperation: { ...reduced, phase: 'stopping' } });
    await set({ pegasoActiveOperation: null });
    await checkNoAction(interrupted);

    const turbo = group.locator('[data-menu-item="complete-tests"] button').first();
    await turbo.focus();
    const hiddenLayout = { version: 1, items: [
      { id: 'complete-objectives', visible: false }, { id: 'complete-tests', visible: true },
    ] };
    await set({ floatingMenuLayout: hiddenLayout });
    assert.deepEqual(await group.locator('[data-menu-item]').evaluateAll(nodes => nodes.map(node => node.dataset.menuItem)),
      ['complete-objectives', 'complete-tests']);
    assert.equal(await turbo.evaluate(node => node.getRootNode().activeElement === node), true);
    assert.equal(await button.isVisible(), false);
    await set({ pegasoActiveOperation: { ...operation, id: 'other-menu', message: 'Already running' } });
    assert.equal(await button.isVisible(), true);
    assert.equal(await button.isEnabled(), true);
    await button.click();
    await page.waitForFunction(() => window.__commands.some(message =>
      message.type === 'PEGASO_OBJECTIVES_COMMAND' && message.action === 'stop'));
    await set({ pegasoActiveOperation: null, floatingMenuLayout: null });
    await checkNoAction(interrupted);
    await page.mouse.move(0, 0);
  }
  await context.close();
  assert.deepEqual(failures, [], 'progress must preserve the animation and focus in both menus');
  assert.deepEqual(errors, []);
  console.log('PASS: both menus preserve sprite animation and focus across progress, replay only on subsequent accepted starts, and support cancellation, rejection and reduced motion');
}

async function checkMenuUx() {
  const {popup,floating,set}=await pair();
  assert.deepEqual(await popup.locator('[role="tab"]:visible').evaluateAll(e=>e.map(x=>x.innerText)),['Corso','Esami','Preferenze']);
  assert.deepEqual((await floating.locator('.menu-tab:visible').evaluateAll(e=>e.map(x=>x.innerText))).map(s=>s.trim()),['Corso','Esami','Preferenze']);
  await popup.locator('#findFirstIncomplete').waitFor({state:'visible'});
  assert.equal(await popup.locator('#findFirstIncomplete').isEnabled(),true);
  assert.equal(await floating.locator('[data-action="find-first-incomplete"]').isEnabled(),true);
  const newIds=await popup.locator('[id]').evaluateAll(elements=>elements.map(e=>e.id));
  assert.equal(new Set(newIds).size,newIds.length,'popup IDs unique');
  for(const [page,open,detail,back]of [[popup,'#openAutoplaySettings','#autoplaySettingsView','[data-ux-back]'],[floating,'[data-action="toggle-autoplay-options"]','#studywing-autoplay-options','[data-ux-back]']]) {
    await page.locator(open).click();
    assert.equal(await page.locator(detail).isVisible(),true);
    assert.equal(await page.locator('[data-ux-home]').isVisible(),false);
    assert.equal(await page.locator('[data-ux-detail-title]').evaluate(e=>e===e.getRootNode().activeElement),true);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator(detail).isVisible(),false);
    assert.equal(await page.locator(open).evaluate(e=>e===e.getRootNode().activeElement),true);
    await page.locator(open).click();await page.locator(back).click();
  }
  await capturePopup(popup,output+'/popup-standard.png');
  await floating.locator('.panel').screenshot({path:output+'/floating-standard.png'});
  await set({enabled:false});
  assert.equal(await popup.locator('#findFirstIncomplete').isDisabled(),true);
  assert.equal(await floating.locator('[data-action="find-first-incomplete"]').isDisabled(),true);
  await popup.locator('#openAutoplaySettings').click();
  await popup.locator('#autoplaySkipCompletedVideos').check();
  assert.equal(await floating.locator('[data-setting="autoplay-skip-completed-videos"]').isChecked(),true);
  assert.equal(await popup.locator('#autoplaySkipCompletedVideos').isEnabled(),true);
  await set({stopAtTests:true,autoCompleteTests:false,autoplayChapterLimitEnabled:true,autoplayStopAt70Enabled:true});
  assert.equal(await popup.locator('#testBehaviorOverride').isVisible(),true);
  assert.match(await popup.locator('#autoplayOptionsSummary').textContent(),/Test ignorati.*Stop al 70%.*3 capitoli/);
  assert.equal(await popup.locator('#autoplayOptionsSummary').textContent(),await floating.locator('[data-role="autoplay-options-summary"]').textContent());
  assert.equal(await popup.locator('input[name="testBehavior"][value="stop"]').isDisabled(),true);
  assert.equal(await popup.locator('input[name="testBehavior"][value="stop"]').isChecked(),true);
  await popup.screenshot({path:output+'/popup-settings.png'});
  await floating.locator('[data-action="toggle-autoplay-options"]').click();
  await floating.locator('.panel').screenshot({path:output+'/floating-settings.png'});
  await floating.locator('[data-ux-back]').click();
  await popup.locator('[data-ux-back]').click();
  const custom={version:1,items:[{id:'complete-tests',visible:false},{id:'complete-objectives',visible:false},{id:'test-collection',visible:false},{id:'study-materials',visible:false}]};
  await set({floatingMenuLayout:custom,pegasoActiveOperation:{id:'fixture-operation',kind:'turbo',phase:'running',message:'Test in corso'}});
  assert.equal(await popup.locator('#turboTests').isVisible(),true);
  assert.equal(await floating.locator('[data-action="turbo"]').isVisible(),true);
  await popup.locator('#examsTab').click();await popup.locator('#activeOperationBanner').click();
  assert.equal(await popup.locator('#turboTests').isVisible(),true);
  await floating.locator('[data-tab="preferences"]').click();await floating.locator('[data-role="active-operation-banner"]').click();
  assert.equal(await floating.locator('[data-action="turbo"]').isVisible(),true);
  assert.equal(await popup.locator('#turboTests').textContent().then(s=>s.trim()),'Interrompi i test automatici');
  await set({pegasoActiveOperation:null});
  assert.equal(await popup.locator('#courseCompletion').isVisible(),false);
  assert.equal(await floating.locator('[data-role="course-completion"]').isVisible(),false);
  await set({floatingMenuLayout:{version:1,items:[{id:'study-materials',visible:true},{id:'test-collection',visible:true},{id:'complete-tests',visible:true},{id:'complete-objectives',visible:true}]}});
  await popup.locator('#preferencesTab').click();
  await popup.locator('#interfaceSectionTitle').click();
  await popup.locator('.ux-layout-settings > summary').click();
  await popup.locator('#floatingMenuLayoutList [data-layout-item="study-materials"] input').uncheck();
  assert.equal(await floating.locator('[data-menu-item="study-materials"]').evaluate(e=>e.hidden),true);
  await popup.locator('#floatingMenuLayoutList [data-layout-item="study-materials"] input').check();
  await popup.locator('#floatingMenuLayoutList [data-layout-item="study-materials"] [data-direction="down"]').click();
  assert.equal(await popup.evaluate(()=>document.activeElement.closest('[data-layout-item]')?.dataset.layoutItem), 'study-materials', 'reordering retains keyboard focus');
  assert.deepEqual(await popup.locator('[data-menu-group="materials"] > [data-menu-item]').evaluateAll(e=>e.map(x=>x.dataset.menuItem)),['test-collection','study-materials']);
  assert.deepEqual(await floating.locator('[data-menu-group="materials"] > [data-menu-item]').evaluateAll(e=>e.map(x=>x.dataset.menuItem)),['test-collection','study-materials']);
  await floating.locator('[data-tab="preferences"]').click();
  await floating.locator('#studywing-interface-preferences-heading').click();
  await floating.locator('.ux-layout-settings > summary').click();
  await floating.locator('[data-action="reset-menu-layout"]').click();
  await popup.locator('#courseTab').click();
  assert.equal(await popup.locator('[data-menu-item="study-materials"]').isVisible(),true);
  console.log('PASS: common navigation, Back/Escape/focus, paused configuration, synchronized settings/layout and accessible active cancellation');
  // Theme/style/size matrix: verify actual layout rather than screenshot alone.
  for(const style of ['standard','gaming'])for(const size of ['small','medium','large'])for(const theme of ['light','dark']) {
    const pairPages=await pair(style,size,theme);
    for(const page of [pairPages.popup,pairPages.floating]) {
      const scope=page===pairPages.popup?'.container':'#studywing-panel';
      await checkPresentation(page,scope,style,size);
      const overflow=await page.locator(scope).evaluate(root=>[...root.querySelectorAll('button,input,summary,h2,.ux-format,.ux-summary')].filter(e=>e.getClientRects().length).filter(e=>e.scrollWidth>e.clientWidth+2 && !['INPUT'].includes(e.tagName)).map(e=>[e.tagName,e.textContent.trim(),e.scrollWidth,e.clientWidth]));
      assert.deepEqual(overflow,[],`${style}/${size}/${theme}: controls must not clip`);
      await page.locator('[data-ux-open]').click();
      assert.equal(await page.locator('[data-ux-detail]').isVisible(),true);
      await page.locator('[data-ux-back]').click();
      await checkExpansionScroll(page,scope,page===pairPages.popup?'#courseCompletion':'[data-role="course-completion"]');
    }
    if(size==='medium'&&theme==='dark') {
      for(const page of [pairPages.popup,pairPages.floating])await page.locator(page===pairPages.popup?'.container':'#studywing-panel').evaluate(root=>{
        (root.closest('.panel')?.querySelector('.body')||document.scrollingElement).scrollTop=0;
      });
      await capturePopup(pairPages.popup,output+`/popup-${style}-dark.png`);
      await pairPages.floating.locator('.panel').screenshot({path:output+`/floating-${style}-dark.png`});
    }
    await pairPages.context.close();
  }
  for(const platform of ['mercatorum','utsr']) {
    const p=await pair('standard','medium','light',platform);
    assert.equal(await p.floating.locator('[data-action="find-first-incomplete"]').isEnabled(),true);
    await p.context.close();
  }
  const expanded=await pair('gaming','small','dark');
  await expanded.popup.setViewportSize({width:360,height:440});
  await expanded.floating.setViewportSize({width:900,height:560});
  for(const page of [expanded.popup,expanded.floating]) {
    const popup=page===expanded.popup;
    await page.locator(popup?'#preferencesTab':'[data-tab="preferences"]').click();
    const summary=page.locator(popup?'#interfaceSectionTitle':'#studywing-interface-preferences-heading');
    await summary.click();
    await page.waitForTimeout(100);
    const nested=page.locator('.ux-layout-settings > summary');
    await nested.scrollIntoViewIfNeeded();
    await nested.focus();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(100);
    const position=await nested.evaluate(e=>{
      const scroll=e.getRootNode().querySelector('.body');
      const viewport=scroll?scroll.getBoundingClientRect():{top:document.querySelector('.popup-sticky-header').getBoundingClientRect().bottom,bottom:innerHeight};
      const rect=e.getBoundingClientRect();
      return {top:rect.top,bottom:rect.bottom,viewportTop:viewport.top,viewportBottom:viewport.bottom};
    });
    assert.ok(position.top>=position.viewportTop-1&&position.bottom<position.viewportBottom,'keyboard opening keeps the nested section opener visible');
  }
  await expanded.popup.locator('#courseTab').click();
  await expanded.popup.emulateMedia({reducedMotion:'no-preference'});
  const info=expanded.popup.locator('[aria-controls="materialsInfo"]');
  await info.scrollIntoViewIfNeeded();
  await info.click();
  await expanded.popup.waitForFunction(()=>{
    const panel=document.getElementById('materialsInfo');
    return !panel.hidden&&!panel.classList.contains('is-expanding')&&panel.getBoundingClientRect().bottom<=innerHeight+1;
  });
  assert.equal(await info.evaluate(e=>e===document.activeElement),true,'help scrolling retains focus on the opener');
  await expanded.set({commissionCheckEnabled:true});
  await expanded.floating.locator('[data-tab="exams"]').click();
  const gap=await expanded.floating.locator('[data-action="clear-commission-data"]').evaluate(button=>
    button.getBoundingClientRect().top-button.getRootNode().querySelector('.commission-note').getBoundingClientRect().bottom);
  assert.ok(gap>=12,'exam data button has space above it');
  await expanded.floating.locator('.panel').screenshot({path:output+'/floating-exams-gaming.png'});
  await expanded.context.close();
  assert.deepEqual(errors,[],'no runtime exceptions');
  console.log('PASS: 12 theme/style/size combinations, matching typography and checkbox accents, expansion scrolling, all three platform fixtures, no runtime errors');
}

async function checkChristmasThemes() {
  const progressOverlay = '#studywing-course-progress-overlay-host';
  const host = '#studywing-floating-menu-host';
  const sizeCases = ['small', 'medium', 'large'];
  const appearances = ['light', 'dark'];
  const luminance = (hex) => {
    const [r, g, b] = hex.slice(1).match(/../g).map(pair => {
      const value = Number.parseInt(pair, 16) / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  async function preferences(page, floating) {
    await page.locator(floating ? '[data-tab="preferences"]' : '#preferencesTab').click();
    const interfaceHeading = page.locator(floating ? '#studywing-interface-preferences-heading' : '#interfaceSectionTitle');
    if (!(await interfaceHeading.evaluate(node => node.parentElement.open))) await interfaceHeading.click();
    return page.locator('.christmas-choice input');
  }
  async function checkPalette(root, appearance) {
    const expected = appearance === 'light' ? '#f4f1e8' : '#142d25';
    const colors = await root.evaluate(node => {
      const css = (node.shadowRoot || document).querySelector('style[data-role="shared-menu-styles"]');
      const style = getComputedStyle(node);
      return {
        canvas: style.getPropertyValue('--xmas-canvas').trim(),
        loaded: !node.shadowRoot || Boolean(css?.textContent.includes('--xmas-canvas')),
        pairs: [
          ['ink', 'panel'], ['muted', 'elevated'], ['heading', 'panel'], ['error', 'error-bg'],
          ['success', 'success-bg'], ['warning', 'warning-bg'], ['disabled', 'disabled-bg'],
          ['key', 'panel'],
        ].map(pair => pair.map(value => style.getPropertyValue('--xmas-' + value).trim())),
        button: style.getPropertyValue('--xmas-button-end').trim(),
      };
    });
    assert.equal(colors.canvas, expected);
    assert.equal(colors.loaded, true);
    for (const [first, second] of [...colors.pairs, ['#ffffff', colors.button]]) {
      const values = [luminance(first), luminance(second)].sort((a, b) => b - a);
      assert.ok((values[0] + 0.05) / (values[1] + 0.05) >= 4.5, `${first} / ${second} contrast`);
    }
  }
  for (const size of sizeCases) for (const appearance of appearances) {
    const lang = size === 'medium' ? (appearance === 'light' ? 'it' : 'en') : (appearance === 'light' ? 'en' : 'it');
    const state = { totalExp: 180, claimedAchievementIds: ['complete-lesson'] };
    const cosmetics = { barStyle: 'parchment', launcherStyle: 'parchment' };
    const { popup, floating, context, set } = await pair('standard', size, appearance, 'pegaso', 'reduce', {
      plumePilotLanguage: lang, studywingAchievements: state, gamingCosmetics: cosmetics,
      courseProgressOverlayEnabled: true, courseProgressThresholdEnabled: true,
    });
    const mainRoot = popup.locator('html');
    const floatingRoot = floating.locator(host);
    const popupChoice = await preferences(popup, false);
    const floatingChoice = await preferences(floating, true);
    const source = appearance === 'light' ? popup : floating;
    await (appearance === 'light' ? popupChoice : floatingChoice).check();
    for (const root of [mainRoot, floatingRoot, floating.locator(progressOverlay)]) {
      assert.equal(await root.getAttribute('data-extension-theme'), 'christmas');
      assert.equal(await root.getAttribute('data-visual-style'), 'standard');
      await checkPalette(root, appearance);
    }
    for (const [page, neighbors] of [[popup, ['h1', '#status']], [floating, ['.identity', '.close']]]) {
      const tree = page.locator('.christmas-header-tree');
      assert.equal(await tree.getAttribute('aria-hidden'), 'true');
      const visual = await tree.evaluate(async (node, neighbors) => {
        const bounds = node.getBoundingClientRect();
        const style = getComputedStyle(node);
        const image = new Image();
        image.src = node.src || style.backgroundImage.match(/^url\("(.+)"\)$/)?.[1];
        await image.decode();
        const [left, right] = neighbors.map(selector => node.closest('.brand-header, .header').querySelector(selector).getBoundingClientRect());
        return { width: bounds.width, height: bounds.height, source: new URL(image.src).pathname,
          size: [image.naturalWidth, image.naturalHeight], clear: left.right <= bounds.left && bounds.right <= right.left };
      }, neighbors);
      assert.ok(visual.width > 0 && visual.width <= 32);
      assert.equal(visual.height, page === popup ? 22 : 32);
      assert.equal(visual.source, '/assets/christmas/header-tree.png');
      assert.deepEqual(visual.size, [32, 32]);
      assert.equal(visual.clear, true);
    }
    for (const [page, selector] of [[popup, '.brand-logo-gaming'], [floating, '.header-logo-gaming'], [floating, '.launcher-mascot']]) {
      const mascot = await page.locator(selector).evaluate(async node => {
        const style = getComputedStyle(node);
        const src = style.backgroundImage.match(/^url\("(.+)"\)$/)?.[1];
        const image = new Image();
        image.src = src;
        await image.decode();
        return { url: new URL(image.src).pathname, width: image.naturalWidth, height: image.naturalHeight,
          size: style.backgroundSize, rendering: style.imageRendering };
      });
      assert.deepEqual(mascot, { url: `/assets/christmas/mascot-logo-christmas-${appearance}.webp`,
        width: 32, height: 32, size: '32px 32px', rendering: 'pixelated' });
    }
    for (const choice of [popupChoice, floatingChoice]) {
      assert.equal(await choice.isChecked(), true);
      assert.match(await choice.locator('..').innerText(), lang === 'en' ? /Christmas\s+A touch of Christmas/ : /Natale\s+Un tocco natalizio/);
    }
    assert.deepEqual(await source.evaluate(() => window.__swStore.studywingAchievements), state);
    assert.deepEqual(await source.evaluate(() => window.__swStore.gamingCosmetics), cosmetics);
    assert.equal(await floating.evaluate(() => document.documentElement.hasAttribute('data-extension-theme')), false);
    assert.equal(await floating.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgba(0, 0, 0, 0)');
    assert.equal(await floating.locator('.launcher').evaluate(node => getComputedStyle(node).transitionDuration), '0s');

    const name = `${appearance}-${size}-${lang}`;
    if (size === 'medium') {
      await capturePopup(popup, `${output}/preferences-main-${name}.png`);
      await floatingChoice.scrollIntoViewIfNeeded();
      await floating.locator('.panel').screenshot({ path: `${output}/preferences-floating-${name}.png` });
      await floating.locator('.launcher').screenshot({ path: `${output}/launcher-${name}.png` });
      await popup.bringToFront();
      await popup.keyboard.press('Tab');
      await popupChoice.focus();
      const focus = await popupChoice.evaluate(input => getComputedStyle(input).outlineStyle);
      assert.equal(focus, 'solid');
    }
    await popup.locator('#courseTab').click();
    await floating.locator('[data-tab="course"]').click();
    for (const [page, selector] of [[popup, '#courseCompletion'], [floating, '[data-role="course-completion"]']]) {
      await page.locator(selector).evaluate(node => { node.open = true; });
      const clipped = await page.locator(page === popup ? '.container' : '.panel').evaluate(root =>
        [...root.querySelectorAll('button, summary, h2, .ux-format')].filter(node => node.getClientRects().length &&
          node.scrollWidth > node.clientWidth + 2).map(node => node.textContent.trim()));
      assert.deepEqual(clipped, [], `${name} controls and titles fit`);
    }
    await capturePopup(popup, `${output}/main-${name}.png`);
    await floating.locator('.panel').screenshot({ path: `${output}/floating-${name}.png` });

    if (size === 'medium' && appearance === 'dark') {
      await popup.locator('#preferencesTab').click();
      await popup.locator('.about-link').click();
      await popup.locator('#openWhatsNewFromAbout').click();
      await popup.locator('.whats-new-dialog').screenshot({ path: `${output}/news-main-${name}.png` });
      await floating.locator('[data-tab="preferences"]').click();
      await floating.locator('[data-action="toggle-project-info"]').click();
      await floating.locator('.project-news > summary').click();
      await floating.locator('.project-news > summary').scrollIntoViewIfNeeded();
      await floating.locator('.panel').screenshot({ path: `${output}/news-floating-${name}.png` });
      await popup.reload();
      await popup.waitForFunction(() => document.documentElement.dataset.extensionTheme === 'christmas');
      assert.equal(await mainRoot.getAttribute('data-extension-theme'), 'christmas');
      const game = await context.newPage();
      await game.goto(base + 'pausa/index.html');
      await game.waitForFunction(() => document.documentElement.dataset.extensionTheme === 'christmas' &&
        document.documentElement.dataset.theme === 'dark');
      await game.getByRole('button', { name: 'Start', exact: true }).click();
      assert.equal(await game.locator('#overlay').isHidden(), true);
      await preferences(popup, false);
      await popup.locator('input[name="themePreference"][value="system"]').check();
      for (const [page, selector, attribute] of [[popup, 'html', 'data-studywing-theme'],
        [floating, host, 'data-studywing-theme'], [game, 'html', 'data-theme']]) {
        for (const colorScheme of ['dark', 'light']) {
          await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
          await page.locator(`${selector}[${attribute}="${colorScheme}"]`).waitFor({ state: 'attached' });
        }
      }
      assert.equal(await game.locator('#overlay').isHidden(), true);
      await popup.locator('input[name="visualStyle"][value="gaming"]').check();
      assert.equal(await floatingRoot.getAttribute('data-visual-style'), 'gaming');
      for (const page of [popup, floating]) assert.equal(await page.locator('.christmas-header-tree').isHidden(), true);
      assert.equal(await floatingRoot.getAttribute('data-bar-style'), 'parchment');
      await preferences(floating, true);
      await floatingChoice.check();
      assert.equal(await mainRoot.getAttribute('data-visual-style'), 'standard');
      assert.equal(await popup.evaluate(() => window.__swStore.visualStyle), 'gaming');
      await set({ extensionTheme: 'invalid' });
      assert.equal(await mainRoot.getAttribute('data-extension-theme'), 'gaming');
      await floating.locator('input[name="studywing-visual-style"][value="standard"]').check();
      assert.equal(await mainRoot.getAttribute('data-extension-theme'), 'standard');
      for (const page of [popup, floating]) assert.equal(await page.locator(".christmas-header-tree").isHidden(), true);
      assert.equal(await popup.evaluate(() => window.__swStore.extensionTheme), null);
      assert.deepEqual(await popup.evaluate(() => window.__swStore.studywingAchievements), state);
      assert.deepEqual(await popup.evaluate(() => window.__swStore.gamingCosmetics), cosmetics);
    }
    await context.close();
  }
  assert.deepEqual(errors, [], 'no runtime exceptions');
  console.log('PASS: Christmas light/dark, three sizes, IT/EN, contrast, synchronized selection, system appearance, fallback, and preserved Gaming data');
}

async function checkChristmasPolish() {
  for (const size of ['small', 'medium', 'large']) for (const appearance of ['light', 'dark']) {
    for (const language of ['it', 'en']) {
      const { popup, floating, context, set } = await pair('standard', size, appearance, 'pegaso', 'reduce', {
        plumePilotLanguage: language, extensionTheme: 'christmas', commissionCheckEnabled: true,
        commissionUnseenExamIds: Array.from({ length: 10 }, (_, index) => String(index + 1)),
      });
      try {
        for (const [page, tablist] of [[popup, '.popup-tabs'], [floating, '.menu-tabs']]) {
          const tabs = page.locator(tablist);
          const badge = tabs.locator('.tab-badge, .menu-tab-badge');
          await badge.waitFor();
          assert.equal(await badge.textContent(), '9+');
          const placements = await tabs.locator('[data-christmas-ornament]').evaluateAll(nodes => {
            const box = (left, top, width, height) => ({ left, top, right: left + width, bottom: top + height });
            const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
            return nodes.map(node => {
              const style = getComputedStyle(node, '::before');
              const tab = node.getBoundingClientRect();
              const scale = new DOMMatrixReadOnly(style.transform);
              const rect = box(tab.left + parseFloat(style.left), tab.top + parseFloat(style.top),
                parseFloat(style.width) * scale.a, parseFloat(style.height) * scale.d);
              const badge = node.querySelector('.tab-badge, .menu-tab-badge');
              const range = document.createRange();
              range.selectNodeContents(node.firstElementChild || node);
              return {
                kind: node.dataset.christmasOrnament,
                width: rect.right - rect.left, height: rect.bottom - rect.top,
                clear: style.clipPath !== 'none' && rect.right <= tab.right && rect.bottom <= tab.bottom &&
                  !overlaps(rect, range.getBoundingClientRect()) && (!badge || !overlaps(rect, badge.getBoundingClientRect())),
              };
            });
          });
          const pixels = { small: 10, medium: 12, large: 16 }[size];
          assert.deepEqual(placements, ['baubles', 'gift', 'star'].map(kind => {
            const length = page === floating && size === 'small' && kind === 'star' ? 9 : pixels;
            return { kind, width: length, height: length, clear: true };
          }),
            `${tablist} ${size} ${appearance} ${language}`);
          await tabs.screenshot({ path: `${output}/tabs-${page === popup ? 'main' : 'floating'}-${appearance}-${size}-${language}.png` });
        }
        if (size !== 'medium' || appearance !== 'light') continue;
        const operation = { id: 'fixture', kind: 'materials', phase: 'collecting', sourceTabId: 1 };
        await set({ pegasoActiveOperation: operation });
        for (const [page, tests, materials] of [[popup, '#createTestCollection', '#exportCourseMaterials'],
          [floating, '[data-action="test-collection"]', '[data-action="materials"]']]) {
          const blocked = page.locator(tests);
          const stop = page.locator(materials);
          const expected = language === 'it' ? 'Non disponibile mentre è in corso: Raccolta delle dispense.'
            : 'Unavailable while this is in progress: Handout collection.';
          await blocked.and(page.locator('[aria-description]')).waitFor();
          assert.equal(await blocked.isDisabled(), true);
          assert.equal(await blocked.getAttribute('aria-description'), expected);
          assert.equal(await stop.isEnabled(), true);
          assert.equal(await stop.getAttribute('aria-description'), null);
          await blocked.scrollIntoViewIfNeeded();
          const hitTitle = await blocked.evaluate(node => {
            const rect = node.getBoundingClientRect();
            return node.getRootNode().elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
              ?.closest('[title]')?.title;
          });
          assert.equal(hitTitle, expected);
        }
        await set({ pegasoActiveOperation: { ...operation, kind: 'pdf', phase: 'building' } });
        for (const page of [popup, floating]) {
          await page.locator('[data-export-blocked]').nth(1).waitFor();
          assert.equal(await page.locator('[data-export-blocked]').count(), 2);
          assert.match(await page.locator('[data-export-blocked]').first().getAttribute('title'),
            language === 'it' ? /Preparazione del PDF/ : /PDF preparation/);
        }
        for (const next of [{ ...operation, kind: 'objectives', phase: 'running' }, null]) {
          await set({ pegasoActiveOperation: next });
          for (const page of [popup, floating]) await page.locator('[data-export-blocked]').first().waitFor({ state: 'detached' });
        }
        for (const style of ['standard', 'gaming']) {
          await set({ extensionTheme: null, visualStyle: style });
          for (const page of [popup, floating]) {
            assert.deepEqual(await page.locator('[role="tab"]').evaluateAll(nodes =>
              nodes.map(node => getComputedStyle(node, '::before').content)), ['none', 'none', 'none', 'none']);
          }
        }
      } finally {
        await context.close();
      }
    }
  }
  assert.deepEqual(errors, [], 'no runtime exceptions');
  console.log('PASS: Christmas ornaments, all sizes and languages, clear Exams badge, and localized export-lock hints');
}

async function checkNotificationSounds() {
  for (const [style, language, extensionTheme] of [
    ['standard', 'it', null], ['gaming', 'en', null], ['standard', 'en', 'christmas'],
  ]) {
    const {popup, floating, context} = await pair(style, 'medium', 'light', 'pegaso', 'reduce', {
      plumePilotLanguage: language, extensionTheme, soundNotificationsEnabled: true, notificationVolume: 37,
    });
    try {
      await popup.locator('#preferencesTab').click();
      await popup.locator('#behaviorSectionTitle').click();
      await floating.locator('[data-tab="preferences"]').click();
      await floating.locator('#studywing-behavior-preferences-heading').click();
      const popupSound = popup.locator('#notificationSound');
      const floatingSound = floating.locator('[data-setting="notification-sound"]');
      const label = language === 'it' ? 'Campanelli' : 'Sleigh bells';
      for (const select of [popupSound, floatingSound]) {
        assert.equal(await select.locator('option[value="sleigh-bells"]').textContent(), label);
      }
      await popupSound.selectOption('sleigh-bells');
      await floating.waitForFunction(() => window.__swStore.notificationSound === 'sleigh-bells');
      assert.equal(await floatingSound.inputValue(), 'sleigh-bells');
      for (const [page, button] of [[popup, '#previewNotificationSound'], [floating, '[data-action="preview-notification-sound"]']]) {
        await page.locator(button).click();
        const message = await page.evaluate(() => window.__commands.find(message => message.type === 'STUDYWING_SOUND_PREVIEW'));
        assert.equal(message.sound, 'sleigh-bells');
        assert.equal(Number(message.volume), 37);
      }
      // Exercise both playback consumers with actual HTMLAudio in Chromium.
      if (language === 'it') {
        const offscreen = await context.newPage();
        await offscreen.goto(base + 'offscreen-audio.html');
        await floating.addScriptTag({url: base + 'bridge.js'});
        for (const [page, type] of [[offscreen, 'PLUMEPILOT_OFFSCREEN_PLAY'], [floating, 'STUDYWING_SOUND_PLAY']]) {
          const result = await page.evaluate(async type => {
            const play = HTMLMediaElement.prototype.play;
            let sample;
            HTMLMediaElement.prototype.play = async function () {
              await play.call(this);
              sample = { path: new URL(this.currentSrc).pathname, volume: this.volume, duration: this.duration, paused: this.paused };
            };
            const response = await window.__swReceive({type, sound: 'sleigh-bells', volume: 37});
            return { response, sample };
          }, type);
          assert.equal(result.response?.played, true, type);
          assert.equal(result.sample.path, '/assets/audio/sleigh-bells.mp3');
          assert.equal(result.sample.volume, .37);
          assert.equal(result.sample.paused, false);
          assert.ok(result.sample.duration > 1 && result.sample.duration < 1.2);
        }
      }
    } finally {
      await context.close();
    }
  }
  assert.deepEqual(errors, [], 'no runtime exceptions');
  console.log('PASS: sleigh-bells catalogue, both menus and languages, preview messages, native offscreen and fallback audio');
}


async function checkExportProgress() {
  const cases = [
    { name: 'materials PDF', collect: 'materials', kind: 'pdf', messages: ['Creazione PDF in corso…', 'Building PDF…'] },
    { name: 'materials EPUB', collect: 'materials', kind: 'epub', messages: ['Creazione EPUB in corso…', 'Building EPUB…'] },
    { name: 'tests PDF with answers', collect: 'tests', kind: 'tests', messages: ['Creazione del documento in corso…', 'Building the document…'] },
    { name: 'offline HTML quiz', collect: 'tests', kind: 'tests', messages: ['Creazione del documento in corso…', 'Building the document…'] },
  ];
  let count = 0;
  for (const [style, extensionTheme] of [['standard', null], ['gaming', null], ['standard', 'christmas']]) {
    for (const language of ['it', 'en']) {
      const { popup, floating, context, set } = await pair(style, 'medium', 'dark', 'pegaso', 'reduce', {
        extensionTheme, plumePilotLanguage: language,
      });
      const ui = {
        popupBanner: popup.locator('#activeOperationBanner'),
        floatingBanner: floating.locator('[data-role="active-operation-banner"]'),
        materialsStatus: popup.locator('#materialsStatus'),
        testStatus: popup.locator('#testCollectionStatus'),
        footer: floating.locator('#studywing-floating-menu-host [data-role="status"]'),
      };
      let revision = 0;
      const update = operation => set({ pegasoActiveOperation: operation, pegasoOperationChanged: ++revision });
      const displays = async (popupText, floatingText, materials, tests, footer) => {
        for (const [locator, expected] of [[ui.popupBanner, popupText], [ui.floatingBanner, floatingText]]) {
          const banner = locator.filter({ hasText: new RegExp(
            '^' + expected.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$',
          ) });
          await banner.waitFor({ state: 'attached', timeout: 5000 });
          assert.equal(await banner.isVisible(), Boolean(expected));
        }
        for (const [locator, expected] of [[ui.materialsStatus, materials], [ui.testStatus, tests], [ui.footer, footer]])
          assert.equal((await locator.textContent()).trim(), expected);
      };
      try {
        const theme = extensionTheme || style;
        assert.equal(await popup.locator('html').getAttribute('data-extension-theme'), theme);
        assert.equal(await floating.locator('#studywing-floating-menu-host').getAttribute('data-extension-theme'), theme);
        for (const entry of cases) {
          const material = entry.collect === 'materials';
          const popupButton = popup.locator(material ? '#exportCourseMaterials' : '#createTestCollection');
          const floatingButton = floating.locator(material ? '[data-action="materials"]' : '[data-action="test-collection"]');
          const collection = { id: 'collection-' + entry.name, kind: entry.collect, phase: 'collecting', message: 'Fixture collection' };
          await update(collection);
          await displays(collection.message, collection.message, material ? collection.message : '', material ? '' : collection.message, '');
          for (const [page, button] of [[popup, popupButton], [floating, floatingButton]]) {
            assert.equal(await button.isEnabled(), true);
            await button.click();
            assert.ok(await page.evaluate(id => window.__commands.some(message =>
              message.type === 'PEGASO_CANCEL_EXPORT' && message.operationId === id), collection.id), entry.name);
          }
          await update({ ...collection, phase: 'stopping', message: 'Fixture stopping' });
          await displays('Fixture stopping', 'Fixture stopping', material ? 'Fixture stopping' : '', material ? '' : 'Fixture stopping', '');
          assert.equal(await popupButton.isDisabled(), true);
          assert.equal(await floatingButton.isDisabled(), true);
          await update({ id: 'build-' + entry.name, kind: entry.kind, phase: 'building',
            message: `Creazione ${entry.kind.toUpperCase()} in corso…` });
          const build = entry.messages[language === 'en' ? 1 : 0];
          await displays(build, build, '', '', '');
          assert.equal(await popupButton.isDisabled(), true);
          assert.equal(await floatingButton.isDisabled(), true);
          await update(null);
          await displays('', '', '', '', '');
          assert.equal(await popupButton.isEnabled(), true);
          assert.equal(await floatingButton.isEnabled(), true);
          ++count;
        }
        // A genuine start error still belongs next to the button or in the footer.
        for (const page of [popup, floating]) await page.evaluate(() => { window.__rejectExport = true; });
        await popup.locator('#exportCourseMaterials').click();
        await floating.locator('[data-action="materials"]').click();
        await popup.waitForFunction(() => /Ricarica|Reload/.test(document.querySelector('#materialsStatus').textContent));
        await floating.waitForFunction(() => {
          const status = document.querySelector('#studywing-floating-menu-host').shadowRoot.querySelector('[data-role="status"]');
          return status.dataset.error === 'true' && Boolean(status.textContent);
        });
        console.log(`PASS: ${extensionTheme || style}/${language}, four formats in both menus`);
      } finally {
        await context.close();
      }
    }
  }
  assert.deepEqual(errors, [], 'no runtime exceptions');
  console.log(`PASS: ${count} format/theme/language combinations in both menus, with cancellation and start errors`);
}

async function checkCommissionYear() {
  let count = 0;
  for (const [style, extensionTheme] of [['standard', null], ['gaming', null], ['standard', 'christmas']]) {
    for (const language of ['it', 'en']) for (const theme of ['light', 'dark']) {
      const fixture = await pair(style, 'small', theme, 'pegaso', 'reduce', {
        extensionTheme, plumePilotLanguage: language, commissionCheckEnabled: true,
      });
      const { popup, floating, context, set } = fixture;
      try {
        const menus = [
          { page: popup, exams: '#examsTab', toggle: '#confirmedExamsToggle', sound: '#notificationSound' },
          { page: floating, exams: '[data-tab="exams"]', toggle: '[data-action="toggle-confirmed"]', sound: '[data-setting="notification-sound"]' },
        ];
        for (const { page, exams, toggle } of menus) {
          await page.locator(exams).click();
          const disclosure = page.locator(toggle);
          if (await disclosure.getAttribute('aria-expanded') === 'false') await disclosure.click();
        }
        for (const size of ['small', 'medium', 'large']) {
          await set({ menuSize: size });
          for (const { page, toggle, sound: soundSelector } of menus) {
            const year = page.locator('[data-role="commission-year"]');
            await year.locator('option[value="2026"]').waitFor({ state: 'attached' });
            await page.waitForFunction(({ size, popup }) =>
              (popup ? document.documentElement : document.getElementById('studywing-floating-menu-host'))?.dataset.menuSize === size,
            { size, popup: page === popup });
            await page.locator(toggle).press('Tab');
            const styles = await year.evaluate((select, { soundSelector, toggle }) => {
              const root = select.getRootNode();
              const sound = root.querySelector(soundSelector);
              const focus = getComputedStyle(select);
              const gap = select.getBoundingClientRect().top - root.querySelector(toggle).getBoundingClientRect().bottom;
              const properties = ['appearance', 'borderRadius', 'borderTopColor', 'backgroundColor',
                'backgroundImage', 'fontSize', 'fontFamily', 'colorScheme'];
              const style = element => properties.map(property => getComputedStyle(element)[property]);
              return { year: style(select), sound: style(sound), label: select.labels[0]?.querySelector("span")?.textContent.trim(),
                defaultLabel: select.options[0]?.textContent, value: select.value,
                focused: select.matches(':focus-visible') && focus.outlineStyle !== 'none',
                gap, outlineSpace: parseFloat(focus.outlineWidth) + parseFloat(focus.outlineOffset) };
            }, { soundSelector, toggle });
            assert.ok(styles.focused, 'Year displays its keyboard focus outline');
            assert.ok(styles.gap - styles.outlineSpace >= 4, 'Year focus outline clears the Loaded results toggle');
            assert.deepEqual(styles.year, styles.sound);
            assert.equal(styles.label, language === 'it' ? 'Anno' : 'Year');
            assert.equal(styles.defaultLabel, language === 'it' ? 'Tutti gli anni' : 'All years');
            assert.equal(styles.value, 'all');
          }
          count++;
        }
      } finally { await context.close(); }
    }
  }
  assert.deepEqual(errors, [], 'no runtime exceptions');
  console.log(`PASS: ${count} Year/Sound style and focus spacing combinations in both menus`);
}

async function checkCommissionObservation() {
  const { popup, floating, context, set } = await pair('standard', 'medium', 'light', 'pegaso', 'reduce', {
    commissionCheckEnabled: true, commissionExams: [],
  });
  const menus = [[popup, '#courseTab', '#examsTab', '#commissionTabBadge', '#commissionExamList'],
    [floating, '[data-tab="course"]', '[data-tab="exams"]', '[data-role="exams-tab-badge"]', '[data-role="commission-list"]']];
  try {
    await set({
      commissionObservationChanged: 'first-capture',
      commissionExamsCapturedAt: Date.UTC(2026, 2, 4, 12),
      commissionUnseenExamIds: ['pegaso:101'],
      commissionExams: [{ exam_id: 101, platformId: 'pegaso', title_exam: 'Synthetic observation',
        commission: 'in attesa', date_exam: '2026-03-04' }],
    });
    for (const [page, course, , badge] of menus) {
      assert.equal(await page.locator(course).getAttribute('aria-selected'), 'true');
      await page.locator(badge).filter({ hasText: /^1$/ }).waitFor();
    }
    for (const [page, , exams, , list] of menus) {
      await page.locator(exams).click();
      await page.locator(list).getByText('Synthetic observation').waitFor();
    }
    await set({ commissionObservationChanged: 'seen', commissionUnseenExamIds: [] });
    for (const [page, , , badge, list] of menus) {
      await page.locator(badge).waitFor({ state: 'hidden' });
      await page.locator(list).getByText('Synthetic observation').waitFor();
    }
    assert.match(await popup.locator('#commissionLastCheck').textContent(), /04\/03/);

    await floating.evaluate(() => {
      history.pushState({}, '', '/home');
      window.__rejectNextObservation = true;
    });
    await set({
      commissionObservationChanged: 'return-home',
      commissionExamsCapturedAt: Date.UTC(2026, 2, 5, 12),
      commissionExams: [{ exam_id: 101, platformId: 'pegaso', title_exam: 'Updated synthetic observation',
        commission: 'in attesa', date_exam: '2026-03-04' }],
    });
    await floating.waitForFunction(() => window.__observationRejected);
    const floatingList = floating.locator('[data-role="commission-list"]');
    assert.equal(await floatingList.getByText('Synthetic observation', { exact: true }).isVisible(), true);
    for (const [page, , , , list] of menus) {
      await page.locator(list).getByText('Updated synthetic observation').waitFor();
    }
    assert.match(await popup.locator('#commissionLastCheck').textContent(), /05\/03/);

    await floating.evaluate(() => window.__swReceive({ type: 'PEGASO_CLEAR_COMMISSION_MEMORY' }, { id: 'fixture' }));
    await floatingList.getByText('Updated synthetic observation').waitFor({ state: 'detached' });
    await set({ commissionObservationChanged: 'cleared', commissionExams: [], commissionExamsCapturedAt: null });
    await popup.locator('#commissionExamList').getByText('Updated synthetic observation').waitFor({ state: 'detached' });
    assert.deepEqual(errors, [], 'no runtime exceptions');
    console.log('PASS: both menus retain observations through navigation, recover a rejected read, and clear deleted history');
  } finally { await context.close(); }
}

async function checkCommissionInterval() {
  const intervalSelector = '[data-setting="commission-check-interval"]';
  for (const [style, extensionTheme] of [['standard', null], ['gaming', null], ['standard', 'christmas']]) {
    for (const language of ['it', 'en']) {
      const { popup, floating, context, set } = await pair(style, 'medium', 'light', 'pegaso', 'reduce', {
        extensionTheme, plumePilotLanguage: language,
      });
      try {
        await popup.locator('#examsTab').click();
        await floating.locator('[data-tab="exams"]').click();
        const menus = [[popup, '#commissionCheckEnabled'], [floating, '[data-setting="commission-check-enabled"]']];
        const label = language === 'en' ? 'Check interval' : 'Intervallo di controllo';
        const descriptions = minutes => language === 'en'
          ? `Checks are performed every ${minutes} minutes when the university page is visible and an authenticated session is available.`
          : `Il controllo viene effettuato ogni ${minutes} minuti quando la pagina universitaria è visibile e la sessione autenticata è disponibile.`;
        const select = page => page.getByRole('combobox', { name: label, exact: true });
        async function expectIntervals(value, disabled) {
          for (const [page] of menus) {
            await page.waitForFunction(({ intervalSelector, value, disabled }) => {
              const root = document.querySelector('#studywing-floating-menu-host')?.shadowRoot ?? document;
              const field = root.querySelector(intervalSelector);
              return field?.value === value && field.disabled === disabled;
            }, { intervalSelector, value: String(value), disabled });
            const description = await select(page).getAttribute('aria-describedby');
            assert.equal(await page.locator('#' + description).textContent(), descriptions(value));
            assert.deepEqual(await select(page).locator('option').allTextContents(),
              language === 'en' ? ['5 minutes', '10 minutes'] : ['5 minuti', '10 minuti']);
          }
        }
        await expectIntervals(10, true);
        await popup.locator(menus[0][1]).check();
        await expectIntervals(10, false);
        await select(popup).selectOption('5');
        await expectIntervals(5, false);
        await select(floating).selectOption('10');
        await expectIntervals(10, false);
        await select(floating).selectOption('5');
        await expectIntervals(5, false);
        await floating.locator(menus[1][1]).uncheck();
        await expectIntervals(5, true);
        await popup.reload();
        await popup.locator('#examsTab').click();
        await expectIntervals(5, true);
        await floating.locator(menus[1][1]).check();
        await expectIntervals(5, false);
        await set({ commissionCheckInterval: 8 });
        await expectIntervals(10, false);
      } finally { await context.close(); }
    }
  }
  assert.deepEqual(errors, [], 'no runtime exceptions');
  console.log('PASS: commission interval localization, synchronization and persistence in all three themes');
}

async function checkFloatingExportRecovery() {
  // Synthetic browser fixture, NOT a real installed-extension reload.
  const buttonFor = (page, kind) => page.locator(kind === 'materials' ? '[data-action="materials"]' : '[data-action="test-collection"]');
  const expectedFor = language => language === 'it'
    ? 'Impossibile avviare l’operazione. Ricarica la pagina del corso e riprova.'
    : 'Could not start the operation. Reload the course page and try again.';
  async function mockExports(page) {
    await page.evaluate(() => {
      const original = chrome.runtime.sendMessage.bind(chrome.runtime);
      window.__exportAttempts = [];
      chrome.runtime.sendMessage = (message, callback) => {
        if (!['PEGASO_START_EXPORT', 'PEGASO_START_TEST_EXPORT', 'PEGASO_CANCEL_EXPORT'].includes(message.type))
          return original(message, callback);
        window.__exportAttempts.push(message.type);
        if (window.__exportFailure === 'throw') throw new Error('Extension context invalidated.');
        queueMicrotask(() => {
          if (window.__exportFailure === 'lastError') {
            chrome.runtime.lastError = { message: 'Receiving end does not exist.' };
            callback(undefined);
            delete chrome.runtime.lastError;
          } else callback(window.__exportFailure === 'accept' ? { accepted: true } : { accepted: false });
        });
      };
    });
  }
  async function assertRecovery(page, expected, invalidated) {
    const recovery = page.locator('[data-role="context-recovery"]');
    await recovery.locator('p').filter({ hasText: expected }).waitFor({ state: 'visible' });
    assert.equal(await recovery.getAttribute('data-invalidated'), invalidated ? 'true' : null);
    assert.equal(await page.locator('.body').isVisible(), false);
    assert.equal(await page.locator('[data-role="active-operation-banner"]').isVisible(), false);
  }
  async function notify(page, message) {
    await page.evaluate(message => window.postMessage({
      type: 'STUDYWING_NOTIFICATION_UPDATED', notification: { message, level: 'info' },
    }, '*'), message);
    await page.locator('[data-role="last-notification"]').filter({ hasText: message }).waitFor({ state: 'visible' });
  }
  for (const language of ['it', 'en']) {
    const expected = expectedFor(language);
    const { floating, context, set } = await pair('standard', 'medium', 'light', 'pegaso', 'reduce', { plumePilotLanguage: language });
    try {
      const footer = floating.locator('[data-role="status"]');
      const banner = floating.locator('[data-role="active-operation-banner"]');
      const recovery = floating.locator('[data-role="context-recovery"]');
      assert.equal(await floating.locator('#studywing-floating-menu-host').getAttribute('data-plumepilot-recovery'), '2');
      await mockExports(floating);
      for (const kind of ['materials', 'tests']) {
        const button = buttonFor(floating, kind);
        for (const failure of ['denied', 'lastError']) {
          await floating.evaluate(mode => { window.__exportFailure = mode; window.__exportAttempts = []; }, failure);
          await button.click();
          await footer.filter({ hasText: expected }).waitFor({ state: 'visible' });
          assert.equal(await footer.getAttribute('data-error'), 'true');
          assert.equal(await button.isEnabled(), true);
          assert.equal(await banner.isVisible(), false);
          assert.equal(await recovery.getAttribute('open'), null);
          assert.deepEqual(await floating.evaluate(() => window.__exportAttempts),
            [kind === 'materials' ? 'PEGASO_START_EXPORT' : 'PEGASO_START_TEST_EXPORT']);
        }
        // A subsequent acknowledged start and cancellation still work.
        await floating.evaluate(() => { window.__exportFailure = 'accept'; window.__exportAttempts = []; });
        await button.click();
        await set({ pegasoActiveOperation: { id: 'recovery-fixture', kind, phase: 'collecting', message: 'Fixture collection' } });
        await banner.filter({ hasText: 'Fixture collection' }).waitFor({ state: 'visible' });
        assert.equal(await button.isEnabled(), true);
        assert.equal(await footer.getAttribute('data-error'), 'false');
        await button.click();
        assert.deepEqual(await floating.evaluate(() => window.__exportAttempts),
          [kind === 'materials' ? 'PEGASO_START_EXPORT' : 'PEGASO_START_TEST_EXPORT', 'PEGASO_CANCEL_EXPORT']);
        await set({ pegasoActiveOperation: null });
        await banner.waitFor({ state: 'hidden' });
      }

      // Live native notification dismissal still clears the local notification.
      await notify(floating, 'Fixture notification');
      await floating.locator('[data-action="dismiss-last-notification"]').click();
      await floating.locator('[data-role="last-notification"]').waitFor({ state: 'hidden' });
      await notify(floating, 'New fixture notification');
      const snapshot = await floating.locator('#studywing-floating-menu-host').evaluate(host => ({
        html: host.shadowRoot.innerHTML,
        attributes: Array.from(host.attributes, ({ name, value }) => [name, value]),
      }));
      // Copy only the rendered HTML/CSS into a clean document: no PlumePilot
      // scripts, event handlers or extension APIs. This specifically models inert UI.
      const nativeContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      try {
        await nativeContext.route(/^https?:\/\//, route => route.abort());
        const native = await nativeContext.newPage();
        await native.setContent('<!doctype html><html><body></body></html>');
        await native.evaluate(({ html, attributes }) => {
          const host = document.createElement('div');
          for (const [name, value] of attributes) host.setAttribute(name, value);
          host.attachShadow({ mode: 'open' }).innerHTML = html;
          document.body.append(host);
        }, snapshot);
        const notification = native.locator('[data-role="last-notification"]');
        assert.equal(await notification.isVisible(), true);
        await native.locator('[data-action="dismiss-last-notification"]').click();
        await notification.waitFor({ state: 'hidden' });
        const nativeRecovery = native.locator('[data-role="context-recovery"]');
        await nativeRecovery.locator('summary').click();
        await assertRecovery(native, expected, false);
        await nativeRecovery.locator('summary').click();
        await native.locator('.body').waitFor({ state: 'visible' });
      } finally { await nativeContext.close(); }

      // Missing runtime ID: capture handler intercepts the action, no message.
      await floating.evaluate(() => { delete chrome.runtime.id; window.__exportAttempts = []; });
      await buttonFor(floating, 'materials').click();
      await assertRecovery(floating, expected, true);
      assert.deepEqual(await floating.evaluate(() => window.__exportAttempts), []);
      console.log(`PASS: synthetic live rejection, native inert DOM and missing runtime ID (${language})`);
    } finally { await context.close(); }
    const invalidated = await pair('standard', 'medium', 'light', 'pegaso', 'reduce', { plumePilotLanguage: language });
    try {
      await mockExports(invalidated.floating);
      await invalidated.floating.evaluate(() => { window.__exportFailure = 'throw'; });
      await buttonFor(invalidated.floating, 'tests').click();
      await assertRecovery(invalidated.floating, expected, true);
      assert.deepEqual(await invalidated.floating.evaluate(() => window.__exportAttempts), ['PEGASO_START_TEST_EXPORT']);
      console.log(`PASS: synthetic invalidated exception (${language})`);
    } finally { await invalidated.context.close(); }
  }
  assert.deepEqual(errors, [], 'no runtime exceptions');
}

try {
  if (floatingExportRecoveryOnly) await checkFloatingExportRecovery();
  else if (commissionIntervalOnly) await checkCommissionInterval();
  else if (commissionObservationOnly) await checkCommissionObservation();
  else if (commissionYearOnly) await checkCommissionYear();
  else if (exportProgressOnly) await checkExportProgress();
  else if (process.argv.includes('--notification-sounds-only')) await checkNotificationSounds();
  else if (process.argv.includes('--christmas-polish-only')) await checkChristmasPolish();
  else if (process.argv.includes('--christmas-only')) await checkChristmasThemes();
  else {
    await checkActionAnimation();
    if (!process.argv.includes('--animation-only')) await checkMenuUx();
  }
} finally {
  await browser.close();
}
