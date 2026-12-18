import json
import uuid
from pathlib import Path

CONTEXT_GROUP = 'Touch Bar Context Controls'
NS = uuid.UUID('7D526DC2-F495-440E-A255-0C220AF46DC8')
WIDGETS = 8

def uid(name):
    return str(uuid.uuid5(NS, name)).upper()

def js_action(destination, event):
    widget_ids = [uid(f'tile-{i}') for i in ['icon', *range(WIDGETS), 'window', 'more']]
    prefix = (
        f'const contextRoot={json.dumps(str(destination))};'
        f'const contextGroupID={json.dumps(uid("group"))};'
        f'const contextWidgetIDs={json.dumps(widget_ids)};'
    )
    dispatcher = json.dumps(f'contextDispatch({json.dumps(event)});')
    script = f'''(async () => {{
        try {{
            const source = readFile({json.dumps(str(destination / 'contextual-controls.js'))},false);
            if (source) await eval({json.dumps(prefix)} + "\\n" + source + "\\n" + {dispatcher});
        }} finally {{ returnToBTT(""); }}
    }})()'''
    return {'BTTPredefinedActionType':281, 'BTTPredefinedActionName':'Run Real JavaScript',
            'BTTRealJavaScriptString':script, 'BTTEnabled':1, 'BTTEnabled2':1, 'BTTOrder':0}

def trigger(key, kind, scope, name, **fields):
    return dict(BTTUUID=uid(key), BTTTriggerType=kind, BTTTriggerClass=scope,
                BTTTriggerTypeDescription=name, BTTEnabled=1, BTTEnabled2=1,
                BTTPredefinedActionType=366, **fields)

def sequence(destination, label, code, is_down):
    down = int(is_down)
    event = dict(BTTKEYCode=code,BTTKEYRequired=1,BTTKEYCharacter=label)
    if down:
        event.update(BTTKEYDown=1,BTTKEYOrderRelevant=1)
    keys = dict(BTTPauseBetween=0.3,BTTKeySequenceAllowContinueFor=0,
                BTTCharactersToDeleteAfterwards=0,BTTKeyCount=1,BTTKeySequenceMixedKeys=[event])
    keys['BTTKeySequenceDownKeys' if down else 'BTTKeySequenceUpKeys']=[event]
    name = f'Context controls · {label} {"down" if down else "up"}'
    return trigger(f'key-{code}-{down}',624,'BTTTriggerTypeKeySequence',name,
                   BTTKeySequence=keys,BTTNotes=name,BTTNotesInsteadOfDescription=1,
                   BTTActionsToExecute=[js_action(destination,dict(type='down' if down else 'up',code=code))])

def context_other(destination, key, kind, name, event):
    fields = {'BTTActionsToExecute':[js_action(destination,event)]}
    if kind==643: fields['BTTTriggerName']=name
    return trigger(key,kind,'BTTTriggerTypeOtherTriggers',name,**fields)

def controls(destination, prototype=False, poll_source=""):
    callbacks=[]
    for order, slot in enumerate(['icon',*range(WIDGETS),'window','more']):
        token=f'contextualTile{order}'
        is_status = slot=='icon'
        script = f'''async function {token}() {{
            const slot={json.dumps(slot)};
            const base="TouchBarLiving.Context.";
            let panel;
            try {{panel=JSON.parse(await get_string_variable({{variable_name:base+"view"}}));}} catch(_){{return "";}}
            if (!panel) return "";
            const accent=panel.accent;
            if (slot==="icon") {{
                const monitor = globalThis.bttContextMonitor ??= {{at:0,polling:false,appAt:0}};
                const now=Date.now();
                if (now-monitor.at>=1000 && !monitor.polling && typeof poll==="function") {{
                    monitor.at=now;
                    monitor.polling=true;
                    void poll().catch(()=>{{}}).finally(()=>{{monitor.polling=false;}});
                }}
                const preview=Number(await get_string_variable({{variable_name:base+"previewUntil"}})) || 0;
                const active=await get_string_variable({{variable_name:base+"active"}});
                const keys=await get_string_variable({{variable_name:"currently_pressed_keyboard_keys"}});
                const codes=String(keys||"").split(",").filter(x=>x.trim()).map(Number);
                if (preview ? now>preview : !active || !codes.some(code=>panel.keys?.includes(code))) {{
                    await set_string_variable({{variable_name:base+"previewUntil",to:""}});
                    trigger_named_async_without_response({{trigger_name:"Touch Bar Context · Close"}});
                }}
                if (!preview && active && now-monitor.appAt>=375) {{
                    monitor.appAt=now;
                    const front=await get_string_variable({{variable_name:"BTTActiveAppBundleIdentifier"}});
                    if (front && front!==panel.app) trigger_named_async_without_response({{trigger_name:"Touch Bar Context · Refresh"}});
                }}
                return JSON.stringify({{text:"",icon_path:panel.image || undefined,
                    sf_symbol_name:panel.image ? undefined : panel.icon || "command",font_color:accent}});
            }}
            if(slot==="window") return JSON.stringify({{text:panel.hasWindows ? (panel.mode==="window"?"Back":"Windows"):"",
                sf_symbol_name:panel.hasWindows ? (panel.mode==="window"?"chevron.backward":"macwindow.on.rectangle"):undefined,
                font_color:accent,background_color:panel.hasWindows?"28, 34, 44, 255":"0, 0, 0, 255"}});
            if(slot==="more") return JSON.stringify({{text:panel.pages>1 ? (panel.page===0?"More":"Back"):"",
                sf_symbol_name:panel.pages>1 ? (panel.page===0?"ellipsis":"chevron.backward"):undefined,
                font_color:accent,background_color:panel.pages>1?"28, 34, 44, 255":"0, 0, 0, 255"}});
            const entry=panel.items[slot];
            return JSON.stringify(entry?{{text:entry.label,sf_symbol_name:entry.icon,font_color:accent,
                background_color:entry.isOn?"45, 62, 79, 255":"21, 25, 33, 255"}}
                :{{text:"",background_color:"0, 0, 0, 255"}});
        }}'''
        if is_status and poll_source:
            script=script.replace('() {', '() {\n' + poll_source + '\n', 1)
        placement=1 if is_status else 2 if slot in ('window','more') else 0
        width=61 if is_status else 79 if slot=='more' else 102 if slot=='window' else 91
        cfg=dict(BTTTBName='Context '+str(slot),BTTTouchBarItemPlacement=placement,
                 BTTTouchBarOnlyShowIcon=is_status,BTTTouchBarItemIconType=1,
                 BTTTouchBarItemSFSymbolDefaultIcon='command' if is_status else '',
                 BTTTouchBarItemIconWidth=18 if is_status else 12,BTTTouchBarItemIconHeight=18 if is_status else 12,
                 BTTTouchBarIconTextOffset=1,BTTTouchBarButtonUseFixedWidth=True,
                 BTTTouchBarButtonWidth=width,BTTTouchBarButtonFontSize=10,BTTTouchBarButtonCornerRadius=7,
                 BTTTouchBarButtonTextAlignment=1,BTTTouchBarButtonFixedWidthCutOff=1,
                 BTTTouchBarButtonColor='0, 0, 0, 255',BTTTouchBarFreeSpaceAfterButton=4,
                 BTTTouchBarFreeSpaceBeforeButton=0,BTTTouchBarItemPadding=0,
                 BTTScriptType=3,BTTScriptFunctionToCall=token,BTTTouchBarAppleScriptString=script,
                 BTTTouchBarScriptUpdateInterval=0.18 if is_status else 0,
                 BTTTouchBarAppleScriptStringRunOnInit=True)
        callbacks.append(trigger(f'tile-{slot}',639,'BTTTriggerTypeTouchBar','Apple Script / Java Script Widget',
                        BTTOrder=order,BTTDisplayOrder=order,BTTTouchBarButtonName=f'Context {slot}',
                        BTTTriggerConfig=cfg,BTTActionsToExecute=[] if is_status else
                        [js_action(destination,dict(type='tap',slot=slot))]))
    group=trigger('group',630,'BTTTriggerTypeTouchBar','Group',BTTTouchBarButtonName=CONTEXT_GROUP,
                  BTTOrder=27,BTTDisplayOrder=27,BTTTriggerConfig=dict(BTTTBName=CONTEXT_GROUP,
                  BTTTouchBarButtonColor='0, 0, 0, 255'),BTTActionsToExecute=callbacks)
    group.update(BTTEnabled=0,BTTEnabled2=0)
    modifiers=[('⇧ L',56),('⇧ R',60)] if prototype else [
        ('⇧ L',56),('⇧ R',60),('⌘ L',55),('⌘ R',54),('⌥ L',58),('⌥ R',61),('⌃ L',59),('⌃ R',62),('fn',63)]
    events=[sequence(destination,label,code,down) for label,code in modifiers for down in (True,False)]
    events.extend(context_other(destination,key,kind,label,{'type':event}) for key,kind,label,event in [
        ('app',779,'App Did Change','app'),('lock',738,'Did Lock Screen','reset'),
        ('sleep',605,'Before Mac Goes To Sleep','reset'),('wake',606,'After Mac Wakes From Sleep','reset'),
        ('close',643,'Touch Bar Context · Close','reset'),('refresh',643,'Touch Bar Context · Refresh','app'),
        ('preview',643,'Touch Bar Context · Preview','preview')])
    return [group,*events]

if __name__ == '__main__':
    import argparse
    parser=argparse.ArgumentParser()
    parser.add_argument('--destination',type=Path,required=True)
    parser.add_argument('--prototype',action='store_true')
    p=parser.parse_args()
    preset={'BTTPresetName':'Context Controls Prototype' if p.prototype else 'Touch Bar Context Controls',
            'BTTPresetUUID':uid('prototype'),
            'BTTPresetContent':[{'BTTAppBundleIdentifier':'BT.G','BTTAppName':'Global',
                                 'BTTTriggers':controls(p.destination,p.prototype)}],
            'BTTPresetSnapAreas':[]}
    print(json.dumps(preset,indent=2))
