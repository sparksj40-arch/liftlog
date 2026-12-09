"""Update only V2.1 tests whose expected user-facing behavior intentionally changes in V2.2.
Refuse unknown source revisions. Run from a clean verified development checkout after applying the V2.2 patch.
Unrelated original tests remain untouched. This is not a test runner.
"""
from pathlib import Path
import hashlib
ROOT=Path(__file__).resolve().parents[1]

def blob_hash(data):
    return hashlib.sha1(f'blob {len(data)}\0'.encode()+data).hexdigest()

def migrate(path,sha,changes):
    p=ROOT/path
    raw=p.read_bytes()
    if blob_hash(raw)!=sha:
        raise RuntimeError(f'Unexpected test baseline: {path}; review rather than overwrite')
    s=raw.decode('utf-8')
    for old,new in changes:
        if old not in s:
            raise RuntimeError(f'Missing expected test text in {path}: {old[:80]}')
        s=s.replace(old,new)
    return p,s

adaptations=[]
adaptations.append(migrate('tests/backup-dashboard.test.js','ba85b5dc0ae1099761c94be984bce5d4c4555434',[
    ("['start-workout','new-note','new-meal']", "['start-workout','new-note','calendar']"),
    ("['calendar','bad','calendar','ai']", "['calendar','bad','calendar','new-meal','ai']"),
    ("await click('dashboard-toggle','calendar');await click('dashboard-up','calendar');await click('dashboard-toggle','start-workout');", "await click('dashboard-toggle','measurements');await click('dashboard-up','measurements');await click('dashboard-toggle','start-workout');"),
    ("['new-note','calendar','new-meal']", "['new-note','measurements','calendar']"),
    ("await click('dashboard-go','calendar');await click('dashboard-go','new-meal');assert.deepEqual(actions,['calendar','food']);", "await click('dashboard-go','calendar');await click('dashboard-go','measurements');assert.deepEqual(actions,['calendar','measurements']);"),
]))
adaptations.append(migrate('tests/browser_smoke.py','a0a0c01a69e5d13d596bc088ca7eb46566d8e14d',[
    ("name='Personal dashboard'", "name='Personal Dashboard'"),
    ("[data-x=\"dashboard-toggle\"][data-id=\"calendar\"]", "[data-x=\"dashboard-toggle\"][data-id=\"measurements\"]"),
    ("[data-x=\"dashboard-up\"][data-id=\"calendar\"]", "[data-x=\"dashboard-up\"][data-id=\"measurements\"]"),
    ("['start-workout','new-note','calendar','new-meal']", "['start-workout','new-note','measurements','calendar']"),
    ("['start-workout','new-note','new-meal']", "['start-workout','new-note','calendar']"),
    ("[data-x=\"dashboard-go\"][data-id=\"calendar\"]').wait_for(state='detached')", "[data-x=\"dashboard-go\"][data-id=\"measurements\"]').wait_for(state='detached')"),
    ("page.locator('.dashboard-home')", "page.locator('#nav [data-v=dashboard]')"),
    ("page.get_by_role('button',name='Measurements Check-ins and history').click()", "page.locator('.dashboard-tile[data-v=workout]').click();page.locator('#nav [data-v=measurements]').click()"),
    ("page.locator('#nav [data-v=dashboard]').click();page.locator('[data-x=\"dashboard-go\"][data-id=\"new-meal\"]').click();page.locator('#food-description').fill('Synthetic meal');page.locator('#food-calories').fill('333');page.locator('#food-samsungCalories').fill('330');page.locator('[data-x=\"food-save\"]').click();page.locator('#food-list').get_by_text('Synthetic meal',exact=True).wait_for();print('PASS food save')", "page.locator('#nav [data-v=dashboard]').click();assert page.locator('[data-v=food],[data-id=new-meal]').count()==0;page.evaluate(\"\"\"async()=>{let S=await import('./storage.js'),X=await import('./extensions.js'),C=await import('./core.js');let d=await S.load();X.confirmedFood(d,{id:'synthetic-food',kind:'food',approval:'APPROVED',payload:{date:C.dayKey(),description:'Synthetic meal',calories:333,samsungEntered:true,samsungCalories:330,userConfirmed:true}});await S.save(d)}\"\"\");page.reload();page.get_by_role('heading',name='Personal Dashboard').wait_for();assert page.evaluate(\"\"\"async()=>{let S=await import('./storage.js'),X=await import('./extensions.js');return X.extRecords(await S.load(),'food:').some(f=>f.description==='Synthetic meal')}\"\"\");print('PASS hidden Food Log records retained')"),
    ("page.get_by_role('button',name='Planner Notes, tasks and reminders').click()", "page.locator('.dashboard-tile[data-v=calendar]').click();page.locator('#nav [data-v=planner]').click()"),
    ("page.get_by_role('button',name='Subscriptions Renewals and cancellations').click()", "page.locator('.dashboard-tile[data-v=calendar]').click();page.locator('#nav [data-v=subscriptions]').click()"),
    ("page.locator('#sub-amount').fill('12');", "page.locator('#sub-amount').fill('12');page.locator('#sub-currency').fill('USD');"),
    ("page.locator('[data-act=\"nav\"][data-v=\"subscriptions\"]').click()", "page.locator('.dashboard-tile[data-v=calendar]').click();page.locator('#nav [data-v=subscriptions]').click()"),
    ("page.get_by_role('button',name='LiftLog Training, recovery and progress').click()", "page.locator('.dashboard-tile[data-v=workout]').click()"),
]))
adaptations.append(migrate('tests/browser_upgrade.py','571b609454c22797565dd9a1b8be623b331ccaa8',[
    ('page.locator(".dashboard-home").wait_for()', 'page.locator("#nav [data-v=dashboard]").wait_for()'),
    ('name="Personal dashboard"','name="Personal Dashboard"'),
    ('viewport={"width":390,"height":844}', 'viewport={"width":390,"height":844},timezone_id="America/Detroit"'),
    ('actual V2.0 to V2.1 service worker upgrade', 'actual V2.0 to V2.2 service worker upgrade'),
]))
adaptations.append(migrate('tests/gmail.test.js','725f5521129068a232496cb8051c9ae01138880b',[
    ("assert.equal(p.company,'Example Labs');", "assert.equal(p.company,'Example Running Pass');assert.equal(p.billingCompany,'Google Play');assert.match(p.identityStatus,/verify/);"),
]))
adaptations.append(migrate('tests/integration-safety.test.js','1ad7739ea3d1b13204f81fc6feded8d05ec11bcf',[
    ('new candidate requires verification and currency, rejects ambiguous or stale evidence','new candidate allows unknown currency, requires review and rejects ambiguous or stale evidence'),
    ('assert.throws(()=>P.saveSubscription(d,r.draft),/Invalid subscription/);', "assert.equal(P.saveSubscription(d,r.draft).currency,'');assert.deepEqual(P.monthlyTotals([r.draft]),{});assert.throws(()=>P.saveSubscription(d,{...r.draft,currency:'US'}),/three-letter/);"),
    ("assert.equal(requestOptions.prompt,'select_account');", "assert.equal(requestOptions.prompt,'');"),
]))
for p,s in adaptations:
    p.write_text(s,encoding='utf-8')
    print('Adapted',p.relative_to(ROOT))
