const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const path=require("node:path");
const root=__dirname;
const config=JSON.parse(fs.readFileSync(path.join(root,"contextual-controls.default.json")));
const code=fs.readFileSync(path.join(root,"contextual-controls.js"),"utf8");
const prefix="TouchBarLiving.Context.";
const outcomes=[], vars=new Map();
let time=3000, keys=[], app="com.brave.Browser", group="", timerHook=()=>{};
class SimulatedDate extends Date { static now(){return time;} }
const scope=vm.createContext({
    contextRoot:root,contextGroupID:"mock-uuid",contextWidgetIDs:[],
    Date:SimulatedDate,
    setTimeout:(next,ms)=>setImmediate(()=>{time+=ms;timerHook();next();}),
    readFile:(file)=>file.endsWith(".default.json") ? JSON.stringify(config) : "{}",
    get_active_touch_bar_group:async()=>group,
    get_string_variable:async({variable_name})=>variable_name==="BTTActiveAppBundleIdentifier"?app:
        variable_name==="currently_pressed_keyboard_keys"?keys.join(",")+",":vars.get(variable_name),
    get_number_variable:async({variable_name})=>variable_name==="BTTTouchBarVisible"?1:0,
    set_string_variable:async({variable_name,to})=>vars.set(variable_name,to),
    refresh_widget:()=>{},
    callBTT:async(name,{item_path})=>name==="get_menu_item_details" && /^(Edit;Copy|File;Get Info|Meeting;Leave Meeting)$/.test(item_path)
        ? {available:true,enabled:true,checked:false}:null,
    runShellScript:async()=>"",
    trigger_action:async({json})=>{
        const action=JSON.parse(json); outcomes.push(action);
        if(action.BTTPredefinedActionType===205)group=action.BTTOpenGroupWithName;
        if(action.BTTPredefinedActionType===191)group="";
    },
});
vm.runInContext(code,scope);
const run=(type,more={})=>scope.contextDispatch({type,...more});
const view=()=>JSON.parse(vars.get(prefix+"view"));
const present=()=>group==="Touch Bar Context Controls";
const atLabel=label=>view().items.findIndex(item=>item.label===label);
const resetThrottle=()=>{time+=3000;};
(async()=>{
    keys=[56,17]; await run("down",{code:56}); assert.ok(!present());
    keys=[56,55]; await run("down",{code:56}); assert.ok(!present());
    keys=[56]; const keyStart=time;
    timerHook=()=>{if(time>keyStart+80) keys=[];};
    await run("down",{code:56}); assert.ok(!present()); timerHook=()=>{};
    keys=[56]; const typeStart=time;
    timerHook=()=>{if(time>typeStart+95) keys=[56,0];};
    await run("down",{code:56}); assert.ok(!present()); timerHook=()=>{};

    group="World Clock";
    keys=[56]; await run("down",{code:56});
    assert.ok(present()); assert.equal(view().name,"Brave");
    await run("tap",{slot:atLabel("New Tab")}); await run("tap",{slot:atLabel("New Tab")});
    let shortcuts=outcomes.filter(row=>row.BTTPredefinedActionType===264);
    assert.equal(shortcuts.length,2);
    for(const action of shortcuts) {
        assert.equal(action.BTTShortcutToSend,"55,17");
        assert.equal(action.BTTAdditionalActionData.BTTActionSendKeyboardShortcutIncludeCurrentModifiers,false);
    }
    app="com.apple.finder";
    const count=shortcuts.length;
    await run("tap",{slot:0}); // app changed before the refresh. No stale browser action.
    assert.equal(outcomes.filter(row=>row.BTTPredefinedActionType===264).length,count);
    assert.equal(view().name,"Finder"); assert.ok(atLabel("Get Info")>=0);
    await run("tap",{slot:"window"}); assert.equal(view().mode,"window");
    await run("tap",{slot:"more"}); assert.ok(atLabel("Next Display")<0);
    vars.set("LocalTouchBarMonitor.livingContext",JSON.stringify({monitors:2}));
    await run("tap",{slot:"window"}); await run("tap",{slot:"window"}); await run("tap",{slot:"more"});
    assert.ok(atLabel("Next Display")>=0);
    await run("tap",{slot:atLabel("30/70")});
    assert.equal(outcomes.at(-1).BTTPredefinedActionType,251);
    assert.equal(JSON.parse(outcomes.at(-1).BTTActionMoveResizeConfig).BTTScreenOrigin,2);
    keys=[]; await run("up",{code:56}); assert.equal(group,"World Clock");

    group=""; keys=[60]; app="com.apple.Terminal"; await run("down",{code:60});
    assert.equal(view().name,"Terminal"); assert.ok(present());
    await run("tap",{slot:0}); assert.equal(outcomes.at(-1).BTTShortcutToSend,"55,17");
    keys=[60,56]; await run("up",{code:60}); assert.ok(present());
    keys=[]; await run("up",{code:56}); assert.equal(group,"");

    app="com.microsoft.teams2"; keys=[56]; await run("down",{code:56});
    const leave=atLabel("Leave Meeting"); assert.ok(leave>=0);
    await run("tap",{slot:leave}); assert.equal(view().items[leave].label,"Confirm");
    assert.equal(outcomes.filter(row=>row.BTTMenubarPath==="Meeting;Leave Meeting").length,0);
    await run("tap",{slot:leave}); assert.equal(outcomes.filter(row=>row.BTTMenubarPath==="Meeting;Leave Meeting").length,1);
    await run("reset"); assert.equal(group,"");

    config.enabled=false; resetThrottle(); keys=[56]; await run("down",{code:56}); assert.ok(!present());
    config.enabled=true; config.side="right"; resetThrottle();
    await run("down",{code:56}); assert.ok(!present());
    keys=[60]; await run("down",{code:60}); assert.ok(present());
    await run("reset"); assert.equal(group,"");
    console.log("Both sides, delay and cancellation, explicit shortcut flags, application switch, stale tap protection, menu availability, two-tap confirmation, monitor gating, second-level paging, World Clock restoration and feature toggles passed.");
})().catch(e=>{console.error(e);process.exitCode=1;});
