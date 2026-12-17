"""Offline desktop UI contract. Run: CHROMIUM=/path/to/chrome python tests/calendar_desktop_editions.py
Requires Python 3.10+ and playwright. Never contacts real APIs or reads a user profile.
"""
from playwright.sync_api import sync_playwright
from pathlib import Path
from urllib.parse import urlparse
import datetime as dt, json, os
errors=[]
BASE=Path(__file__).resolve().parents[1]/"web"
DAYS='life_hub_days_matter_v1';PREF='life_hub_days_pref_v1';CATS='life_hub_days_cats_v1';ED='life_hub_days_edition_v1'
def serve(r):
 p=urlparse(r.request.url).path
 if p=='/oil/api/session':return r.fulfill(json=dict(ok=True,key='sample',token='fixture',expiresIn=7200))
 if p.startswith('/oil/api/weather'):return r.fulfill(json={'city':'济南','current':{'temp':2,'icon':'sun','text':'晴','high':6,'low':-5,'humidity':21}})
 if p.startswith('/oil/api/quote'):return r.fulfill(json={'text':'慢慢来，比较快。'})
 f=BASE/p.removeprefix('/oil/')
 if r.request.url.startswith('https://widget.test/oil/') and f.is_file() and f.resolve().is_relative_to(BASE):return r.fulfill(path=f)
 return r.fulfill(status=404,json={})
def launch(pw,edition='A',size=(640,516),dock="moyu",desktop=True):
 browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
 page=browser.new_page(viewport={'width':size[0],'height':size[1]},locale="zh-CN",timezone_id="Asia/Shanghai")
 page.set_default_timeout(3500)
 page.route('**/*',serve)
 page.on('pageerror',lambda error:errors.append(str(error)))
 page.on("console",lambda msg:print(msg.text[:160]) if msg.type=="error" and "404" not in msg.text else None)
 page.clock.set_fixed_time(dt.datetime.fromisoformat('2026-12-17T14:10:00+08:00'))
 evs=[]
 for i,(title,emoji,at,cat,color,delta) in enumerate([("提交项目周报","📄","16:30","work","emerald",0),("去球馆打羽毛球","🏸","19:00","life","purple",0),("整理出行清单","💼","10:00","life","blue",2),("给家人寄礼物","🎁","15:30","life","rose",5),("元旦 · 新年计划","🎆","00:00","anniversary","teal",15),("设计评审会","💻","10:30","work","",0),("自定义测试","🥞","10:30","custom","",20)]):
  evs.append(dict(id=f"fixture-{i}",title=title,emoji=emoji,time=at,date=str(dt.date(2026,12,17)+dt.timedelta(days=delta)),cat=cat,pinned=i==0,color=color,completed=i==5,completedAt=1797478800000 if i==5 else None,repeat="none",remind=False,desc=""))
 setup={DAYS:json.dumps(evs,ensure_ascii=False),CATS:json.dumps([dict(name='自定义',id='custom',icon='🥞',color='purple')]),PREF:json.dumps(dict(theme="paper",calDock=dock,autoSync=False))}
 if edition:setup[ED]=edition
 page.add_init_script(("window.desktopWidget={isDesktop:true,getDaysState:async()=>({daysW:640,daysH:516,daysOpacity:1})};" if desktop else "")+'if(!localStorage.getItem("'+DAYS+'"))Object.entries('+json.dumps(setup)+').forEach(([k,v])=>localStorage.setItem(k,v));')
 page.goto("https://widget.test/oil/days.html")
 page.wait_for_timeout(175)
 return browser,page

def check_modal(p,edition):
    bounds=p.locator('.dm-sheet').evaluate("""e => {
        const r=e.getBoundingClientRect(), f=e.querySelector('.dm-sheet-f').getBoundingClientRect();
        const body=e.querySelector('.dm-sheet-b');
        if (getComputedStyle(body).scrollbarWidth !== "auto" ||
            getComputedStyle(body, "::-webkit-scrollbar").width !== "2px")
            throw new Error("native scrollbar overrode the calendar");
        const before = f.top;
        body.scrollTop=body.scrollHeight;
        const after=e.querySelector('.dm-sheet-f').getBoundingClientRect().top;
        body.scrollTop=0;
        return [r.left,r.right,r.top,r.bottom,f.bottom,after-before,body.scrollWidth-body.clientWidth];
    }""")
    left,right,top,bottom,footer,moved,extra=bounds
    width,height=p.viewport_size.values()
    assert extra<=3 and abs(moved)<1 and 0<=top<=bottom<=height+1 and 0<=left<right<=width+1 and footer<=bottom+1,(edition,p.viewport_size,bounds)
    if edition!='B':
        assert abs(width-left-right)<=3 and abs(height-top-bottom)<=3,(edition,bounds)
    else:
        assert width-right<=2,bounds

def views(p,edition):
    L=p.locator
    click=lambda selector:L(selector).first.click()
    close=lambda:click('.dm-sheet-x')
    assert L('html').get_attribute('data-calendar-edition')==edition
    for size in [(240,260),(380,490),(571,460),(820,610),(640,516)]:
        p.set_viewport_size(dict(zip(('width','height'),size)))
        assert p.evaluate('document.body.scrollWidth<=innerWidth && document.body.scrollHeight<=innerHeight')
        click('[data-act=settings]')
        check_modal(p,edition)
        for tab in ['字体','背景','窗口','同步与提醒','布局']:
            click('[data-ce-tab="'+tab+'"]')
            assert L('[data-ce-group="'+tab+'"]:visible').count(),(edition,tab,size)
        close()
        click('.dm-foot [data-act=add]')
        click('.ce-folds summary')
        check_modal(p,edition)
        close()
        click('[data-open-id="fixture-0"]')
        check_modal(p,edition)
        click('[data-ev-del]')
        click('[data-ce-close]')
        close()
        click('[data-act=add-cat]')
        click('details summary')
        L('[data-cat-form] button[type=submit]').wait_for()
        check_modal(p,edition)
        close()
        click('[data-cal-date="2026-12-17"]')
        check_modal(p,edition)
        close()
        click('[data-act=sync]')
        click('[data-ce-close]')
        click('[data-ce-weather]')
        assert '2°C' in L('.ce-prompt').inner_text()
        click('[data-ce-close]')
        click('[data-view=timeline]')
        assert L('.dm-tl-ic svg').first.is_visible()
        click('[data-view=card]')
        assert L('.dm-sq-tag svg').first.is_visible()
        click('[data-view=calendar]')
    if edition=='C':
        click('[data-ce-month]')
        assert L('.dm-dcell').count()>=35
        click('[data-ce-month]')
        assert L('.ce-week button').count()==7
    click('[data-act=hide]')
    click('[data-ce-close]')
    click('[data-act=toggle-search]')
    L('[data-search-inp]').fill('不可能匹配')
    L('.ce-empty').wait_for()
    click('[data-act=clear-search]')
    click('[data-act=settings]')
    for layout in ('side','classic','split'):
        click('[data-dm-layout="'+layout+'"]')
        for dock in ('day','alarm','year','none','moyu'):
            click('[data-dm-dock="'+dock+'"]')
            assert L('.ce-board.ce-'+layout+'[data-ce-dock="'+dock+'"]').count(),(edition,dock,layout)
    close()
    click('.dm-foot [data-act=add]')
    title=L('[data-ev-form] [name=title]')
    title.fill('校验自定义')
    click('[data-ce-cat=custom]')
    click('.ce-folds summary')
    for group in L('[data-icon-tab]').all():
        group.click()
        assert L('[data-pick-icon] svg').count()==L('[data-pick-icon]').count()==8,(group.inner_text(), L('[data-pick-icon]').all_inner_texts())
        click('[data-pick-icon]')
    click('[data-pick-color=rose]')
    L('[data-icon-custom]').fill('🥞')
    click('.ce-folds details:nth-child(2) summary')
    L('[name=repeat]').select_option('lunar-yearly')
    p.evaluate("window.dispatchEvent(new Event('daysmatter:changed'))")
    assert title.input_value()=='校验自定义'
    click('[data-ev-form] button[type=submit]')
    evs=json.loads(p.evaluate('(key)=>localStorage.getItem(key)',DAYS))
    ev=next(e for e in evs if e['title']=='校验自定义')
    assert ev['cat']=='custom' and ev['emoji']=='🥞' and ev['color']=='rose' and ev['repeat']=='lunar-yearly',ev
    if L('[data-continue-today]').count():click('[data-continue-today]')
    click('[data-open-id="fixture-0"]')
    click('[data-ev-edit]')
    assert title.input_value()=='提交项目周报'
    click('[data-modal-close]')
    if L('[data-dm-modal]').count():close()
    click('.ce-agenda [data-ev-done="fixture-0"]')
    click('[data-act=open-history]')
    click('[data-ev-undone="fixture-0"]')
    click('[data-view=calendar]')
    assert L('[data-ev-done="fixture-0"]').count()
    click('[data-act=add-cat]')
    click('[data-del-cat=custom]')
    click('[data-ce-close]')
    assert L('[data-del-cat=custom]').count()
    close()
    assert not errors,errors
    print(edition,'5 sizes / 15 layouts and docks / dialogs, icons, create, complete and restore OK')

def switch(p):
    data=lambda:p.evaluate('(keys)=>keys.map(k=>localStorage.getItem(k))',[DAYS,CATS,PREF])
    base=data()
    p.locator('[data-act=settings]').click()
    for value in ['B','C','classic','A']:
        p.locator('[data-ce-edition='+value+']').click()
        assert data()==base,(value,'write on theme change')
        p.reload()
        p.locator('[data-act=settings]').click()
        assert p.locator('[data-ce-edition='+value+']').get_attribute('aria-pressed')=='true',value
        assert data()==base,(value,'write on reload')
    assert not errors,errors
    print('Default A, B/C, classic and reload preserve event/category/settings bytes')

if __name__=='__main__':
    with sync_playwright() as pw:
        b,p=launch(pw,None)
        switch(p)
        b.close()
        for edition in 'ABC':
            b,p=launch(pw,edition)
            views(p,edition)
            b.close()
        b,p=launch(pw,'C',desktop=False)
        assert not p.locator('[data-calendar-edition],.ce-board').count()
        b.close()
        assert not errors,errors
        print('Website fallback OK')
