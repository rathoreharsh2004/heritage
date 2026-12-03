const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const base = 'http://localhost:3000';
const idApi = 'http://localhost:9099/identitytoolkit.googleapis.com/v1/accounts';
const project = 'demo-heritage';
const password = 'local-testing-only';
const adminEmail = 'cms-test@example.test';
const otherEmail = 'visitor-test@example.test';
async function post(url, body, headers = {}) {
  const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
  const data = await response.json();
  return { response, data };
}
async function provision(email, admin) {
  const { data } = await post(idApi + ':signUp?key=local', {email, password, returnSecureToken: true});
  if (admin) {
    const result = await post(idApi + ':update', { localId:data.localId, customAttributes:'{"admin":true}' }, { Authorization:'Bearer owner' });
    assert(result.response.ok, JSON.stringify(result.data));
  }
}
(async () => {
  await provision(adminEmail, true);
  await provision(otherEmail, false);
  const sdkFiles = Object.fromEntries(['app', 'auth', 'firestore', 'analytics'].map(part => [
    part,
    execFileSync('curl', ['-fsSL', `https://www.gstatic.com/firebasejs/10.8.0/firebase-${part}-compat.js`], {
      encoding: 'utf8',
    }),
  ]));
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args:['--no-sandbox'] });
  try {
    const errors = [];
    const missing = new Set();
    async function open(path, viewport) {
      const ctx = await browser.newContext({ viewport });
      await ctx.route('https://www.gstatic.com/firebasejs/10.8.0/*', route => {
        const part = route.request().url().match(/firebase-(\w+)-compat/)[1];
        return route.fulfill({ body: sdkFiles[part], contentType:'application/javascript' });
      });
      await ctx.route('**/firebase-config.js?*', route => route.fulfill({
        contentType:'application/javascript',
        body:`window.FIREBASE_CONFIG = {projectId:'${project}', apiKey:'local', authDomain:'localhost'}; firebase.initializeApp(window.FIREBASE_CONFIG); firebase.auth().useEmulator('http://localhost:9099', {disableWarnings:true}); firebase.firestore().useEmulator('localhost', 8080);`,
      }));
      await ctx.route('https://**', route => route.request().url().startsWith('https://www.gstatic.com/firebasejs/') ? route.fallback() : route.abort());
      const page = await ctx.newPage();
      page.on('pageerror', error => { errors.push(error.message); console.log('PAGE ERROR', error.message); });
      page.on('console', msg => { if (msg.text().includes('[CMS sync]')) console.log('CMS WARNING', msg.text()); });
      page.on('response', response => {
        if (response.status() === 404 && response.url().startsWith(base)) missing.add(response.url().slice(base.length));
      });
      await page.goto(base + path);
      return { page, ctx };
    }
    const { page: desktop } = await open('/', { width: 1440, height: 1000 });
    const { page: mobile, ctx: mobileCtx } = await open('/', { width: 390, height: 844 });
    const { page: admin } = await open('/admin/#sections', { width: 1280, height: 900 });
    await admin.locator('#loginForm').waitFor();
    assert.equal(await admin.locator('#appContainer').isVisible(), false);
    assert.equal(await desktop.locator('.signature-layout .project-featured-card').count(), 1);
    assert.equal(await mobile.locator('.hero h1 .gold-italic').count(), 2);
    async function login(email) {
      await admin.locator('#loginEmail').fill(email);
      await admin.locator('#loginPassword').fill(password);
      await admin.locator('#loginForm button[type=submit]').click();
    }
    await login(otherEmail);
    await admin.getByText('This Firebase account does not have administrator access.').waitFor();
    assert.equal(await admin.locator('#appContainer').isVisible(), false);
    await login(adminEmail);
    await admin.locator('#appContainer').waitFor();
    console.log('PASS guest and regular account denied, administrator permitted');
    const baseline = await mobile.locator('.hero h1').evaluate(el => ({
      font:getComputedStyle(el).fontSize, spans:el.querySelectorAll('.gold-italic').length, br:el.querySelectorAll('br').length,
    }));
    await admin.evaluate(() => { location.hash = '#sections'; });
    const hero = admin.locator('#secCard_hero');
    await hero.locator('[data-key=heading]').fill('WELCOME TO THE HERITAGE TEST STUDIO TODAY');
    await hero.getByRole('button', {name:'Preview', exact:true}).click();
    await admin.frameLocator('#crudForm iframe').locator('.hero h1').getByText('WELCOME TO', {exact:false}).waitFor();
    await admin.getByRole('button', {name:'Close Preview'}).click();
    await hero.getByRole('button', {name:'Save Draft'}).click();
    await admin.getByText('Draft saved to Firestore.', {exact:true}).waitFor();
    assert.equal(await desktop.locator('.hero h1').getByText('WELCOME TO', {exact:false}).count(), 0);
    await assert.rejects(desktop.evaluate(() => Database.getSectionDrafts()), /permission|false for/i);
    await admin.reload();
    assert.equal(await hero.locator('[data-key=heading]').inputValue(), 'WELCOME TO THE HERITAGE TEST STUDIO TODAY');
    await hero.locator('button', {hasText:'Publish Changes'}).click();
    for (const page of [desktop, mobile]) await page.locator('.hero h1').getByText('WELCOME TO', { exact:false }).waitFor();
    assert.deepEqual(await mobile.locator('.hero h1').evaluate(el => ({
      font:getComputedStyle(el).fontSize, spans:el.querySelectorAll('.gold-italic').length, br:el.querySelectorAll('br').length,
    })), baseline);
    assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth), 390);
    assert.equal(Object.keys(await admin.evaluate(() => Database.getSectionDrafts())).length, 0);
    console.log('PASS private hero draft, preview, reload and publish across desktop/mobile with original markup and font size');
    for (const [key, selector, field] of [
      ['legacy','#legacy .section-title','heading'],
      ['leadershipHeader','#leadership .section-title','heading'],
      ['craftsmanshipHeader','#craftsmanship .section-title','heading'],
      ['materialsHeader','#materialboard .section-title','heading'],
      ['projectsHeader','#projects .section-title','heading'],
      ['rawMaterialsHeader','#rawmaterials .raw-material-copy h2','heading'],
      ['darbarGalleryHeader','#heritageproj .section-title','heading'],
      ['whyRhd','#whyrhd .why-rhd-title','heading'],
      ['approach','#approach .approach-quote','quote'],
      ['servicesHeader','#offer .section-title','heading'],
      ['reviewsHeader','#reviews .section-title','heading'],
      ['contactHeader','#contact .section-title','heading'],
    ]) {
      const title = 'Updated section ' + key;
      const target = desktop.locator(selector);
      const style = await target.evaluate(el => [getComputedStyle(el).fontFamily, getComputedStyle(el).fontSize, getComputedStyle(el).color]);
      const card = admin.locator('#secCard_' + key);
      await card.locator('[data-key=' + field + ']').fill(title);
      await card.getByRole('button',{name:'Publish Changes'}).click();
      await target.getByText(title,{exact:true}).waitFor({state:'attached'});
      assert.deepEqual(await target.evaluate(el => [getComputedStyle(el).fontFamily, getComputedStyle(el).fontSize, getComputedStyle(el).color]),style);
      console.log('PASS section editor and original typography ' + key);
    }
    const about = admin.locator('#secCard_legacy');
    await about.locator('[data-key=isActive]').uncheck();
    await about.getByRole('button',{name:'Publish Changes'}).click();
    await mobile.locator('#legacy').waitFor({state:'hidden'});
    await about.locator('[data-key=isActive]').check();
    await about.getByRole('button',{name:'Publish Changes'}).click();
    await mobile.locator('#legacy').waitFor();
    console.log('PASS section visibility controls');
    await admin.evaluate(() => Database.initializeCollection('materials', DEFAULT_DATA.materials));
    assert.equal((await admin.evaluate(() => Database.getCollection('materials'))).length,6);
    await assert.rejects(admin.evaluate(() => Database.initializeCollection('materials', DEFAULT_DATA.materials)),/already contains/);
    console.log('PASS baseline import and repeat protection');
    const create = (name, data) => admin.evaluate(({name,data}) => Database.createDoc(name, data), {name,data});
    const update = (name,id,data) => admin.evaluate(({name,id,data}) => Database.updateDoc(name,id,data),{name,id,data});
    const del = (name,id) => admin.evaluate(({name,id}) => Database.deleteDoc(name,id),{name,id});
    const projects = await create('projects',{slug:'test-haveli',title:'Test Haveli',hero:'logo.PNG',images:['logo.PNG'],description:['A test project'],isActive:true});
    await desktop.getByRole('heading',{name:'Test Haveli',exact:true}).waitFor({timeout:10000});
    await desktop.locator('[data-project-slug=test-haveli]').click();
    await desktop.locator('#projectDetail.active h1').getByText('Test Haveli').waitFor();
    assert.equal(await desktop.locator('#projectDetail img[src="logo.PNG"]').count(), 2);
    await mobile.goto(base + '/#project/test-haveli');
    await mobile.locator('#projectDetail.active h1').getByText('Test Haveli').waitFor();
    await mobile.evaluate(() => goHome());
    await desktop.evaluate(() => goHome());
    await update('projects',projects.id,{isActive:false});
    await desktop.locator('#projects').waitFor({state:'hidden'});
    await del('projects', projects.id);
    await mobile.reload();
    await mobile.locator('#projects').waitFor({state:'hidden'});
    console.log('PASS project gallery, hide, delete, cross-context sync, reload without fallback');
    for (const [name, data, search] of [
      ['leaders',{name:'Test Leader',avatar:'logo.PNG',bio:['bio']},'.leadership-grid'],
      ['craftsmanship',{title:'Test Craft',image:'logo.PNG',subImages:[]},'#craftCardsGrid'],
      ['materials',{title:'Test Stone',image:'logo.PNG'},'#materialGrid'],
      ['services',{title:'Test Service',description:'service'},'.offer-grid'],
      ['reviews',{name:'Test Review',text:'review',rating:5},'#reviewsSliderTrack'],
    ]) {
      const label = data.name || data.title;
      const item = await create(name,data);
      await desktop.locator(search).getByText(label,{exact:true}).waitFor();
      await update(name,item.id,{[data.name?'name':'title']:label+' Revised'});
      await desktop.locator(search).getByText(label+' Revised',{exact:true}).waitFor();
      await del(name,item.id);
      await desktop.locator(search).getByText(label+' Revised',{exact:true}).waitFor({state:'detached'});
      console.log('PASS create, edit and delete ' + name);
    }
    for (const [name,data,id] of [
      ['rawMaterials',{type:'image',src:'logo.PNG',tagline:'Local raw material'},'#rawMaterialTagline'],
      ['darbarSlides',{image:'logo.PNG',tagline:'Local Darbar slide'},'#heritageSlideTagline'],
    ]) {
      const item = await create(name,data);
      await desktop.locator(id).getByText(data.tagline).waitFor();
      await update(name,item.id,{tagline:'Edited '+data.tagline});
      await desktop.locator(id).getByText('Edited '+data.tagline).waitFor();
      await del(name,item.id);
      await desktop.locator(id).waitFor({state:'hidden'});
      console.log('PASS create, edit and delete ' + name);
    }
    await admin.evaluate(() => { location.hash = '#settings'; });
    await admin.locator('#settingsForm').waitFor();
    await admin.locator('[name=navLinks]').fill('Local Menu | #home');
    await admin.locator('[name=footerLinks]').fill('Local Footer | #contact');
    await admin.locator('[name=address]').fill('Isolated Browser Test Address');
    await admin.locator('#saveSettingsBtn').click();
    await desktop.locator('.menu-links').getByText('Local Menu').waitFor({state:'attached'});
    await mobile.locator('.footer-col').getByText('Local Footer').waitFor();
    await desktop.locator('.addr-desktop').getByText('Isolated Browser Test Address').waitFor();
    console.log('PASS settings save and sync for navigation, footer and contact');
    await admin.evaluate(() => { location.hash = '#sections'; });
    const consultancy = admin.locator('#secCard_consultancy');
    await consultancy.locator('[data-key=consultancyVideo0]').fill('hero_optimized.mp4');
    await consultancy.locator('button', {hasText:'Publish Changes'}).click();
    await desktop.waitForFunction(() => document.querySelector('#consultancySlider video').getAttribute('src') === 'hero_optimized.mp4');
    console.log('PASS consultancy video replacement');
    await admin.evaluate(() => { window.IMAGEKIT_UPLOAD_URL = 'https://example.test/upload'; });
    await admin.route('https://example.test/upload', route => route.fulfill({
      json: { fileId:'mock-file', url:base+'/logo.PNG', name:'mock-image.png' }, status:201,
    }));
    await admin.evaluate(() => { location.hash = '#media'; });
    const upload = admin.locator('#mediaUploadInput');
    await upload.setInputFiles({ name:'image.png', mimeType:'image/png', buffer: Buffer.from('mock-image') });
    await admin.locator('#mediaLibraryGrid').getByText('mock-image.png').waitFor();
    await admin.route('https://example.test/upload', route => route.fulfill({ json:{message:'Mock upload rejected.'}, status:502 }));
    await upload.setInputFiles({ name:'replacement.png', mimeType:'image/png', buffer: Buffer.from('mock-replacement') });
    await admin.getByText('Mock upload rejected.',{exact:true}).waitFor();
    assert.equal((await admin.evaluate(() => Database.getMedia())).length, 1);
    assert.equal(await admin.locator('#mediaLibraryGrid').getByText('mock-image.png').count(), 1);
    await admin.locator('#mediaLibraryGrid').getByText('mock-image.png').click();
    await admin.getByRole('button',{name:'Archive from media picker'}).click();
    await admin.locator('#mediaLibraryGrid').getByText('Archived',{exact:false}).waitFor();
    const storedMedia = await admin.evaluate(() => Database.getMedia());
    assert.equal(storedMedia[0].archived,true);
    await assert.rejects(admin.evaluate(id => Database.deleteDoc('media',id),storedMedia[0].id),/permission|false for/i);
    await admin.locator('#mediaLibraryGrid').getByText('mock-image.png').click();
    await admin.getByRole('button',{name:'Restore to media picker'}).click();
    await admin.locator('#mediaLibraryGrid').getByText('Archived',{exact:false}).waitFor({state:'detached'});
    console.log('PASS media archive and restore without storage deletion');
    console.log('PASS media registration and failure handling with mocked uploads');
    const payload = {name:'Local visitor',phone:'12345',email:'',projectType:'Villa',message:'test',source:'Enquiry Form'};
    await desktop.evaluate(payload => Database.createEnquiry(payload),payload);
    await assert.rejects(desktop.evaluate(() => Database.getEnquiries()), /permission|false for/i);
    await assert.rejects(desktop.evaluate(payload => Database.createEnquiry({...payload, name:''}),payload), /permission|false for/i);
    await assert.rejects(desktop.evaluate(() => firebase.firestore().collection('projects').doc('x').set({title:'bad'})), /permission|false for/i);
    assert.equal((await admin.evaluate(() => Database.getEnquiries())).length,1);
    await mobileCtx.setOffline(true);
    await assert.rejects(mobile.evaluate(payload => Database.createEnquiry(payload),payload), /offline/i);
    await mobileCtx.setOffline(false);
    assert.equal((await admin.evaluate(() => Database.getEnquiries())).length,1);
    console.log('PASS enquiry public create, validation, private reads, denied CMS write and offline failure');
    await desktop.evaluate(() => Database.submitReview({name:'Visitor Review',role:'',project:'',city:'',rating:5,text:'Reviewed'}));
    await assert.rejects(desktop.evaluate(() => Database.getReviewSubmissions()),/permission|false for/i);
    await admin.evaluate(() => { location.hash = '#reviews'; });
    await admin.getByRole('heading',{name:'Visitor Review · 5/5'}).waitFor();
    await admin.locator('[data-action=publish]').click();
    await desktop.locator('#reviewsSliderTrack').getByText('Visitor Review',{exact:true}).waitFor();
    console.log('PASS private review moderation and publishing');
    console.log('LOCAL 404', [...missing].sort());
    assert.deepEqual(errors,[]);
    console.log('PASS no uncaught page errors');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode=1; });
