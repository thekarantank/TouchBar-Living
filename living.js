    const defaults = %LIVING_CONFIG%;
    const catalog = %LIVING_CATALOG%;
    const commands = %LIVING_COMMANDS%;
    const helper = %LIVING_BINARY%;
    const runtime = globalThis.localTouchBarLiving ??= {
        config: defaults, configAt: 0, contextAt: 0, saved: null, dirty: false,
        saveAt: 0, boot: null, current: null, queue: [], repeats: {}, hardware: {},
        routeCandidate: null, taskRows: [], seenTasks: {}, taskIndex: 0, minimized: false,
        screenLocked: false, lockAt: 0, seenPreview: "", active: 0, nextEgg: 0,
        dailyAt: 0, momentAt: 0, cardSeq: 0, skin: Math.random().toString(36).slice(2, 9),
        eggHistory: [], titleAt: 0, lastEgg: 0, petAt: 0, tapXP: {}, directAt: 0,
    };
    const ttl = 22000;
    const quote = value => "'" + String(value).replace(/'/g, "'\\''") + "'";
    const asObject = value => value && typeof value === "object" && !Array.isArray(value) ? value : {};
    const clamp = (value, low, high, fallback) => Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : fallback;
    const short = (value, max = 34) => Array.from(String(value ?? "").replace(/[\u0000-\u001f\u007f]/g, "").trim()).slice(0, max).join("");
    const enabled = (key, name) => runtime.config[key] !== false && runtime.config[key]?.[name] !== false;
    const okCategory = name => runtime.config.notifications !== false && enabled("categories", name);
    const mutate = () => { runtime.dirty = true; };
    const descriptor = (title, detail, icon, tone, priority, duration, extras = {}) =>
        ({title, detail, icon, tone, priority, duration, ...extras});
    function config(now) {
        if (now < runtime.configAt + 5000) return runtime.config;
        runtime.configAt = now;
        try {
            const content = readFile(root + "/living-config.json", false);
            const input = asObject(JSON.parse(content));
            const next = {...defaults};
            for (const key of Object.keys(defaults)) {
                const value = input[key], base = defaults[key];
                if (Array.isArray(base)) {
                    if (Array.isArray(value)) next[key] = value.filter(x => typeof x === "string");
                } else if (typeof base === "object") {
                    next[key] = {...base};
                    for (const [field, data] of Object.entries(asObject(value))) {
                        if (base[field] === undefined ? key === "fishNames" && typeof data === "string"
                            : typeof data === typeof base[field]) next[key][field] = data;
                    }
                } else if (typeof value === typeof base) next[key] = value;
            }
            new Intl.DateTimeFormat("en-CA", {timeZone: next.timezone});
            runtime.config = next;
        } catch (_) {}
        return runtime.config;
    }
    function dateParts(now, settings) {
        const parts = new Intl.DateTimeFormat("en-CA", {timeZone: settings.timezone,
            year:"numeric", month:"2-digit", day:"2-digit", hour:"2-digit", minute:"2-digit",
            weekday:"short", hourCycle:"h23"}).formatToParts(new Date(now));
        return Object.fromEntries(parts.map(part => [part.type, part.value]));
    }
    function phase(date) {
        const hour = Number(date.hour);
        return hour < 5 || hour >= 20 ? 3 : hour < 8 ? 0 : hour < 17 ? 1 : 2;
    }
    function duration(type) {
        return 1000 * clamp(runtime.config.durations[type], 1, 12, defaults.durations[type]);
    }
    function voice(name, identity, now) {
        const value = asObject(identity);
        return {name: short(value.name, 24) || name,
            birth: clamp(value.birth, 1, now, now), xp: clamp(value.xp, 0, 1e7, 0),
            care: clamp(value.care, 0, 1e7, 0), activeDays: clamp(value.activeDays, 0, 1e7, 0),
            lastDay: short(value.lastDay, 10), lastAction: clamp(value.lastAction, 0, now, 0),
            happiness: clamp(value.happiness, 0, 100, 60), hunger: clamp(value.hunger, 0, 100, 45),
            energy: clamp(value.energy, 0, 100, 75), affection: clamp(value.affection, 0, 100, 45),
            sleeping: value.sleeping === true, accessory: clamp(value.accessory, 0, catalog.accessories.length - 1, 0)};
    }
    async function bootLiving(now) {
        if (runtime.saved) return;
        let data = {};
        try { data = asObject(JSON.parse(await runShellScript({script: "exec " + helper + " load"}))); } catch (_) {}
        const aquarium = asObject(data.aquarium);
        runtime.saved = {version: 1, pets: {
            cat: voice("Pixel Cat", data.pets?.cat, now), dog: voice("Pixel Dog", data.pets?.dog, now),
        }, aquarium: {
            feeds: clamp(aquarium.feeds, 0, 1e7, 0), level: clamp(aquarium.level, 0, 3, 0),
            theme: aquarium.theme === 1 ? 1 : 0, bubbles: aquarium.bubbles !== false,
            decor: aquarium.decor !== false, view: clamp(aquarium.view, -1, 3, -1), lastFeed: clamp(aquarium.lastFeed, 0, now, 0),
        }, discoveries: asObject(data.discoveries), season: asObject(data.season)};
        runtime.boot = now;
        const bounds = runtime.config.rarity;
        runtime.nextEgg = 60000 * clamp(bounds.minActiveMinutes, 1, 1440, 24);
    }
    async function saveLiving(now) {
        if (!runtime.dirty || now < runtime.saveAt + 2500) return;
        runtime.saveAt = now;
        try {
            const saved = await runShellScript({script:"exec " + helper + " save " + quote(JSON.stringify(runtime.saved))});
            if (typeof saved === "string" && saved.trim() === "ok") runtime.dirty = false;
        } catch (_) {}
    }
    function queueCard(event, now) {
        if (!event || !event.title) return;
        const key = event.key ?? event.title + ":" + event.detail;
        if (!event.explicit && now < (runtime.repeats[key] || 0) + 10000) return;
        runtime.repeats[key] = now;
        for (const [id,time] of Object.entries(runtime.repeats)) if (now-time > 120000) delete runtime.repeats[id];
        const card = {...event, key, queued:now};
        if (runtime.current?.priority < card.priority && runtime.current?.priority <= 4) runtime.current = null;
        else if (card.explicit) runtime.current = null;
        runtime.queue.push(card);
        runtime.queue.sort((a,b) => b.priority-a.priority || a.queued-b.queued);
        runtime.queue.length = Math.min(runtime.queue.length, 16);
    }
    function notify(category, name, detail, icon, tone, priority, time, now, extra={}) {
        if (okCategory(category)) queueCard(descriptor(name, detail, icon, tone, priority, duration(time), {...extra,category}), now);
    }
    function difference(items, old, key) {
        const known = new Set(old.map(item => item[key]));
        return items.filter(item => !known.has(item[key]));
    }
    function size(bytes) {
        return typeof bytes !== "number" ? "" : bytes >= 1e9 ? (bytes / 1e9).toFixed(1) + " GB free"
            : (bytes / 1e6).toFixed(0) + " MB free";
    }
    function preview(data, now) {
        if (!data?.id || data.id === runtime.seenPreview || Math.abs(now - data.at)>30000) return;
        runtime.seenPreview = data.id;
        if (data.kind === "egg") {
            const row = catalog.rare.find(item=>item[0]===data.item);
            const index = catalog.seasonal.indexOf(data.item);
            if (row || index >= 0) queueCard(descriptor(row?.[1] || catalog.spring[index], "Preview",
                "eggs/" + data.item, "purple", 9, duration("egg"), {explicit:true}), now);
        } else if (data.kind === "notice") {
            const samples = {
                plug:["Power connected","62% · Charging","plug","green"], unplug:["Power disconnected","62% remaining","unplug","amber"],
                full:["Battery full","100%","full","green"], low:["Battery low","10% remaining","low","red"],
                bt:["Keyboard connected","Example device","bluetooth","blue"], btoff:["Keyboard disconnected","Example device","bluetooth","amber"],
                drive:["External drive mounted","210 GB free","drive","blue"], eject:["External drive removed","Example drive","eject","amber"],
                network:["Wi-Fi connected","Network path","network","blue"], offline:["Network path unavailable","No default route","offline","red"],
                online:["Network path restored","Ethernet","online","green"], shot:["Screenshot captured","Preview only","shot","green"],
                download:["Download complete","Example file · 120 MB","download","green"], unlock:["Good evening, Karan","Welcome back","unlock","purple"],
                display:["External displays","2 connected","display","blue"],
            };
            const sample=samples[data.item];
            if (sample) queueCard(descriptor(sample[0],sample[1],sample[2],sample[3],9,3500,{explicit:true}),now);
        }
    }
    function batteryEvents(battery, old, now) {
        if (!battery || !old) return;
        const percent = battery.percent, onPower = battery.pluggedIn === true;
        if (onPower !== old.pluggedIn) {
            runtime.fullShown = false;
            notify("power", onPower ? "Power connected" : "Power disconnected",
                percent + (onPower && battery.charging ? "% · Charging" : "% remaining"),
                onPower ? "plug" : "unplug", onPower ? "green" : "amber", 5, "power", now);
            if (onPower) runtime.petSignal = "charge";
        }
        if (onPower && percent === 100 && old.percent < 100 && !runtime.fullShown) {
            runtime.fullShown = true;
            notify("battery", "Battery full", "100% charged", "full", "green", 5, "battery", now);
        }
        if (onPower) runtime.low = [];
        runtime.low ??= [];
        const threshold = [5,10,20].find(limit => old.percent>limit && percent<=limit && !runtime.low.includes(limit));
        if (!onPower && threshold) {
            runtime.low.push(...[5,10,20].filter(limit=>percent<=limit && !runtime.low.includes(limit)));
            runtime.petSignal = "low";
            const scene = ids[state.selected];
            const icon = (scene === "dog" || scene === "cat") && runtime.config.pet ? "pets/" + scene + "-low" : "low";
            notify("battery", "Battery low", percent + "% remaining", icon, "red", 7, "battery", now, {key:"battery-"+threshold});
        }
    }
    function hardwareEvents(hardware, now) {
        const previous=runtime.hardware;
        batteryEvents(hardware.battery, previous.battery, now);
        if (hardware.mountSample) {
            if (Array.isArray(hardware.volumes) && Array.isArray(previous.volumes)) {
                for (const volume of difference(hardware.volumes, previous.volumes, "path")) {
                    if (!/^\/Volumes\/[^/]+\/?$/.test(volume.path)) continue;
                    notify("storage", short(volume.name) + " mounted", size(volume.free), "drive", "blue", 5,
                        "notification", now,{destination:volume.path,key:"volume-add:"+volume.path});
                }
                for (const volume of difference(previous.volumes, hardware.volumes, "path")) {
                    notify("storage", short(volume.name) + " removed", "Volume unavailable", "eject", "amber",
                        5,"notification",now,{key:"volume-remove:"+volume.path});
                }
            }
            if (Number.isInteger(previous.monitors) && Number.isInteger(hardware.monitors) && previous.monitors !== hardware.monitors) {
                notify("displays", "External displays", hardware.monitors + " connected", "display", "blue",
                    5,"notification",now, {key:"displays"});
            }
        }
        if(Array.isArray(hardware.bluetooth) && Array.isArray(previous.bluetooth)) {
            for(const [suffix, rows] of [["connected",difference(hardware.bluetooth,previous.bluetooth,"id")],
                ["disconnected",difference(previous.bluetooth,hardware.bluetooth,"id")]]) {
                for(const device of rows) notify("bluetooth",short(device.name),suffix,"bluetooth",
                    suffix==="connected"?"blue":"amber",5,"notification",now,{key:"bt-"+suffix+device.id});
            }
        }
        if (typeof hardware.route === "string") {
            const route=hardware.route, stable=previous.stableRoute;
            if (stable === undefined) previous.stableRoute=route;
            else if (route === stable) runtime.routeCandidate=null;
            else if (runtime.routeCandidate?.route !== route) runtime.routeCandidate={route,at:now};
            else if (now-runtime.routeCandidate.at>=5000 && (!route || hardware.connection || now-runtime.routeCandidate.at>=11000)) {
                previous.stableRoute=route;
                const type=hardware.connection || "Network", detail=short(hardware.ssid,25) || (route ? "Default route available" : "No default route");
                const title=!route?"Network path unavailable":stable ? type+" connected":"Network path restored";
                notify("network",title,detail,!route?"offline":stable?"network":"online",
                    !route?"red":stable?"blue":"green",route?5:7,"notification",now,{key:"route-"+route});
                runtime.routeCandidate=null;
                if (route && !hardware.connection) delete previous.connection;
            }
        }
        for (const [key,value] of Object.entries(hardware)) {
            if (!["route","tasks","preview","at"].includes(key)) previous[key]=value;
        }
    }
    function updateTasks(rows, now) {
        if (!runtime.config.tasks || !Array.isArray(rows)) {
            runtime.taskRows=[];
            return;
        }
        const active=[];
        for(const row of rows) {
            if (!row || !/^[a-z0-9-]{8,60}$/.test(row.id) || !catalog.tasks.includes(row.kind)
                || !enabled("integrations",row.kind) || !Number.isFinite(row.at)) continue;
            const age=now-row.at;
            const duringHold=runtime.hold && row.at>=runtime.hold.from-1500 && row.at<=runtime.hold.to+2500 &&
                now-runtime.hold.to<=30000 && now-row.at<120000;
            if (row.status==="active" && age>=-5000 && age<30000) {
                active.push(row);
            } else if (age>=0 && (age<15000 || duringHold) && !runtime.seenTasks[row.id] && ["success","failure","cancel"].includes(row.status)) {
                runtime.seenTasks[row.id]=now;
                const download=row.kind==="download" && row.status==="success";
                const detail=download?short(row.detail || row.title):row.status==="failure"?"Exit "+clamp(row.exit,1,255,1):short(row.detail);
                if (!download || okCategory("download")) {
                    queueCard(descriptor(download?"Download complete":short(row.title) + (row.status==="success"?" finished":row.status==="cancel"?" cancelled":" failed"),
                        detail,row.status==="success"&&download?"download":row.status,row.status==="success"?"green":row.status==="failure"?"red":"amber",
                        6,duration("taskResult"),{key:"task-"+row.id,taskResult:true}),now);
                }
                if (row.status==="success") runtime.petSignal=download?"download":"play";
            }
        }
        runtime.taskRows=active.sort((a,b)=>a.started-b.started);
        for(const [id,at] of Object.entries(runtime.seenTasks)) if(now-at>60000) delete runtime.seenTasks[id];
    }
    async function telemetryLiving(now) {
        if (now - runtime.contextAt < 975) return;
        runtime.contextAt=now;
        const event=await take("livingSignal");
        if (event===1) {
            runtime.screenLocked=true;
            runtime.lockAt=now;
            runtime.current=null;
            runtime.queue=[];
            return;
        }
        if (event===2) {
            if (!runtime.lockAt || now-runtime.lockAt>=45000) {
                const local=runtime.date || dateParts(now,runtime.config), hour=Number(local.hour);
                const greeting=hour<12?"Good morning":hour<17?"Good afternoon":"Good evening";
                notify("unlock",greeting+(runtime.config.greetingName?", "+short(runtime.config.greetingName,18):""),
                    "Welcome back","unlock","purple",5,"notification",now,{key:"unlock",duration:3000});
            }
            runtime.screenLocked=false;
        }
        try {
            const hold=JSON.parse(await get_string_variable({variable_name:"TouchBarLiving.Context.resume"}) || "null");
            let inputs=[];
            if (hold?.to && hold.to!==runtime.hold?.to) {
                const previous=runtime.hold?.total || 0;
                const delta=Math.min(hold.total-previous,hold.to-hold.from);
                if (delta>0 && runtime.boot<=hold.from) {
                    if (runtime.current) runtime.current.started+=delta;
                    for (const event of runtime.queue) event.queued+=delta;
                }
                runtime.hold=hold;
                const key=variable("contextHeldSamples");
                inputs=JSON.parse(await get_string_variable(key) || "[]");
                await set_string_variable({...key,to:"[]"});
            }
            inputs.push(JSON.parse(await get_string_variable(variable("livingContext")) || "{}"));
            for (const input of inputs) {
                if (!(input.at>0) || input.at<=(runtime.hardwareAt || 0)) continue;
                if (input.at-(runtime.hardwareAt || input.at)>45000) {
                    runtime.hardware={};
                    runtime.routeCandidate=null;
                }
                runtime.hardwareAt=input.at;
                if (now-input.at<25000) hardwareEvents(input,now);
                updateTasks(input.tasks,now);
                preview(input.preview,now);
            }
        } catch (_) {}
        runtime.date=dateParts(now,runtime.config);
    }
    const petLevel = animal => 1 + Math.floor(animal.xp / 25);
    function petCard(kind, verb, now, menu = false) {
        if (!runtime.config.pet) return;
        const animal=runtime.saved.pets[kind], level=petLevel(animal), hex=kind==="cat"?"amber":"purple";
        const name=short(runtime.config.petNames[kind] !== defaults.petNames[kind] ? runtime.config.petNames[kind] : animal.name,22);
        const day=[runtime.date.year,runtime.date.month,runtime.date.day].join("-");
        if (verb==="rename") {
            openConfig();
            return;
        }
        if (verb==="stats") {
            const age=Math.max(0,Math.floor((now-animal.birth)/86400000));
            queueCard(descriptor(name + " · L"+level, "XP "+animal.xp+" · "+animal.care+" care · "+age+"d","pets/"+kind+"-stats",hex,9,4200,{explicit:true}),now);
            queueCard(descriptor("Happy "+animal.happiness+" · Hunger "+animal.hunger, "Energy "+animal.energy+" · ♥ "+animal.affection,
                "pets/"+kind+"-stats",hex,8,4200,{explicit:false}),now);
            queueCard(descriptor(animal.activeDays+" active days · "+catalog.accessories[animal.accessory],
                animal.lastAction?new Date(animal.lastAction).toLocaleDateString("en-CA"):"No care yet","pets/"+kind+"-stats",hex,8,3200),now);
            return;
        }
        if (!menu && verb==="pet" && now-(runtime.tapXP[kind] || 0)<6000) return;
        runtime.tapXP[kind]=now;
        const unlocked=Math.min(catalog.accessories.length,1+Math.floor((level-1)/2));
        if (verb==="accessory") animal.accessory=(animal.accessory+1)%unlocked;
        if (verb==="sleep" || verb==="wake") animal.sleeping=verb==="sleep";
        if (["play","ball","feed","treat"].includes(verb)) animal.sleeping=false;
        const before=level;
        const changes={feed:[1,-16,2,3,4],pet:[4,0,0,3,3],play:[8,2,-4,4,5],treat:[5,-8,2,2,4],ball:[6,2,-3,3,4],sleep:[1,0,10,1,2],wake:[2,0,1,1,2]};
        const reluctant = kind==="cat" && verb==="pet" && !menu && animal.care%7===6;
        const update=reluctant ? [0,0,0,1,1] : changes[verb];
        if (runtime.config.petProgression && update) {
            for (const [i,field] of ["happiness","hunger","energy","affection"].entries()) {
                animal[field]=Math.min(100,Math.max(0,animal[field]+update[i]));
            }
            animal.xp+=update[4];
            animal.care++;
            animal.lastAction=now;
            if(animal.lastDay!==day) { animal.lastDay=day; animal.activeDays++; }
        }
        if(menu || update) mutate();
        if (!menu && petLevel(animal)===before) return;
        const label=verb==="accessory"?catalog.accessories[animal.accessory]:petLevel(animal)>before?"Level "+petLevel(animal)+" reached":
            ({feed:"Fed",pet:"Petted",play:"Playtime",treat:"Treat given",ball:"Ball thrown",sleep:"Sleeping",wake:"Awake"})[verb];
        if(label) queueCard(descriptor(name,label,"pets/"+kind+"-"+(petLevel(animal)>before?"level":verb),hex,9,2800,{explicit:true}),now);
    }
    function feedFish(now, explicit=false) {
        const a=runtime.saved.aquarium;
        runtime.feedAt=state.clock;
        if (now-a.lastFeed >= 3500 && runtime.config.aquariumProgression) {
            const before=a.level;
            a.feeds++;
            a.level=Math.min(3,Math.floor(a.feeds/5));
            if(a.level!==before) a.view=-1;
            a.lastFeed=now;
            mutate();
            if(before!==a.level) queueCard(descriptor("Aquarium expanded", "New species unlocked","drive","green",8,2800),now);
        }
        if (explicit && ids[state.selected]!=="aquarium") {
            const level = a.view < 0 ? a.level : a.view;
            queueCard(descriptor("Aquarium fed", a.feeds + " feedings","download","blue",9,2800,
                {explicit:true, aquariumFrame:level}),now);
        }
    }
    function aquariumPath(now, level, feeding, f) {
        const a=runtime.saved.aquarium, night=Number(phase(runtime.date)===3);
        const down=state.down>0, up=state.up>0;
        const traffic=runtime.config.networkBubbles && a.bubbles ? Number(down)+2*Number(up) : 0;
        return "Living Frames/"+(state.pin ? "aquarium-pinned/" : "aquarium/")+level+"-"+night+"-"+(feeding?"feed":traffic)+"-"+(a.theme + (a.decor?0:2))+"/"+f+".png";
    }
    function aquariumControl(verb, now) {
        if (!runtime.config.aquarium) return;
        const a=runtime.saved.aquarium;
        if(verb==="feed") return feedFish(now,true);
        if(verb==="names") return openConfig();
        if(verb==="theme") { a.theme=1-a.theme; mutate(); }
        if(verb==="decor") { a.decor=!a.decor; mutate(); }
        if(verb==="bubbles") { a.bubbles=!a.bubbles; mutate(); }
        if(verb==="species") { a.view=a.view >= a.level ? 0 : a.view+1; mutate(); }
        if(verb==="collection" || verb==="species") {
            const level=verb==="collection"?a.level:Math.max(0,a.view);
            const list=catalog.fish.slice(3*level,3*level+3).map((name,i)=>short(runtime.config.fishNames[3*level+i] || name,15));
            queueCard(descriptor(list.join(" · "),3*(a.level+1)+"/12 unlocked","drive","blue",9,4700,{explicit:true}),now);
        } else {
            const detail=verb==="theme"?(a.theme?"Reef":"Kelp"):verb==="decor"?(a.decor?"Visible":"Hidden"):
                verb==="bubbles"?(a.bubbles?"Enabled":"Paused"):a.feeds+" feedings · "+(a.level+1)+"/4 stages";
            queueCard(descriptor(verb==="theme"?"Aquarium theme":verb==="decor"?"Aquarium decor":verb==="bubbles"?"Network bubbles":"Aquarium statistics",
                detail,"network","blue",9,2800,{explicit:true}),now);
        }
    }
    function openConfig() {
        void runShellScript({script:"/usr/bin/open -e " + quote(root+"/living-config.json")});
    }
    function doLivingCommand(id, now) {
        const command=commands[id];
        if(!command) return;
        const [group, verb]=command.split(".");
        if (group==="pet") petCard(runtime.petChoice || (ids[state.selected]==="dog"?"dog":"cat"),verb,now,true);
        if (group==="cat" || group==="dog") {
            runtime.petChoice=group;
            queueCard(descriptor("Pet controls",group==="cat"?"Pixel Cat selected":"Pixel Dog selected","pets/"+group+"-pet","amber",9,2200,{explicit:true}),now);
        }
        if (group==="aquarium") aquariumControl(verb,now);
        if (group==="tasks") {
            if(verb==="minimize") {
                runtime.minimized=!runtime.minimized;
                queueCard(descriptor("Task progress",runtime.minimized?"Minimized":"Showing active tasks","success","blue",9,2600,{explicit:true}),now);
            } else if(verb==="next") {
                runtime.minimized=false; runtime.taskIndex++;
            } else {
                const rows=runtime.taskRows;
                queueCard(descriptor(rows.length?short(rows.map(row=>row.title).join(" · "),44):"No active tasks",
                    rows.length+" running","compile","blue",9,3500,{explicit:true}),now);
            }
        }
        if(group==="eggs") {
            const unlocked=catalog.rare.filter(row=>runtime.saved.discoveries[row[0]]);
            if(verb==="log") {
                queueCard(descriptor("Easter egg discoveries",unlocked.length+"/15 found","eggs/wave","purple",9,3200,{explicit:true}),now);
                if(unlocked.length) queueCard(descriptor(short(unlocked.map(row=>row[1]).join(" · "),46),"Discovered","eggs/wave","purple",8,4200),now);
            }
        }
        if(group==="settings") openConfig();
    }
    function seasonal(now) {
        if(!runtime.config.seasonal || now-runtime.dailyAt<15000) return;
        runtime.dailyAt=now;
        const d=runtime.date, h=Number(d.hour), day=d.month+"-"+d.day, date=d.year+"-"+day;
        const possible=[];
        if(day==="12-31"&&h>=21) possible.push("countdown");
        if(day==="01-01") possible.push("newyear");
        if(day==="02-14") possible.push("hearts");
        if(day==="10-31") possible.push("halloween");
        if(d.month==="12") possible.push(day>="12-23"&&day<="12-26"?"festive":"snow");
        if(d.month==="10" && d.weekday==="Mon" && +d.day>=8 && +d.day<=14) possible.push("leaves");
        if(day==="07-01") possible.push("canada");
        if(runtime.config.diwaliDates.includes(date)) possible.push("diwali");
        if(runtime.config.birthday===day) possible.unshift("birthday");
        if(h===6||h===7) possible.push("dawn");
        if(h===18||h===19) possible.push("sunset");
        if(h===0) possible.push("midnight");
        if(h>=22) possible.push("sleep");
        if(d.weekday==="Fri"&&h>=17&&h<=21) possible.push("friday");
        if(["Sat","Sun"].includes(d.weekday)&&h>=9&&h<=18) possible.push("weekend");
        const key=possible.find(item=>runtime.saved.season[item]!==date);
        if(!key||runtime.active-runtime.lastEgg<540000) return;
        const title=catalog.spring[catalog.seasonal.indexOf(key)];
        queueCard(descriptor(title,key==="countdown"?(60-Number(d.minute))+" min to midnight":"",
            "eggs/"+key,"purple",3,duration("egg"),{onDisplay:()=>{runtime.saved.season[key]=date; mutate();runtime.lastEgg=runtime.active;}}),now);
    }
    function rareEvent(now) {
        if(!runtime.config.rareEvents || runtime.active<runtime.nextEgg || runtime.active-runtime.lastEgg<540000) return;
        const settings=runtime.config.rarity;
        const min=clamp(settings.minActiveMinutes,1,1440,24), max=clamp(settings.maxActiveMinutes,min,1440,52);
        runtime.nextEgg=runtime.active+60000*(min+Math.random()*(max-min));
        const entries=catalog.rare.filter(row=>!runtime.saved.discoveries[row[0]]);
        const rows=(entries.length?entries:catalog.rare).filter(row=>!runtime.eggHistory.includes(row[0]));
        const weights=rows.map(row=>clamp(settings[row[2]],0,100,1));
        let roll=Math.random()*Math.max(weights.reduce((a,b)=>a+b,0),90);
        const index=weights.findIndex(weight=>(roll-=weight)<0);
        if(index<0) return;
        const [key,title,rarity]=rows[index];
        queueCard(descriptor(title,rarity==="ultra"?"Ultra rare":rarity,"eggs/"+key,"purple",2,duration("egg"),
            {onDisplay:()=>{runtime.eggHistory=[...runtime.eggHistory,key].slice(-5);runtime.lastEgg=runtime.active;
                runtime.saved.discoveries[key] ||= now; mutate();}}),now);
    }
    function petContext(scene, now) {
        if(!runtime.config.pet || now-runtime.petAt<60000) return;
        const animal=runtime.saved.pets[scene];
        const idle=state.idle>=120, late=phase(runtime.date)===3;
        if (animal && (runtime.petSignal || idle || late || state.cpu>=70)) {
            const behavior=runtime.petSignal || (idle?"idle":late?"late":"cpu");
            runtime.petSignal=null;
            runtime.petAt=now;
            queueCard(descriptor(short(runtime.config.petNames[scene],22),
                ({charge:"Recharged",low:"Low battery",idle:"Napping",late:"Sleepy",cpu:"Watching the CPU",download:"Download complete",play:"Task complete"})[behavior],
                "pets/"+scene+"-"+behavior,"amber",1,2300),now);
        } else if(runtime.config.crossScenePets && ["train","aquarium","cyber","space","night","storm","comets"].includes(scene)
            && runtime.active>=180000 && Math.random()<0.04) {
            runtime.petAt=now;
            const kind=["train","night","storm"].includes(scene)?"dog":"cat";
            queueCard(descriptor(kind==="cat"?"Curious cat":"Curious dog","","pets/"+kind+"-"+scene,"amber",1,2500),now);
        } else runtime.petAt=now-48000;
    }
    function artName(id) {
        return id.includes("/") ? id : "icons/"+id;
    }
    async function cardImage(event, now) {
        if(event.aquariumFrame!==undefined) {
            return root+"/"+aquariumPath(now,event.aquariumFrame,true,Math.min(15,Math.floor((now-event.started)/175)));
        }
        const fps=clamp(runtime.config.overlayFPS,2,5,4) * (runtime.config.batterySaver && !state.powered ? 0.85 : 1);
        const count=event.icon.startsWith("eggs/")?16:12;
        const step=Math.min(count-1,Math.floor((now-event.started)*fps/1000));
        const art="Living Frames/"+artName(event.icon)+"/"+step+".png";
        if (event.icon.startsWith("eggs/") || event.icon.startsWith("pets/") || now-event.started<650) {
            if (now-event.started<event.duration-900 || !event.detail) return root+"/"+art;
        }
        if (!event.path && !event.cardAttempted) {
            event.cardAttempted=true;
            const key=runtime.skin+"-"+(++runtime.cardSeq);
            try {
                const request={key,title:short(event.title,45),detail:short(event.detail,33),tone:event.tone,
                    progress:event.progress,art:artName(event.icon)+"/"+Math.min(7,step)+".png"};
                const output=String(await runShellScript({script:"exec "+helper+" card "+quote(JSON.stringify(request))})).trim();
                if (output===root+"/Living Data/Cards/"+key+".png") event.path=output;
            } catch (_) {}
        }
        return event.path || root+"/"+art;
    }
    async function livingDisplay(now, elapsed, scene, tap, pending, command) {
        config(now);
        await bootLiving(now);
        await telemetryLiving(now);
        if(runtime.screenLocked) return state.drawing ? JSON.parse(state.drawing).icon_path : "";
        runtime.date ??= dateParts(now,runtime.config);
        runtime.active += elapsed;
        if(command) doLivingCommand(command,now);
        if(runtime.current && (now>runtime.current.started+runtime.current.duration
            || (runtime.current.category && !okCategory(runtime.current.category))
            || (runtime.current.taskResult && !runtime.config.tasks))) runtime.current=null;
        const tasks=runtime.config.tasks && !runtime.minimized ? runtime.taskRows : [];
        if(tap && runtime.current) {
            const path=runtime.current.destination;
            if(path && /^\/Volumes\/[^/]+\/?$/.test(path)) void runShellScript({script:"/usr/bin/open "+quote(path)});
            runtime.current=null; tap=false;
        } else if(tap && tasks.length) {
            runtime.taskIndex++; tap=false;
        }
        if(tap && scene==="aquarium" && runtime.config.aquarium) feedFish(now);
        if(tap && (scene==="cat" || scene==="dog")) petCard(scene,"pet",now);
        if(!runtime.current && !pending && !tasks.length) {
            seasonal(now); rareEvent(now); petContext(scene,now);
        }
        runtime.queue=runtime.queue.filter(item=>now-item.queued<ttl &&
            (!item.category||okCategory(item.category)) && (!item.taskResult||runtime.config.tasks));
        if (tasks.length && runtime.current?.priority<4) runtime.current=null;
        if (!runtime.current && !pending && runtime.queue.length && (!tasks.length || runtime.queue[0].priority>=5)) {
            const item=runtime.queue.shift();
            runtime.current={...item,started:now};
            item.onDisplay?.();
        }
        await saveLiving(now);
        if(runtime.current) return cardImage(runtime.current,now);
        if(tasks.length) {
            const row=tasks[runtime.taskIndex % tasks.length], ratio=clamp(row.percent,0,100,null);
            const phaseKey=Math.floor(now/4000), key=row.id+":"+phaseKey+":"+tasks.length;
            if (runtime.taskKey!==key) {
                const info=[ratio===null?"In progress":Math.round(ratio)+"%",short(row.detail,23),tasks.length>1?tasks.length+" tasks":""].filter(Boolean);
                runtime.taskKey=key;
                runtime.taskCard=descriptor(short(row.title,28),info.join(" · "),row.kind,"blue",4,Infinity,
                    {started:now,progress:ratio === null ? undefined : ratio});
            }
            return cardImage(runtime.taskCard,now);
        }
        return "";
    }
    function livingScene(scene,now) {
        if(scene!=="aquarium" || !runtime.config.aquarium || !runtime.saved || !runtime.date) return null;
        const aquarium=runtime.saved.aquarium;
        const level=!runtime.config.aquariumProgression?0:aquarium.view<0?aquarium.level:Math.min(aquarium.level,aquarium.view);
        const feeding=state.clock-(runtime.feedAt ?? -Infinity)<3500;
        const step=1000/Math.min(5,clamp(runtime.config.sceneFPS,1,5,4.5));
        const pacing=runtime.config.batterySaver && !state.powered ? Math.max(step,285) : step;
        const frame=feeding?Math.min(15,Math.floor((state.clock-runtime.feedAt)/218)):Math.floor(state.age/pacing)%64;
        return aquariumPath(now,level,feeding,frame);
    }
