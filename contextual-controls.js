const PREFIX = "TouchBarLiving.Context.";
const GROUP = "Touch Bar Context Controls";
const MODIFIERS = {shift:[56,60], command:[55,54], option:[58,61], control:[59,62], fn:[63]};
const SLOTS = 8;
const get = name => get_string_variable({variable_name: PREFIX+name});
const set = (name, value) => set_string_variable({variable_name:PREFIX+name,to:value});
const nap = ms => new Promise(resolve => setTimeout(resolve,ms));
const inGroup = group => group === GROUP || group === contextGroupID;
const action = (type, fields = {}) => trigger_action({json:JSON.stringify({BTTPredefinedActionType:type,...fields}),wait_for_reply:false});
const activeApp = () => get_string_variable({variable_name:"BTTActiveAppBundleIdentifier"});
const helperRoot = contextRoot;
const rgba = /^\d{1,3},\s*\d{1,3},\s*\d{1,3},\s*255$/;
function safeJSON(input, alternative) {
    try { return JSON.parse(input) ?? alternative; } catch (_) { return alternative; }
}
function localJSON(name) {
    try { return safeJSON(readFile(helperRoot + "/" + name, false), {}); } catch (_) { return {}; }
}
function settings() {
    const cached=globalThis.touchBarContextSettings;
    if (cached?.until > Date.now()) return cached.value;
    const base = localJSON("contextual-controls.default.json");
    const edits = localJSON("contextual-controls.json");
    const result = {...base,...edits, profiles:{...base.profiles}};
    for (const [id, profile] of Object.entries(edits.profiles || {})) {
        result.profiles[id] = profile && typeof profile==="object" && typeof base.profiles?.[id]==="object"
            ? {...base.profiles[id],...profile} : profile;
    }
    result.delayMs = Math.min(1500,Math.max(160,Number(result.delayMs) || 250));
    const choices = MODIFIERS[result.modifier] || MODIFIERS.shift;
    result.keys = result.side === "left" ? choices.slice(0,1) : result.side === "right" ? choices.slice(1) : choices;
    globalThis.touchBarContextSettings={value:result,until:Date.now()+2500};
    return result;
}
async function pressed() {
    const value = await get_string_variable({variable_name:"currently_pressed_keyboard_keys"});
    return String(value || "").split(",").map(key=>key.trim()).filter(key=>/^\d+$/.test(key)).map(Number);
}
const includesKey = (keys, settings) => keys.some(key => settings.keys.includes(key));
const eligible = (keys, settings) => includesKey(keys,settings) && keys.every(key=>settings.keys.includes(key));
function excluded(settings, app) {
    return !app || (Array.isArray(settings.exclusions) && settings.exclusions.includes(app));
}
function lookup(cfg, app) {
    const p = cfg.profiles[app];
    const alias = typeof p === "string" ? cfg.profiles[p] : p;
    return alias || (cfg.fallback ? cfg.profiles[cfg.fallback] : null);
}
function control(row) {
    if (!Array.isArray(row) || row.length<3 || row[3]?.hidden===true) return null;
    return {label:String(row[0]).slice(0,24), icon:String(row[1]), act:row[2], meta:row[3] || {}};
}
async function viewState() { return safeJSON(await get("view"),null); }
const truth = value => value===true || value===1 || value==="1" || value==="true";
async function status(path) {
    try {
        const response = await Promise.race([
            callBTT("get_menu_item_details",{item_path:path}),nap(180).then(()=>null)
        ]);
        const value = typeof response==="string" ? safeJSON(response,null) : response;
        if (!value || typeof value!=="object") return null;
        const enabled=value.enabled ?? value.isEnabled ?? value.AXEnabled;
        if (value.available===false || !truth(enabled)) return null;
        return {checked:truth(value.checked ?? value.isChecked ?? value.AXMenuItemMarkChar),path};
    } catch (_) { return null; }
}
async function firstMenu(paths) {
    const candidates = await Promise.all(paths.map(status));
    return candidates.find(Boolean);
}
async function resolve(item, enriched, windowTitle) {
    if (item.meta.markdown && !/\.md(?:x|own)?(?:[\s)—\]-]|$)/i.test(windowTitle)) return null;
    if (item.meta.requiresMenu) {
        if (!enriched || !await firstMenu(item.meta.requiresMenu)) return null;
    }
    if (item.meta.toggle) {
        if (enriched) item.isOn=truth(await get_number_variable({variable_name:item.meta.toggle}))
            || truth(await get_string_variable({variable_name:item.meta.toggle}));
    }
    const binding=item.act;
    if (binding.variants) {
        if (enriched) {
            const available=await Promise.all(binding.variants.map(async variant=>({variant,result:await firstMenu(variant.menu)})));
            const matched=available.find(choice=>choice.result);
            if (matched) {
                const {variant,result}=matched;
                return {...item,label:variant.label,icon:variant.icon,isOn:variant.active,
                    act:{...variant,menu:[result.path]}};
            }
        }
        if (binding.fallback) return resolve({...item,act:binding.fallback},enriched,windowTitle);
        return null;
    }
    if (binding.menu) {
        if (!enriched) return null;
        const result=await firstMenu(binding.menu);
        if (!result) return null;
        item.isOn=result.checked;
        item.act={...binding,menu:[result.path]};
    }
    return item;
}
async function makeView(cfg, app, mode = "app", page = 0, enriched = false) {
    const profile = lookup(cfg, app);
    if (!profile) return null;
    const rows = (mode==="window" ? cfg.windowButtons : profile.buttons) || [];
    const context=safeJSON(await get_string_variable({variable_name:"LocalTouchBarMonitor.livingContext"}),{});
    const count=Number(context.monitors) || 0;
    const list = rows.map(control).filter(item=>item && (!item.meta.external || count>0));
    // Only file extension information is used. Keep the window title out of the saved view.
    const title = list.some(item=>item.meta.markdown) ?
        await get_string_variable({variable_name:"BTTActiveWindowTitle"}) || "" : "";
    const items = (await Promise.all(list.map(item=>resolve(item,enriched,title)))).filter(Boolean);
    const pages = Math.max(1,Math.ceil(items.length/SLOTS));
    const index = Math.min(Math.max(0,page),pages-1);
    const accent = rgba.test(profile.accent) ? profile.accent : "193, 205, 222, 255";
    const registry = localJSON("Context Icons/index.json");
    const bundleIcon = mode!=="window" && registry[app] ? helperRoot+"/Context Icons/"+registry[app] : "";
    const displayItems=items.length || mode==="window" || !enriched || !cfg.fallback || profile===cfg.profiles[cfg.fallback]
        ? items : (await Promise.all((cfg.profiles[cfg.fallback]?.buttons || []).map(control).filter(Boolean)
            .map(item=>resolve(item,false,"")))).filter(Boolean);
    const finalPages=Math.max(1,Math.ceil(displayItems.length/SLOTS));
    return {app,mode,page:index,pages:finalPages,items:displayItems.slice(index*SLOTS,(index+1)*SLOTS),keys:cfg.keys,
        name:mode==="window"?"Windows":profile.name,icon:mode==="window"?"macwindow.on.rectangle":profile.icon,
        image:bundleIcon,hasWindows:cfg.windowManagement!==false,accent};
}
async function publish(view) {
    await set("view",JSON.stringify(view));
    for (const uuid of contextWidgetIDs) refresh_widget({uuid});
}
async function redraw(cfg, app, mode = "app", page = 0, enriched = true) {
    if (excluded(cfg,app)) return false;
    const view = await makeView(cfg,app,mode,page,enriched);
    if (!view) return false;
    await publish(view);
    return true;
}
async function refreshActive(cfg, app, mode="app", page=0) {
    const token=await get("active");
    if (!token) return;
    const view=await makeView(cfg,app,mode,page,true);
    if (view && await get("active")===token && await activeApp()===app) await publish(view);
}
async function hide() {
    const previous = await get("previous");
    await set("candidate","");
    await set("active","");
    await set("previewUntil","");
    await set("confirm","");
    if (!inGroup(await get_active_touch_bar_group())) return;
    const since = Number(await get("pauseAt")) || Date.now();
    const total = Number(await get("paused")) || 0;
    await set("paused",String(total+Math.max(0,Date.now()-since)));
    await set("resume",JSON.stringify({from:since,to:Date.now(),total:total+Math.max(0,Date.now()-since)}));
    // Closing can pop back to the prior folder. Re-open only if this BTT build returned to root.
    await action(191);
    await nap(32);
    const restored = await get_active_touch_bar_group();
    if (previous && previous !== restored && !restored) await action(205,{BTTOpenGroupWithName:previous});
}
async function down(code) {
    const cfg = settings();
    if (cfg.enabled!==true || !cfg.keys.includes(code)) return;
    if (await get("active") || await get("candidate")) return;
    if (Number(await get_number_variable({variable_name:"BTTTouchBarVisible"}))!==1) return;
    const began=Date.now(), token=String(began)+"-"+code;
    await set("candidate",token);
    try {
        // Sample transient pressed-key state only while a hold is being considered.
        do {
            const keys = await pressed();
            if (await get("candidate")!==token || !includesKey(keys,cfg)
                || (cfg.suppressWhileTyping!==false && !eligible(keys,cfg))) return;
            const remaining=cfg.delayMs-(Date.now()-began);
            if(remaining<=0) break;
            await nap(Math.min(28,remaining));
        } while (true);
        const app=await activeApp();
        if (!await redraw(cfg,app,"app",0,false)) return;
        if (await get("candidate")!==token || !includesKey(await pressed(),cfg)) return;
        const old=await get_active_touch_bar_group();
        if (inGroup(old)) return;
        await set("previous",old || "");
        await set("pauseAt",String(Date.now()));
        await set("active",token);
        if (await get("candidate")!==token || !includesKey(await pressed(),cfg)) { await hide(); return; }
        await action(205,{BTTOpenGroupWithName:GROUP});
        await nap(26);
        if (!includesKey(await pressed(),cfg)) await hide();
        else await refreshActive(cfg,app);
    } finally {
        if (await get("candidate")===token) await set("candidate","");
    }
}
async function up(code) {
    const cfg=settings();
    if (!cfg.keys.includes(code)) return;
    if (includesKey((await pressed()).filter(key=>key!==code),cfg)) return;
    await hide();
}
async function sync() {
    if (!await get("active") || !inGroup(await get_active_touch_bar_group())) return;
    const cfg=settings(), app=await activeApp();
    if (cfg.enabled!==true || excluded(cfg,app) || !includesKey(await pressed(),cfg)) return hide();
    const current=await viewState();
    if (current?.app!==app) {
        await set("confirm","");
        if (!await redraw(cfg,app,"app",0,false)) await hide();
        else await refreshActive(cfg,app);
    }
}
const VIRTUAL = {a:0,s:1,d:2,f:3,h:4,g:5,z:6,x:7,c:8,v:9,b:11,q:12,w:13,e:14,r:15,y:16,t:17,
    "1":18,"2":19,"3":20,"4":21,"6":22,"5":23,"=":24,"9":25,"7":26,"-":27,"8":28,"0":29,
    "]":30,o:31,u:32,"[":33,i:34,p:35,return:36,l:37,j:38,"'":39,k:40,";":41,"\\":42,",":43,"/":44,
    n:45,m:46,".":47,tab:48,space:49,"`":50,backspace:51,escape:53,left:123,right:124,down:125,up:126,home:115,end:119,
    pageup:116,pagedown:121,delete:117, f1:122,f2:120,f3:99,f4:118,f5:96,f6:97,f7:98,f8:100,f9:101,f10:109,f11:103,f12:111};
const MOD_CODES = {cmd:55,command:55,shift:56,option:58,opt:58,alt:58,ctrl:59,control:59,fn:63};
function shortcut(value) {
    const parts=String(value).toLowerCase().split("+").map(x=>x.trim());
    const key=VIRTUAL[parts.pop()];
    const modifiers=parts.map(x=>MOD_CODES[x]);
    if(key===undefined || modifiers.some(x=>x===undefined)) return null;
    return [...new Set(modifiers)].sort((a,b)=>b-a).concat(key).join(",");
}
function quote(value) { return "'" + String(value).replace(/'/g, "'\\''") + "'"; }
function layout(kind) {
    const common={BTTMoveResizeVersion:3,BTTActiveOrHoveredWindow:0,BTTOriginDisplay:1,
        BTTUseVisibleFrame:1,BTTConstrainToScreen:1,BTTReferenceKind:0};
    if(kind==="prevScreen" || kind==="builtIn") return {...common,BTTScreensToMove:kind==="builtIn"?-4:1,BTTDirectionToMove:6};
    if(kind==="left70"||kind==="right70") {
        const anchor=kind==="left70"?1:2;
        return {...common,BTTScreensToMove:0,BTTChangeXOrigin:1,BTTChangeYOrigin:1,
            BTTOriginToUse:anchor,BTTScreenOrigin:anchor,BTTChangeWindowWidth:1,BTTChangeWidthRelative:1,
            BTTNewWindowWidthRelative:70,BTTChangeWindowHeight:1,BTTChangeHeightRelative:1,
            BTTNewWindowHeightRelative:100,BTTToggleRestore:1};
    }
    return null;
}
async function invoke(binding, app) {
    if (binding.key) {
        const keys = shortcut(binding.key);
        if (keys) await action(264,{BTTShortcutToSend:keys,
            BTTAdditionalActionData:{BTTActionSendKeyboardShortcutIncludeCurrentModifiers:false}});
    } else if (binding.menu) {
        const selected=await firstMenu(binding.menu);
        if (selected && await activeApp()===app) await action(124,{BTTMenubarPath:selected.path});
    } else if (binding.copyURL) {
        const current=await get_string_variable({variable_name:"active_website_url"});
        if (await activeApp()!==app) return;
        if (typeof current==="string" && /^[a-z][a-z0-9+.-]*:\/\//i.test(current)) {
            await callBTT("set_clipboard_content",{content:current,format:"public.utf8-plain-text"});
        } else {
            await invoke({key:"cmd+l"},app);
            await nap(85);
            if (await activeApp()!==app) return;
            await invoke({key:"cmd+c"},app);
            await nap(30);
            if (await activeApp()===app) await invoke({key:"escape"},app);
        }
    } else if (binding.open==="downloads" || binding.open==="airdrop") {
        if (binding.open==="downloads") await runShellScript({script:'/usr/bin/open "$HOME/Downloads"'});
        else {
            await action(49,{BTTLaunchPath:"com.apple.finder"});
            await nap(230);
            if (await activeApp()==="com.apple.finder") await invoke({key:"cmd+shift+r"},"com.apple.finder");
        }
    } else if (binding.layout) {
        const config=layout(binding.layout);
        if (config) await action(251,{BTTActionMoveResizeConfig:JSON.stringify(config)});
    } else if (typeof binding.named === "string") {
        await callBTT("trigger_named_async_without_response",{trigger_name:binding.named});
    } else if (Number.isInteger(binding.btt)) {
        await action(binding.btt,binding.data || {});
    }
}
async function button(slot) {
    if (!await get("active") || !inGroup(await get_active_touch_bar_group())) return;
    const cfg=settings(), view=await viewState(), app=await activeApp();
    if (!view || view.app!==app) return sync();
    if (!includesKey(await pressed(),cfg)) return hide();
    if (slot==="window") return redraw(cfg,app,view.mode==="window"?"app":"window",0);
    if (slot==="more") return redraw(cfg,app,view.mode,(view.page+1)%view.pages);
    const item=view.items[slot];
    if (!item) return;
    if (item.act.confirm) {
        const prior=safeJSON(await get("confirm"),{});
        const signature=app+":"+slot+":"+String(item.act.menu);
        if (prior.signature!==signature || prior.until<Date.now()) {
            await set("confirm",JSON.stringify({signature,until:Date.now()+5000}));
            view.items[slot]={...item,label:"Confirm",isOn:true};
            await publish(view);
            return;
        }
        await set("confirm","");
    }
    if (await activeApp()===app && inGroup(await get_active_touch_bar_group())) {
        await invoke(item.act,app);
        if (item.meta.toggle || item.act.menu) {
            await nap(100);
            await refreshActive(cfg,app,view.mode,view.page);
        }
    }
}
async function contextDispatch(event) {
    if (event.type==="down") return down(event.code);
    if (event.type==="up") return up(event.code);
    if (event.type==="app") return sync();
    if (event.type==="reset") return hide();
    if (event.type==="tap") return button(event.slot);
    if (event.type==="preview") {
        // A preview fixes the requested profile and has no actionable buttons.
        if (await get("active") || inGroup(await get_active_touch_bar_group())) return;
        const cfg=settings(), override=await get("previewApp");
        await set("previewApp","");
        const app=override && Object.hasOwn(cfg.profiles,override) ? override : await activeApp();
        if (!await redraw(cfg,app,await get("previewMode")==="window"?"window":"app",0,!override)) return;
        await set("previewMode","");
        await set("previous",await get_active_touch_bar_group() || "");
        await set("pauseAt",String(Date.now()));
        await set("previewUntil",String(Date.now()+4500));
        await action(205,{BTTOpenGroupWithName:GROUP});
    }
}
