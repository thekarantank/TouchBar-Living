#!/usr/bin/env python3
"""Build the standalone BetterTouchTool preset from reproducible local artwork."""
import argparse
import base64
import gzip
import hashlib
import io
import json
import re
import subprocess
import sys
import tarfile
import uuid
from pathlib import Path

SOURCE = Path(__file__).resolve().parent
PORTABLE = SOURCE / "portable"
VERSION = (SOURCE / "VERSION").read_text().strip()
LEGACY_SENTINEL = "/__touchbar_living_relocation__"
NAMESPACE = uuid.UUID("edd36fcc-ad1d-456f-aee1-6080fd39f8c7")
ART_FOLDERS = ("Wide Scene Frames", "Pixel Cat/Wide Walk Frames", "Deluxe Scene Frames",
               "Pinned Scene Frames", "Living Frames")
CHUNK = 384 * 1024
CLOCKS = [
    ["Jerusalem","Asia/Jerusalem","🇮🇱"], ["Singapore","Asia/Singapore","🇸🇬"],
    ["Eastern","America/Cayman","🇺🇸"], ["India","Asia/Kolkata","🇮🇳"],
    ["Vancouver","America/Vancouver","🍁"], ["Toronto","America/Toronto","🇨🇦"], ["UTC","GMT","🕛"],
]


def settings_files():
    defaults = json.loads((SOURCE / "living-defaults.json").read_text())
    defaults.update(greetingName="", birthday="")
    return {
        "living-defaults.json": dump(defaults),
        "contextual-overrides.json": dump({"enabled": True, "modifier": "shift", "side": "both", "delayMs": 250}),
        "clock-defaults.json": dump(CLOCKS),
        "initial-state.json": dump({"version":1,"pets":{},"aquarium":{},"discoveries":{},"season":{}}),
    }


def dump(value):
    return (json.dumps(value, ensure_ascii=False, indent=2) + "\n").encode()


def short_js(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def rewrite_context(source, prefix, aliases):
    for original, replacement in aliases.items():
        source = source.replace(original, replacement)
    source = source.replace("TouchBarLiving.Context.", prefix + "Context.")
    source = source.replace("LocalTouchBarMonitor.", prefix + "Monitor.")
    source = source.replace("const helperRoot = contextRoot;", '''const helperRoot = contextRoot;
const supportRoot=helperRoot.replace(/\\/Resources\\/[^/]+$/, "");
const iconRoot=supportRoot+"/Cache/App Icons";''')
    source = source.replace('function localJSON(name)', 'function localJSON(name, folder=helperRoot)')
    source = source.replace('readFile(helperRoot + "/" + name, false)', 'readFile(folder + "/" + name, false)')
    source = source.replace('localJSON("contextual-controls.json")', 'localJSON("contextual-controls.json",supportRoot+"/Configuration")')
    source = source.replace('localJSON("Context Icons/index.json")', 'localJSON("index.json",iconRoot)')
    source = source.replace('helperRoot+"/Context Icons/"+registry[app]', 'iconRoot+"/"+registry[app]')
    return source.encode()


def build_assets(prefix, aliases):
    files = {}
    for name in ART_FOLDERS:
        folder = SOURCE / name
        paths = sorted(folder.rglob("*.png"))
        if not paths:
            raise SystemExit(f"Missing generated assets in {name}. Run build.sh first.")
        for path in paths:
            files[path.relative_to(SOURCE).as_posix()] = (path.read_bytes(), 0o600)

    for name in ("system.rb", "metadata.js", "bluetooth.js", "card.js", "tasks.pl", "icons.js", "sampler", "tasks"):
        files["runtime/" + name] = ((PORTABLE / name).read_bytes(), 0o700 if name in ("sampler","tasks") else 0o600)
    files["contextual-controls.js"] = (rewrite_context((SOURCE / "contextual-controls.js").read_text(),prefix,aliases),0o600)
    for name in ("contextual-controls.default.json", "living-catalog.json"):
        files[name] = ((SOURCE / name).read_bytes(), 0o600)
    for key, data in settings_files().items():
        files[key]=(data,0o600)
    hashes = {name: hashlib.sha256(data).hexdigest() for name,(data,_) in files.items()}
    manifest = "".join(f"{hashes[name]}  {name}\n" for name in sorted(files))
    files["manifest.sha256"] = (manifest.encode(), 0o600)
    aliases_by_hash = {}
    output = io.BytesIO()
    with gzip.GzipFile(fileobj=output, mode="wb", compresslevel=9, mtime=0, filename="") as compressed:
        with tarfile.open(fileobj=compressed, mode="w|", format=tarfile.PAX_FORMAT) as compressed_assets:
            for name,(data,mode) in sorted(files.items()):
                item = tarfile.TarInfo(name)
                item.mode=mode
                item.size=len(data)
                digest=hashes.get(name)
                original=aliases_by_hash.get(digest)
                if original and name.endswith(".png"):
                    item.type=tarfile.LNKTYPE
                    item.linkname=original
                    item.size=0
                    compressed_assets.addfile(item)
                else:
                    compressed_assets.addfile(item, io.BytesIO(data))
                    if name.endswith(".png"):
                        aliases_by_hash[digest]=name
    summary = {
        "fileCount":len(files),
        "frameCount":sum(key.endswith(".png") for key in files),
        "canonicalFrames":len(aliases_by_hash),
        "logicalBytes":sum(len(data) for data,_ in files.values()),
        "archiveBytes":output.tell(),
    }
    return output.getvalue(), summary


def js_action(body, order=0):
    return {"BTTPredefinedActionType":281,"BTTPredefinedActionName":"Run Real JavaScript",
            "BTTRealJavaScriptString":'(async () => { try {\n'+body+
            '\n} catch (error) { returnToBTT(String(error)); return; } returnToBTT(""); })()',
            "BTTOrder":order,"BTTEnabled":1,"BTTEnabled2":1}


def named(identifier, name, actions):
    return {"BTTUUID":identifier,"BTTTriggerType":643,"BTTTriggerClass":"BTTTriggerTypeOtherTriggers",
            "BTTTriggerName":name,"BTTEnabled":1,"BTTEnabled2":1,"BTTPredefinedActionType":366,
            "BTTActionsToExecute":actions}


def action(number, **details):
    return dict(BTTPredefinedActionType=number,BTTEnabled=1,BTTEnabled2=1,BTTOrder=0,**details)


def top_button(identifier, label, symbol, order, action_rows, width, place=0, icon_only=False, kind=629, config=None):
    appearance=dict(BTTTBName=label,BTTTouchBarItemPlacement=place,BTTTouchBarOnlyShowIcon=icon_only,
        BTTTouchBarItemIconType=1,BTTTouchBarItemSFSymbolDefaultIcon=symbol,BTTTouchBarItemIconWidth=14,
        BTTTouchBarItemIconHeight=14,BTTTouchBarButtonUseFixedWidth=True,BTTTouchBarButtonWidth=width,
        BTTTouchBarFreeSpaceAfterButton=3,BTTTouchBarButtonColor="0, 0, 0, 255",BTTTouchBarButtonFontSize=12,
        BTTTouchBarButtonCornerRadius=6,BTTTouchBarIconTextOffset=2,BTTTouchBarButtonTextAlignment=1,
        BTTTouchBarButtonFixedWidthCutOff=1)
    appearance.update(config or {})
    return {"BTTUUID":identifier,"BTTTriggerType":kind,"BTTTriggerClass":"BTTTriggerTypeTouchBar",
            "BTTTouchBarButtonName":label,"BTTEnabled":1,"BTTEnabled2":1,"BTTOrder":order,
            "BTTDisplayOrder":order,"BTTPredefinedActionType":366,"BTTActionsToExecute":action_rows,
            "BTTTriggerConfig":appearance}


def script_output(function, source, interval):
    return dict(BTTScriptType=3,BTTScriptFunctionToCall=function,BTTTouchBarAppleScriptString=source,
                BTTTouchBarScriptUpdateInterval=interval,BTTTouchBarAppleScriptStringRunOnInit=True)


def build_world(uid, prefix, name):
    back = top_button(uid("world-back"),"Back","chevron.backward",0,[action(191)],34,1,True)
    widgets = [back]
    actions = {0:action(264,BTTShortcutToSend="59,123"),1:action(264,BTTShortcutToSend="59,124"),
               5:action(5),6:action(171)}
    for index, (label, zone, glyph) in enumerate(CLOCKS):
        fun = f"touchBarLivingClock{index}"
        source = f'''async function {fun}() {{
            const index={index};
            let timezone={short_js(zone)};
            let mark={short_js(glyph)};
            const base=await get_string_variable({{variable_name:{short_js(prefix+"Home")}}});
            if(base) try {{
                const row=JSON.parse(readFile(base+"/Configuration/world-clocks.json",false))[index];
                if (Array.isArray(row) && typeof row[1]==="string") {{
                    new Intl.DateTimeFormat(undefined,{{timeZone:row[1]}});
                    timezone=row[1];
                    if(typeof row[2]==="string") mark=row[2].slice(0,12);
                }}
            }} catch (_) {{}}
            const now=new Date();
            const parts=new Intl.DateTimeFormat(undefined,{{timeZone:timezone,weekday:"short",hour:"2-digit",minute:"2-digit",hour12:true}}).formatToParts(now);
            const values=Object.fromEntries(parts.map(x=>[x.type,x.value]));
            return mark+values.weekday+" "+values.hour+":"+values.minute+" "+values.dayPeriod;
        }}'''
        config=script_output(fun,source,8)
        config.update(BTTTouchBarButtonFontSize=15,BTTTouchBarFontColor="255, 255, 255, 255",
            BTTTouchBarButtonUseFixedWidth=False,BTTTouchBarFreeSpaceAfterButton=5)
        widgets.append(top_button(uid("clock-"+str(index)),label,"",index+1,
            [actions[index]] if index in actions else [],138,0,False,639,config))
    return top_button(uid("world"),name,"clock",0,widgets,34,1,True,630,
                      {"BTTKeepGroupOpenWhileSwitchingApps":True})


def build_about(uid, prefix, group, setup, repair, migrate, release_url, brand, validation):
    info_key=prefix+"Status"
    elements=[
        top_button(uid("about-back"),"Back","chevron.backward",0,[action(191)],34,1,True),
        top_button(uid("about-brand"),"TouchBar Living "+VERSION,"",1,[],180),
        top_button(uid("about-author"),"Karan Tank","",2,[],99),
        top_button(uid("about-source"),"GitHub","link",3,[action(59,BTTOpenURL="https://github.com/thekarantank/TouchBar-Living")],85),
        top_button(uid("about-updates"),"Check for Updates","arrow.down.circle",4,[action(59,BTTOpenURL=release_url)],116),
        top_button(uid("about-repair"),"Repair","wrench.and.screwdriver",5,
                   [js_action(f'trigger_named_async_without_response({{trigger_name:{short_js(repair)}}});')],90),
        top_button(uid("about-folder"),"Data Folder","folder",6,[js_action(
            f"""const path=await get_string_variable({{variable_name:{short_js(prefix+"Home")}}});
                if (path) await runShellScript({{script:"/usr/bin/open "+("'" + path.replace(/'/g,"'\\\\''") + "'")}});""")],105),
    ]
    if not validation:
        elements.append(top_button(uid("about-migrate"),"Import Old Data","arrow.down.doc",7,[js_action(
            f'trigger_named_async_without_response({{trigger_name:{short_js(migrate)}}});')],122))
    source=f'''async function touchBarLivingAboutStatus() {{
        return await get_string_variable({{variable_name:{short_js(info_key)}}}) || "Setup pending";
    }}'''
    status=top_button(uid("about-status"),"Setup Status","",9,[js_action(f'''
        const detail=await get_string_variable({{variable_name:{short_js(prefix+"Error")}}}) || "TouchBar Living is ready";
        await trigger_action({{json:JSON.stringify({{BTTPredefinedActionType:254,
            BTTHUDActionConfiguration:JSON.stringify({{BTTActionHUDTitle:detail,BTTActionHUDDuration:3}})}}),wait_for_reply:false}});
    ''')],92,0,False,639,script_output("touchBarLivingAboutStatus",source,1.0))
    elements.append(status)
    return top_button(uid("about"),group,"info.circle",31,elements,31,2,True,630)


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--output",type=Path,required=True)
    parser.add_argument("--validation",action="store_true")
    parser.add_argument("--write-archive",type=Path)
    args=parser.parse_args()

    brand="TouchBar Living Validation" if args.validation else "TouchBar Living"
    prefix="TouchBarLiving.Validation." if args.validation else "TouchBarLiving.Portable."
    folder="TouchBar-Living Validation" if args.validation else "TouchBar-Living"
    ns=uuid.uuid5(NAMESPACE,"validation" if args.validation else "release")
    def uid(key): return str(uuid.uuid5(ns,key)).upper()

    aliases={name:f"{brand} · {short}" for name,short in (
        ("Touch Bar Scene Picker","Scene Picker"),("Touch Bar Living Controls","Living Controls"),
        ("Touch Bar Pet Care","Pet Care"),("Touch Bar Aquarium Care","Aquarium Care"),
        ("Touch Bar Context Controls","Application Controls"),("Touch Bar Context ·","⇧"),
        ("Touch Bar Scenes ·","Scenes ·"),
    )}
    aliases["Touch Bar Context ·"] = brand+" · Context"
    aliases["Touch Bar Scenes ·"] = brand+" · Scenes"
    world, about, root_group = (brand+" · "+name for name in ("World Clock","About","System Monitor"))
    setup, deploy, repair, migrate = (brand+" · "+name for name in ("Setup","Install Bundled Resources","Repair","Import Legacy State"))
    release_url="https://github.com/thekarantank/TouchBar-Living/releases/latest"
    archive,summary=build_assets(prefix,aliases)
    digest=hashlib.sha256(archive).hexdigest()
    if args.write_archive: args.write_archive.write_bytes(archive)
    encoded=base64.b64encode(archive).decode("ascii")
    parts=[encoded[i:i+CHUNK] for i in range(0,len(encoded),CHUNK)]
    shared=(PORTABLE/"bootstrap.js").read_text()
    metadata={"PREFIX":prefix,"VERSION":VERSION,"DIGEST":digest,"FOLDER":folder,
              "INSTALL_SCRIPT":(PORTABLE/"install-resources.sh").read_text(),"DEPLOY":deploy,"SETUP":setup}
    for key,value in metadata.items(): shared=shared.replace("%PORTABLE_"+key+"%",short_js(value))

    init=named(uid("setup"),setup,[js_action(shared+"\nawait prepare(false);")])
    retry=named(uid("repair"),repair,[js_action(shared+"\nawait prepare(true);")])
    tick=(PORTABLE/"setup-tick.js").read_text()
    for key in ("PREFIX","DEPLOY","SETUP","VERSION","DIGEST"):
        tick=tick.replace("%PORTABLE_"+key+"%",short_js(metadata[key]))
    tick=tick.replace("%PORTABLE_PART_COUNT%",str(len(parts)))
    installs=[]
    for i,payload in enumerate(parts):
        raw=(PORTABLE/"write-chunk.js").read_text()
        for key,value in {
            "PREFIX":short_js(prefix),"PAYLOAD":short_js(payload),"INDEX":f"{i:04}","PART":str(i),
            "PROGRESS":str(round(100*(i+1)/(len(parts)+1)))
        }.items(): raw=raw.replace("%PORTABLE_"+key+"%",value)
        installs.append(named(uid(f"deploy-{i}"),f"{deploy} {i}",[js_action(raw)]))
    finish=shared+f'''
        const source=await get("Stage");
        if (!source || Number(await get("Part"))!=={len(parts)}) return;
        try {{
            const result=await installer("commit",source);
            if (await get("Stage")!==source) return;
            if(!await ready(result)) await failure(result.join(" "));
        }} catch(error) {{
            if(await get("Stage")===source) await failure(error.message);
        }}
    '''
    installs.append(named(uid("install-commit"),f"{deploy} {len(parts)}",[js_action(finish)]))

    migration=named(uid("migration"),migrate,[js_action(shared+'''
        const armed=Number(await get("MigrationConfirm")) || 0;
        if (armed<Date.now()) {
            await set("MigrationConfirm",String(Date.now()+15000));
            await trigger_action({json:JSON.stringify({BTTPredefinedActionType:254,
              BTTHUDActionConfiguration:JSON.stringify({BTTActionHUDTitle:"Tap Import Old Data again to confirm",BTTActionHUDDuration:3})}),wait_for_reply:false});
            return;
        }
        await set("MigrationConfirm","");
        const result=await installer("import-legacy");
        if (/^[1-3]$/.test(result[0])) {
            const prior=Number(await get_number_variable({variable_name:"LocalTouchBarMonitor.pinnedScene"})) || 0;
            if(prior>0) await set_persistent_number_variable({variable_name:prefix+"Monitor.pinnedScene",to:prior});
            await set("Error","Imported local settings. Restart BetterTouchTool to reload them.");
        } else await set("Error","No usable legacy settings were found.");
    ''')])

    subprocess.run([sys.executable,str(SOURCE/"build.py"),"--destination",LEGACY_SENTINEL],check=True,cwd=SOURCE)
    base,contextual=[json.loads((SOURCE/file).read_text())["BTTPresetContent"][0]["BTTTriggers"] for file in
                          ("Touch Bar System Monitor.bttpreset","Touch Bar Context Controls.bttpreset")]
    refs={}
    def collect(data):
        if isinstance(data, dict):
            if "BTTUUID" in data: refs[data["BTTUUID"]]=uid(data["BTTUUID"])
            for value in data.values(): collect(value)
        elif isinstance(data,list):
            for value in data: collect(value)
    collect(base+contextual)
    mapping={**refs,**aliases,"LocalTouchBarMonitor.":prefix+"Monitor.",
                "TouchBarLiving.Context.":prefix+"Context."}
    substitution=re.compile("|".join(re.escape(key) for key in sorted(mapping,key=len,reverse=True)))
    resources_js=f'await get_string_variable({{variable_name:{short_js(prefix+"Resources")}}})'
    home_js=f'await get_string_variable({{variable_name:{short_js(prefix+"Home")}}})'
    quote_js='path=>"\'" + String(path).replace(/\'/g,"\'\\\\\'\'") + "\'"'

    def convert(value):
        if isinstance(value,dict): return {key:convert(child) for key,child in value.items()}
        if isinstance(value,list): return [convert(child) for child in value]
        if not isinstance(value,str): return value
        result=substitution.sub(lambda match:mapping[match.group()],value)

        if 'const binary = "'+LEGACY_SENTINEL in result:
            guard=f'''
const packageResources = {resources_js};
if (!packageResources) {{
    if(Number(await get_number_variable({{variable_name:"BTTTouchBarVisible"}}))===1) {{
        {tick}
    }}
    const stageStatus=await get_string_variable({{variable_name:{short_js(prefix+"Status")}}});
    return JSON.stringify({{text:stageStatus || "Setup…",font_color:"151, 186, 224, 255"}});
}}
const binary = ({quote_js})(packageResources+"/runtime/sampler");'''
            result=result.replace('const binary = "'+LEGACY_SENTINEL+'/sample-living";',guard)
        if 'const root = "'+LEGACY_SENTINEL in result:
            result=result.replace(f'const root = "{LEGACY_SENTINEL}";',f'''const root = {resources_js};
    const portableHome = {home_js};
    if (!root || !portableHome) return "";''')
            result=result.replace(f'const helper = "{LEGACY_SENTINEL}/sample-living";',
                f'const helper = ({quote_js})(root+"/runtime/sampler");')
            result=result.replace('root + "/living-config.json"','portableHome + "/Configuration/living-config.json"')
            result=result.replace('root+"/living-config.json"','portableHome+"/Configuration/living-config.json"')
            result=result.replace('root+"/Living Data/Cards/"','portableHome+"/Cache/Cards/"')
            result=result.replace('["Good evening, Karan"','["Good evening"')
        if f'readFile("{LEGACY_SENTINEL}/contextual-controls.js",false)' in result:
            result=result.replace(f'const source = readFile("{LEGACY_SENTINEL}/contextual-controls.js",false);',
                f'const installed = {resources_js};\n            if (!installed) return;\n'
                '            const source = readFile(installed + "/contextual-controls.js",false);')
            result=result.replace(f'const contextRoot=\\"{LEGACY_SENTINEL}\\";','')
            result=result.replace('await eval(', 'await eval("const contextRoot="+JSON.stringify(installed)+";"+')
        if args.validation:
            result=result.replace('if (group || Number(await get_number_variable(',
                                  f'if ((group && group!=={short_js(root_group)}) || Number(await get_number_variable(')
            result=result.replace('return (!group || group === contextGroup)',f'return (!group || group === {short_js(root_group)} || group === contextGroup)')
            result=result.replace('if (active !== "Touch Bar Context Controls")','if (active !== "Touch Bar Context Controls")')
        return result
    baseline=convert(base)
    context_list=convert(contextual)

    world_item=build_world(uid,prefix,world)
    about_item=build_about(uid,prefix,about,setup,repair,migrate,release_url,brand,args.validation)
    about_item.update(BTTEnabled=0,BTTEnabled2=0)
    status=about_item["BTTActionsToExecute"][-1]["BTTTriggerConfig"]
    status["BTTTouchBarAppleScriptString"]=status["BTTTouchBarAppleScriptString"].replace(
        "touchBarLivingAboutStatus() {", "touchBarLivingAboutStatus() {\n"+tick)
    for row in baseline:
        if row.get("BTTTouchBarButtonName")==aliases["Touch Bar Living Controls"]:
            row["BTTActionsToExecute"].append(top_button(uid("open-about"),"About","info.circle",15,
                [action(191),dict(action(205,BTTOpenGroupWithName=about),BTTOrder=1)],72))

    gestures=[]
    for triggerID, actionID in [(644,199),(645,198),(646,260),(647,259)]:
        gestures.append(dict(BTTUUID=uid(f'gesture-{triggerID}'),BTTTriggerType=triggerID,BTTTriggerClass="BTTTriggerTypeTouchBar",
            BTTPredefinedActionType=366,BTTEnabled=1,BTTEnabled2=1,BTTActionsToExecute=[action(actionID)]))

    if args.validation:
        world_item.update(BTTEnabled=0,BTTEnabled2=0)
        world_button=top_button(uid("test-open-world"),"World Clock","clock",0,
            [action(191),dict(action(205,BTTOpenGroupWithName=world),BTTOrder=1)],34,1,True)
        root_items=[world_button,*baseline[:8]]
        test_items=[row for row in baseline[8:] if row["BTTTriggerType"] not in {738,739}]
        listing=[top_button(uid("test-root"),root_group,"",0,root_items,32,2,True,630),world_item,*test_items]
        listing[0].update(BTTEnabled=0,BTTEnabled2=0)
        listing[0]["BTTTriggerConfig"]["BTTKeepGroupOpenWhileSwitchingApps"]=True
        context_list=[row for row in context_list if row["BTTTriggerType"] in {630,643}]
    else:
        # A single lock trigger both signals Living notifications and closes Context Controls.
        existing_lock=next(row for row in baseline if row["BTTTriggerType"]==738)
        overlay_lock=next(row for row in context_list if row["BTTTriggerType"]==738)
        existing_lock["BTTActionsToExecute"].extend(dict(item,BTTOrder=i+1)
            for i,item in enumerate(overlay_lock["BTTActionsToExecute"]))
        context_list.remove(overlay_lock)
        listing=[world_item,*baseline,*gestures,migration]
    preset={"BTTPresetName":brand,"BTTPresetUUID":uid("package"),"BTTPresetComment":
        "Uses BetterTouchTool and macOS built-in interpreters to unpack and display its included resources.",
        "BTTPresetContent":[{"BTTAppBundleIdentifier":"BT.G","BTTAppName":"Global",
                            "BTTTriggers":[*listing,about_item,*context_list,init,retry,*installs]}],"BTTPresetSnapAreas":[]}
    release=json.dumps(preset,ensure_ascii=False,separators=(",",":"))+"\n"
    assert LEGACY_SENTINEL not in release,"Unresolved build path"
    assert "/Users/" not in release and "/Documents/BetterTouchTool Dashboard" not in release, "Unexpected local dependency"
    args.output.parent.mkdir(parents=True,exist_ok=True)
    args.output.write_text(release)
    summary.update(version=VERSION,archiveSHA256=digest,presetBytes=args.output.stat().st_size,chunks=len(parts),
        presetSHA256=hashlib.sha256(args.output.read_bytes()).hexdigest(),validation=args.validation)
    args.output.with_suffix(".manifest.json").write_bytes(dump(summary))
    print(json.dumps(summary))

if __name__=="__main__":
    main()
