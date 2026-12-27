"""Run with Python and Playwright Chromium. All admin changes stay in a fresh context."""
import json
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check(page, url):
    def go(route):
        page.goto(url + '/index.html#/' + route)
        page.wait_for_selector('body[data-route="' + route.split('/')[0] + '"]')

    def save():
        page.click('form .btn.primary')
        assert 'บันทึกแล้ว' in page.inner_text('form [role=status]')

    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.route('https://**', lambda r: r.abort())
    page.route('**/js/dev-config.js', lambda r: r.fulfill(
        content_type='text/javascript', body="CM.devConfig = {passcode:'testonly'};"))
    go('cafe/th-1')
    page.click('.heartbtn')
    page.evaluate("CM.store.patch({favCafes:[...CM.store.get().favCafes, CM.data.CAFES[0].id]})")
    assert len(page.evaluate('CM.store.get().favCafes')) == 2
    go('dev')
    page.fill('#dvPass', 'testonly')
    page.click('[data-act=dv-login]')
    page.click('[data-act=dv-del-samples]')
    page.click('[data-act=dv-del-samples-do]')
    page.reload()
    assert page.evaluate('CM.store.get().favCafes') == ['th-1']
    print('PASS 1. Removing samples preserves nationwide favorites')

    go('dev/catalog-6401')
    view = page.locator('textarea[name="31"]')
    original = view.input_value()
    assert '\n' in original
    save()
    assert not page.evaluate('CM.store.get().dev.catalog')
    page.reload()
    assert view.input_value() == original
    print('PASS 7. Unchanged multiline view')

    go('cafe/th-2')
    page.wait_for_selector('.cafe-name')
    key = page.evaluate('CM.catalog.current.key')
    published = {key: {'11': 'Price v1', '14': 'Sunday'}}
    page.route('**/js/content.js', lambda r: r.fulfill(
        content_type='text/javascript', body='CM.content = ' + json.dumps({'catalog': published})))
    go('dev/catalog-2')
    page.reload()
    assert page.input_value('[name="11"]') == 'Price v1'
    page.fill('[name="6"]', 'A\nB')
    page.fill('[name="14"]', '')
    save()
    assert page.evaluate('k => CM.store.get().dev.catalog[k]', key) == {'6': 'A\nB', '14': None}
    published[key]['11'] = 'Price v2'
    page.reload()
    assert page.input_value('[name="11"]') == 'Price v2'
    assert page.input_value('[name="6"]') == 'A\nB'
    go('dev')
    with page.expect_download() as download:
        page.click('[data-act=dv-export]')
    exported = download.value.path().read_text(encoding='utf8').split('CM.content = ')[1]
    assert json.loads(exported.strip().rstrip(';'))['catalog'][key] == {
        '6': 'A\nB', '11': 'Price v2', '14': None}
    print('PASS 2. Export preserves updated price, multiline address and explicit clear')

    go('dev/catalog-1')
    page.fill('[name="6"]', 'editedXYZ')
    page.fill('[name="9"]', 'typeXYZ')
    page.locator('summary').filter(has_text='บรรยากาศและเมนู').click()
    page.fill('[name="23"]', 'ไม่เงียบ')
    save()
    page.evaluate("CM.store.patch({mood:{moods:['relax'],labels:[]}})")
    go('cafe/th-1')
    assert 'ข้อมูลร้าน' in page.inner_text('.cat-gauge')
    go('dev/catalog-1')
    page.locator('summary').filter(has_text='บรรยากาศและเมนู').click()
    page.fill('[name="23"]', 'ไม่เงียบ แต่ร่มรื่น')
    save()
    go('cafe/th-1')
    assert 'ตรง Mood' in page.inner_text('.cat-gauge')
    print('PASS 6. Negative and positive mood signals')

    page.evaluate("CM.store.patch({mood:{moods:['coffee'],labels:[]}})")
    for cafe in ['th-132644', 'th-135031']:
        go('cafe/' + cafe)
        assert 'ปิดกิจการ' in page.inner_text('.cat-profile')
        assert not page.locator('.cat-gauge, .cta-bar').count()
        assert 'cat-gauge' not in page.evaluate('CM.catalog.card(CM.catalog.current)')
    print('PASS 4. Closed cafe still accessible without match or directions')

    go('catalog')
    page.select_option('[name=province]', 'กระบี่')
    page.select_option('[name=district]', 'คลองท่อม')
    card = page.locator('.cat-list [href="#/cafe/th-1"]')
    for query in ['พรุเตย', 'editedXYZ', 'typeXYZ']:
        page.fill('input[type=search]', query)
        assert card.count() == (0 if query == 'พรุเตย' else 1), query
    print('PASS 5. Search uses edited address and type')

    card.click()
    page.wait_for_selector('.cc-top')
    top = page.locator('.cc-top').bounding_box()['y']
    for offline in [True, False, True]:
        page.context.set_offline(offline)
        page.wait_for_function("v => !!document.querySelector('#netBanner.show') === v", arg=offline)
        page.wait_for_function("""() => [...document.querySelectorAll('.cc-top .iconbtn')].every(b => {
            const r = b.getBoundingClientRect();
            return r.top >= document.querySelector('#netBanner').offsetHeight &&
                   b.contains(document.elementFromPoint(r.x + r.width/2, r.y + r.height/2));
        })""")
        if not offline:
            page.wait_for_function("y => document.querySelector('.cc-top').getBoundingClientRect().y === y", arg=top)
        heart = page.locator('.heartbtn')
        pressed = heart.get_attribute('aria-pressed')
        heart.click()
        assert heart.get_attribute('aria-pressed') != pressed
    page.click('.cc-top [data-act=back]')
    page.wait_for_selector('input[type=search]:enabled')
    assert card.is_visible()
    page.context.set_offline(False)
    print('PASS 8. Heart and back accessible offline and online')

    go('map/1')
    page.wait_for_selector('#mapCard h3')
    for action in ['selection', 'escape', 'back', 'button']:
        if action == 'escape':
            page.select_option('[name=province]', 'เชียงใหม่')
            page.select_option('[name=district]', 'เมืองเชียงใหม่')
            assert '4,878' in page.inner_text('#mapCount')
            page.locator('.cat-marker').first.dispatch_event('click')
        pin = page.wait_for_selector('.cat-marker')
        before = page.inner_text('#mapCount')
        page.click('[data-act=open-weather]')
        if action == 'escape':
            page.keyboard.press('Escape')
        elif action == 'back':
            page.evaluate('history.back()')
        else:
            page.locator('.sheet [data-act=close-sheet]').last.click()
        page.wait_for_function("!document.querySelector('.sheet') && !history.state?.cmSheet")
        assert pin.evaluate('el => el.isConnected') and page.inner_text('#mapCount') == before
        if action == 'selection':
            assert page.inner_text('#mapCard h3') == '108 คาเฟ่'
        else:
            assert page.input_value('[name=district]') == 'เมืองเชียงใหม่'
    print('PASS 3. Weather dismissal preserves map, filters and selection')
    assert not errors, errors


if __name__ == '__main__':
    root = Path(__file__).resolve().parents[1]
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=root)) as server, sync_playwright() as p:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = p.chromium.launch(executable_path=os.getenv('PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH'))
        try:
            check(browser.new_page(viewport={'width': 390, 'height': 844}, reduced_motion='reduce'),
                  f'http://127.0.0.1:{server.server_port}')
        finally:
            browser.close()
            server.shutdown()
