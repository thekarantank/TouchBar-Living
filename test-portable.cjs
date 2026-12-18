/* Run with Node 22+. Input is the built .bttpreset, with all runtime files extracted by its own actions. */
const {strict:assert} = require("node:assert");
const {spawnSync,execFileSync} = require("node:child_process");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const os = require("node:os");
const preset = JSON.parse(fs.readFileSync(process.argv[2],"utf8"));
const temp = fs.mkdtempSync(path.join(os.tmpdir(),"TouchBar Portable Test "));
const home = path.join(temp,"Clean Account With Spaces");
fs.mkdirSync(home,{recursive:true});
const variables = new Map();
let group="", currentTime=Date.now(), commandQueue=[];
const stats = {};
const prefsName = preset.BTTPresetName.endsWith("Validation") ? "TouchBarLiving.Validation." : "TouchBarLiving.Portable.";
const get = (variable_name) => variables.get(variable_name);
const checkLocation=(name)=> {
    if (!path.resolve(name).startsWith(path.resolve(home)+path.sep)) throw Error("Access outside clean account "+name);
    return name;
};
const scriptErrors=[];
let activeAssetRoot="";
function shell({script}) {
    const startsAt=Date.now();
    const sandbox=process.env.TBL_TEST_SANDBOX;
    const cmd = sandbox ? "/usr/bin/sandbox-exec" : "/bin/bash";
    const args = sandbox ? ["-f",sandbox,"/bin/bash","-c",script] : ["-c",script];
    const result=spawnSync(cmd,args,{encoding:"utf8",env:{...process.env,HOME:home},maxBuffer:5e6});
    const metric=script.includes("/runtime/sampler")?"samples":script.includes("touchbar-living")?"install":null;
    if(metric) (stats[metric] ??= []).push(Date.now()-startsAt);
    return result.stdout || "";
}
const layer = {
    runShellScript:async args=>shell(args),
    readFile:(name)=>{try{return fs.readFileSync(checkLocation(name),"utf8")}catch(_){return ""}},
    writeStringToFile: (text,name)=>fs.writeFileSync(checkLocation(name),text,{mode:0o600}),
    get_number_variable: async ({variable_name})=>get(variable_name),
    get_string_variable: async ({variable_name})=>get(variable_name),
    set_number_variable: async ({variable_name,to})=>variables.set(variable_name,to),
    set_string_variable: async ({variable_name,to})=>variables.set(variable_name,to),
    set_persistent_number_variable: async ({variable_name,to})=>variables.set(variable_name,to),
    set_persistent_string_variable: async ({variable_name,to})=>variables.set(variable_name,to),
    trigger_named_async_without_response: args=>commandQueue.push(args.trigger_name),
    get_active_touch_bar_group: async ()=>group,
    trigger_action:async ({json})=>{const request=JSON.parse(json);
        if (request.BTTPredefinedActionType===205) group=request.BTTOpenGroupWithName;
        else if (request.BTTPredefinedActionType===191) group="";
    },
    refresh_widget:()=>{},
    returnToBTT:(value)=>{if(value) scriptErrors.push(value)},
    console,setTimeout,clearTimeout,
    Date:class extends Date { static now(){ return currentTime; } }
};
const context=vm.createContext(layer);
const all=[];
function tree(items) {
    for(const item of items) {all.push(item);tree(item.BTTActionsToExecute || []);}
}
tree(preset.BTTPresetContent[0].BTTTriggers);
async function named(name) {
    const trigger=all.find(row=>row.BTTTriggerName===name);
    assert.ok(trigger, name);
    for(const action of trigger.BTTActionsToExecute) if(action.BTTRealJavaScriptString) {
        await vm.runInContext(action.BTTRealJavaScriptString,context);
    }
}
const getWidget=name=>all.find(row=>row.BTTWidgetName===name || row.BTTTouchBarButtonName===name);
function widget(name) {
    const row=typeof name==="string"?getWidget(name):name;
    const config=row?.BTTTriggerConfig;
    assert.ok(config?.BTTTouchBarAppleScriptString,name);
    vm.runInContext(config.BTTTouchBarAppleScriptString,context);
    return async ()=>context[config.BTTScriptFunctionToCall]();
}
async function complete() {
    const monitor=widget("CPU");
    for(let attempt=0;attempt<100;attempt++){
        if(commandQueue.length) await named(commandQueue.shift());
        else if(variables.get(prefsName+"Stage")) await monitor();
        else return;
    }
    throw Error("Setup exceeded the test action limit");
}
const initial=Date.now();
(async()=>{
    for(const item of all) for(const program of [item.BTTRealJavaScriptString,item.BTTTriggerConfig?.BTTTouchBarAppleScriptString]) {
        if(program) new vm.Script(program);
    }
    variables.set("BTTTouchBarVisible",1);
    const validation=preset.BTTPresetName.endsWith("Validation");
    const monitorGroup=validation?preset.BTTPresetName+" · System Monitor":"";
    group=monitorGroup;
    const cpu=widget("CPU"), scene=widget("Animated Scenes");
    await cpu();
    const setup=preset.BTTPresetName+" · Setup";
    assert.ok(commandQueue.includes(setup));
    await complete();
    assert.deepEqual(scriptErrors,[]);
    const root=variables.get(prefsName+"Home");
    const assets=variables.get(prefsName+"Resources");
    activeAssetRoot=assets;
    assert.ok(root?.includes("Clean Account With Spaces"),variables.get(prefsName+"Error"));
    assert.ok(assets.startsWith(root+"/Resources/"));
    const seconds=(Date.now()-initial)/1000;
    const native=path.join(assets,"runtime","sampler");
    const tasks=path.join(assets,"runtime","tasks");
    const firstSample=JSON.parse(execFileSync(native,["fast","memory","slow","context","mounts","tasks"],{encoding:"utf8"}));
    assert.equal(firstSample.cpu.length,4);
    assert.ok(firstSample.memory.total>0 && firstSample.memory.used>0);
    assert.ok(firstSample.storage.total>0);
    assert.ok(firstSample.battery.percent>=0 && firstSample.battery.percent<=100);
    assert.ok(Number.isInteger(firstSample.living.monitors));
    const initialCpu=await cpu();
    await new Promise(resolve=>setTimeout(resolve,750));
    currentTime+=2200;
    const nextCpu=await cpu();
    assert.match(JSON.parse(nextCpu).text,/^CPU /);
    assert.match(await widget("Memory")(), /RAM|GB/);
    assert.match(await widget("Battery")(), /%/);
    assert.match(await widget("SSD Free Space")(), /GB/);
    for(const metric of ["Download","Upload"]) assert.ok(JSON.parse(await widget(metric)()).text.length);
    const clockNames=["Jerusalem","Singapore","Eastern","India","Vancouver","Toronto","UTC"];
    for(const clock of clockNames) assert.match(await widget(clock)(),/[0-9]{1,2}:[0-9]{2}/);
    for(let i=1;i<=16;i++){
        variables.set(prefsName+"Monitor.sceneCommand",i);
        currentTime+=250;
        const drawn=JSON.parse(await scene()).icon_path;
        assert.ok(fs.existsSync(drawn),drawn);
    }
    for(const command of [-2,99]){
        const active=variables.get(prefsName+"Monitor.sceneActive");
        variables.set(prefsName+"Monitor.sceneCommand",command);
        currentTime+=250;
        await scene();
        assert.notEqual(variables.get(prefsName+"Monitor.sceneActive"),active);
    }
    variables.set(prefsName+"Monitor.sceneCommand",16);
    currentTime+=250;
    await scene();
    variables.set(prefsName+"Monitor.sceneCommand",-1);
    currentTime+=250;
    const pinned=JSON.parse(await scene());
    assert.ok(pinned.icon_path.includes("Pinned Scene Frames"));
    assert.equal(variables.get(prefsName+"Monitor.pinnedScene"),16);
    variables.set(prefsName+"Monitor.sceneCommand",6);
    currentTime+=300;
    await scene();
    variables.set(prefsName+"Monitor.livingCommand",1);
    currentTime+=2400;
    await scene();
    for(let i=0;i<20;i++){currentTime+=250;await scene();}
    const state=JSON.parse(execFileSync(native,["load"],{encoding:"utf8"}));
    assert.equal(state.pets.cat.care,1);
    assert.equal(state.pets.dog.care,0);
    variables.set(prefsName+"Monitor.sceneCommand",2);
    currentTime+=300;
    await scene();
    for (let i=0;i<5;i++){
        variables.set(prefsName+"Monitor.livingCommand",21);
        for(let j=0;j<18;j++){currentTime+=250;await scene();}
    }
    const aquarium=JSON.parse(execFileSync(native,["load"],{encoding:"utf8"}));
    assert.equal(aquarium.aquarium.feeds,5);
    assert.equal(aquarium.aquarium.level,1);
    const recover=path.join(root,"State","state.json");
    fs.writeFileSync(recover,"bad syntax");
    assert.equal(JSON.parse(execFileSync(native,["load"],{encoding:"utf8"})).pets.cat.care,1);
    fs.writeFileSync(recover,JSON.stringify(aquarium));
    const item=execFileSync(tasks,["preview","egg","list"],{encoding:"utf8"});
    assert.equal(item.trim().split("\n").length,31);
    execFileSync(tasks,["run","zip","--","/usr/bin/true"],{encoding:"utf8"});
    const afterTask=JSON.parse(execFileSync(native,["fast","context","tasks"],{encoding:"utf8"}));
    assert.equal(afterTask.living.tasks[0].status,"success");
    const failure=spawnSync(tasks,["run","git","--","/usr/bin/false"],{encoding:"utf8"});
    assert.equal(failure.status,1);
    const card=execFileSync(native,["card",JSON.stringify({key:"test-overlay",title:"Battery low",detail:"10% remaining",tone:"red",art:"icons/low/5.png"})],{encoding:"utf8"}).trim();
    assert.ok(fs.statSync(card).size>1000);
    const repairTrigger=preset.BTTPresetName+" · Repair";
    const overrides=path.join(root,"Configuration","living-config.json");
    fs.writeFileSync(overrides,"bad JSON");
    await named(repairTrigger);
    await complete();
    assert.ok(JSON.parse(fs.readFileSync(overrides)).notifications);
    assert.ok(fs.readdirSync(path.dirname(overrides)).some(name=>name.startsWith(".preserved-living-config")));
    const reuse=Date.now();
    await named(setup);
    await complete();
    assert.equal(variables.get(prefsName+"Resources"),assets);
    const warmMs=Date.now()-reuse;
    for(const menu of ["Scene Picker","Living Controls","Pet Care","Aquarium Care"]){
        group=preset.BTTPresetName+" · "+menu;
        const row=all.find(item=>item.BTTTouchBarButtonName===group);
        const back=widget(row.BTTActionsToExecute[0]);
        await back();
        assert.ok(group.endsWith(menu));
        currentTime+=21000;
        await back();
        assert.equal(group,"");
    }
    group=monitorGroup;
    const settings=JSON.parse(fs.readFileSync(overrides));
    fs.writeFileSync(overrides,JSON.stringify({...settings,sceneRotationMinutes:0.01}));
    currentTime+=5500;
    variables.set(prefsName+"Monitor.sceneCommand",-1);
    await scene();
    variables.set(prefsName+"Monitor.sceneCommand",1);
    currentTime+=100;
    await scene();
    assert.equal(variables.get(prefsName+"Monitor.sceneActive"),1);
    variables.set("BTTTouchBarVisible",0);
    for(let i=0;i<4;i++){currentTime+=250;await scene();}
    assert.equal(variables.get(prefsName+"Monitor.sceneActive"),1);
    variables.set("BTTTouchBarVisible",1);
    for(let i=0;i<4;i++){currentTime+=250;await scene();}
    assert.equal(variables.get(prefsName+"Monitor.sceneActive"),2);
    fs.writeFileSync(overrides,JSON.stringify(settings));
    if(!validation) {
        const fakeLegacy=path.join(home,"Documents","BetterTouchTool Dashboard");
        fs.mkdirSync(path.join(fakeLegacy,"Living Data"),{recursive:true});
        const migrated=structuredClone(aquarium);
        migrated.pets.cat.care=7;
        fs.writeFileSync(path.join(fakeLegacy,"Living Data","state.json"),JSON.stringify(migrated));
        variables.set("LocalTouchBarMonitor.pinnedScene",8);
        const migration=preset.BTTPresetName+" · Import Legacy State";
        await named(migration);
        assert.equal(JSON.parse(execFileSync(native,["load"],{encoding:"utf8"})).pets.cat.care,1);
        await named(migration);
        assert.equal(JSON.parse(execFileSync(native,["load"],{encoding:"utf8"})).pets.cat.care,7);
        assert.equal(variables.get(prefsName+"Monitor.pinnedScene"),8);
    }
    assert.equal(scriptErrors.length,0,scriptErrors.join("\n"));
    const report={installSeconds:seconds,warmMs,temp,root:activeAssetRoot,tasks:firstSample.living.tasks.length,sample:firstSample,invocationMs:stats};
    if(process.env.TBL_TEST_REPORT) fs.writeFileSync(process.env.TBL_TEST_REPORT,JSON.stringify(report,null,2));
    console.log(JSON.stringify(report));
    if(!process.env.TBL_KEEP_TEST) fs.rmSync(temp,{recursive:true,force:true});
})().catch(error=>{console.error(error);console.error(scriptErrors);console.error(temp);process.exitCode=1;});
