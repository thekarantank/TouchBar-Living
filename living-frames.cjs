const { mkdirSync } = require("node:fs");
const { join } = require("node:path");
const { writeFrame, cycle, wrap, width } = require("./scene_frames.cjs");
const catalog = require("./living-catalog.json");
const root = join(__dirname, "Living Frames");
const track = (c, y, color) => c.box(0, y, width, 1, color);
const cat = ["#.#.....","####...#","##W#..#.","######..",".#####..","..#.#..."];
const dog = ["..###....",".#W##...#","#####..#.",".######..","..#####..","..#...#.."];
const person = [".WWW.",".WBW.","..W..",".CCC.","..C..",".C.C."];
const robot = [".AAA.","#WWW#","#A#A#",".###.",".#.#."];
const craft = [".AAA.","..A..",".WWWW.","########","##C##C##"];
const star = ["..#..","..#..","#####","..#..","..#.."];
const pet = (c,x,y,kind,look=false,color) => c.sprite(x,y,kind==="cat"?cat:dog,{ "#":color || (kind==="cat"?"amber":"dog"), W:"white"},look);
const scale = (f, n=16) => Math.sin(f / (n - 1) * Math.PI);
function series(group, name, frames, draw) {
    const folder = join(root, group, name);
    mkdirSync(folder,{recursive:true});
    for (let f=0;f<frames;f++) writeFrame(join(folder,`${f}.png`), c=>draw(c,f));
}
function burst(c,x,y,t,color) {
    for (let i=0;i<8;i++) {
        const angle = i*Math.PI/4;
        const px=x+Math.cos(angle)*t*1.8, py=y+Math.sin(angle)*t;
        c.dot(px,py,color);
        if (t>1) c.dot(px-1,py,color);
    }
}
const confetti = ["amber","pink","cyan","violet","mint","white","orange"];
const flecks = (c,f,tone) => {
    for(let i=0;i<26;i++) c.dot(wrap(i*57+f*(1+i%3),width),wrap(i*7+f,14),tone || confetti[i%7]);
};
const firework = (c,f,color) => {
    for (let i=0;i<5;i++) {
        const elapsed=wrap(f+i*4,16);
        if(elapsed<7) c.box(35+i*81,14-elapsed,1,2,color);
        else burst(c,35+i*81,6,(elapsed-6)*0.67,confetti[(i+Math.floor(f/3))%7]);
    }
};
const eggs = {
    ufo(c,f) {
        const x=145+Math.round(scale(f)*47), lift=scale(f,16);
        c.sprite(x,0,craft,{"#":"violet",A:"electric",W:"white",C:"cyan"});
        if(f>2&&f<13) for(let y=5;y<14;y++) c.box(x+3-y/3,y,1+y/2,1,y%2?"cyanDim":"violetDim");
        pet(c,x,8-lift*4,"dog"); track(c,14,"rail");
    },
    maintenance(c,f) {
        const x=14+23*f;
        track(c,13,"steel"); for(let n=x;n<width;n+=9) c.dot(n,12,"orange");
        c.sprite(x,6,robot,{"#":"steel",A:"amber",W:"cyan"}); c.box(x+6,9,8,1,"mint");
    },
    laser(c,f) {
        const x=120+f*12, y=6+3*cycle(f,6);
        pet(c,x-12,7+2*cycle(f,4),"cat"); burst(c,x,y,1.6,"glowRed"); track(c,14,"rail");
    },
    portal(c,f) {
        const s=scale(f);
        for(let i=0;i<40;i++) {
            const angle=i*Math.PI/20;
            c.dot(206+Math.cos(angle)*s*26,7+Math.sin(angle)*s*7,i%2?"electric":"violet");
        }
        if(f>4&&f<12) c.sprite(203,4,["..###..",".#####.","#W###W#",".#####.","..#.#.."],{"#":"mint",W:"ink"});
    },
    meteor(c,f) {
        const x=f*28-15;
        for(let i=0;i<42;i++) c.dot(x-i,1+f*0.65-i/10,i<8?"white":i<23?"amber":"redShade");
        burst(c,x,1+f*0.65,1.5,"orange"); flecks(c,0,"star");
    },
    wish(c,f) {
        const x=f*19+30;
        flecks(c,0,"star"); c.sprite(x,2+f/4,star,{"#":"yellow"});
        for(let i=1;i<9;i++) c.dot(x-4*i,3+f/4-i/3,i%2?"cream":"violet");
        if(f>8) for(let i=0;i<15;i++) burst(c,15+i*29,6,(f-8)/2,"cyan");
    },
    treasure(c,f) {
        const x=170+f*3;
        track(c,14,"sandstone"); pet(c,x,8-(f%3),"dog");
        for(let i=0;i<6;i++) c.dot(x+11+i,13-i*f%7,"sand");
        if(f>5) { c.box(237,10,10,5,"amber"); c.box(237,11,10,1,"desert"); c.box(242,11,1,2,"white"); burst(c,242,6,scale(f)*4,"yellow"); }
    },
    glitch(c,f) {
        pet(c,196,6,"cat"); c.dot(205,12,"red");
        for(let i=0;i<26;i++) c.box(wrap(i*57+f*19,413),i%15,2+Math.round(24*scale(f)),1,confetti[i%7]);
    },
    repair(c,f) {
        track(c,14,"tower"); const x=140+4*f;
        c.sprite(x,8,robot,{"#":"cyanDim",A:"electric",W:"white"});
        c.box(176,11,3,3,f<9?"redShade":"lime");
        if(f>=7) burst(c,177,11,Math.min(4,(f-7)/2),"amber");
    },
    construction(c,f) {
        track(c,14,"rail");
        for(let i=0;i<f;i++) c.box(183+(i%7)*6,12-Math.floor(i/7)*3,5,2,"sandstone");
        for(let i=0;i<3;i++) c.sprite(150+i*44+cycle(f+i,6)*6,7,person,{W:"yellow",B:"red",C:"orange"});
    },
    rainbow(c,f) {
        const colors=["red","orange","yellow","mint","cyan","violet"];
        for(let i=0;i<6;i++) for(let x=30;x<f*24+50;x++) {
            c.dot(x,10+cycle(x-14,650)*(-7)+i/2,colors[i]);
        }
        for(let x=0;x<width;x+=11) c.dot(x,13-(x+f)%4,"rain");
    },
    gold(c,f) { water(c,f,3,false,1,false); fish(c,40+f*21,5,11,false,f,1); },
    satellite(c,f) {
        flecks(c,0,"star"); const x=20+f*25;
        c.box(x,5,8,4,"steel"); c.box(x-12,4,11,5,"violet"); c.box(x+9,4,11,5,"violet");
        c.box(x-2,7,12,1,"white"); c.box(x+4,3,2,5,"cyan");
    },
    cargo(c,f) {
        const x=-36+f*30;
        track(c,13,"rail"); c.box(x,9,57,3,"redShade");
        c.box(x+3,6,13,3,"orange"); c.box(x+22,7,16,2,"steel");
        c.sprite(x+32,3,craft,{"#":"violet",W:"amber",A:"mint",C:"white"});
        for(let i=0;i<6;i++) c.box(x+i*10,12,3,1,"steel");
    },
    wave(c,f) {
        for(const x of [20,193,381]) {
            c.sprite(x,6,person,{W:"cream",B:"star",C:"electric"});
            c.box(x+4,6+cycle(f,5)*2,4,1,"cream");
        }
        track(c,14,"tower");
    },
};
const seasons = {
    hearts(c,f) {
        for(let i=0;i<11;i++) c.sprite(i*38,wrap(13-f+i*3,15),["##.##","#####",".###.","..#.."],{"#":i%2?"pink":"red"});
    },
    snow(c,f) { flecks(c,f,"steam"); track(c,14,"white"); },
    festive(c,f) {
        seasons.snow(c,f);
        for(let x=10;x<width;x+=20) {c.box(x,0,20,1,"forest"); c.box(x+7,1,3,2,confetti[(x+f)%7]);}
    },
    halloween(c,f) {
        for(let x=9;x<width;x+=43) {
            c.sprite(x,8,["..A..",".###.","#W#W#","#####",".#W#."],{"#":"orange",W:"ink",A:"leaf"});
            c.sprite(x+16+cycle(f+x,9)*4,wrap(x+f,6),[".###.","#W#W#","#####","#.#.#"],{"#":x%2?"electric":"steam",W:"ink"});
            c.sprite(x+28-cycle(f+x,6)*5,2,["#...#",".###.","..#.."],{"#":"violet"});
        }
    },
    leaves(c,f) { for(let i=0;i<21;i++) c.box(wrap(29*i+f*(1+i%3),width),wrap(i*3+f,15),2,1,["amber","red","sand"][i%3]); },
    canada(c,f) {
        for(let x=15;x<width;x+=54) c.sprite(x,4+cycle(f+x,12),["RWWWWR","RWRWWR","RWRRWR","RWRWWR","RWWWWR"],{R:"red",W:"white"});
    },
    diwali(c,f) {
        firework(c,f,"orange");
        for(let x=10;x<width;x+=36) {
            c.box(x,11,7,2,"redShade"); c.box(x+1,10,5,1,"orange");
            c.box(x+3,7+(f+x)%3,1,3,"amber"); c.dot(x+3,9,"white");
        }
    },
    birthday(c,f) { firework(c,f,"pink"); c.box(189,10,32,4,"pink"); c.box(189,9,32,1,"cream"); for(let x=193;x<219;x+=5) c.box(x,5,1,4,"amber"); },
    countdown(c,f) { firework(c,f,"cyan"); for(let x=195;x<220;x+=6) c.box(x,3,4,8, f<8?"steel":"violet"); },
    newyear(c,f) { firework(c,f,"electric"); },
    dawn(c,f) {
        c.box(0,7,width,8,"dusk"); c.box(0,12,width,3,"forest");
        for(let y=0;y<6;y++) c.box(199+y/2,10-y-Math.floor(f/3),15-y,1,"sun");
    },
    sunset(c,f) {
        c.box(0,4,width,10,"lightDusk"); c.box(0,10,width,4,"warmSky"); track(c,14,"sea");
        for(let y=0;y<6;y++) c.box(199+y/2,7+y+Math.floor(f/5),15-y,1,"sun");
    },
    midnight(c,f) { eggs.wish(c,f); },
    sleep(c,f) { track(c,14,"tower"); pet(c,190,9,"cat"); pet(c,213,9,"dog",true); flecks(c,Math.floor(f/4),"violet"); },
    friday(c,f) { firework(c,f,"pink"); },
    weekend(c,f) { pet(c,40+f*19,8+cycle(f,4)*2,"dog"); c.box(54+f*19,5+cycle(f,5)*3,3,3,"red"); track(c,14,"forest"); },
};

const fishArt = [
    [["..FFFF..","TFFFFFW.","..FFFF.."],"orange","cream",1.03,5],
    [["..CFCC..","TFCFWC..","..CFCC.."],"orange","white",0.94,8],
    [["TCCCW.","..FFFF"],"red","cyan",1.72,4],
    [["...F..","..FC..","TFCFW.","..FC..","...F.."],"cream","ink",1.25,6],
    [["C...FF..","CCFFFFW.","C...FF.."],"pink","violet",0.92,4],
    [["..FFF..",".FFFFW.","TFFFFF.","..FFF.."],"sand","olive",0.62,9],
    [["C..C..","CCFFW.","C..C.."],"mint","pink",1.53,5],
    [[".FF..",".FWF.",".F...",".F...",".FF.."],"amber","orange",0.41,8],
    [["..FFF..",".FFFFF.",".C.C.C.",".C...C."],"electric","cyan",0.65,5],
    [["..FFF..",".FFWFF.","FCFCFCF","C.C.C.C"],"pink","violet",0.39,10],
    [[".FFW..","FFCC..","..CC.."],"red","pink",0.74,11],
    [["..CCFC..","TFFCFFW.","..CCFC.."],"yellow","amber",1.2,6],
];
function fish(c,x,y,i,left,f,age) {
    const [body,main,alt]=fishArt[i];
    c.sprite(x,y,body,{F:main,C:alt,T:f%4<2?alt:main,W:"white"},left);
    if(age&&i!==7&&i!==8) c.dot(x+(left?0:body[0].length-2),y+1,main);
}
function water(c,f,level,night,network,theme) {
    c.box(0,0,width,15,night?"ink":theme%2?"aquaDark":"pond");
    c.box(0,13,width,2,night?"tower":theme%2?"sea":"moss");
    for(let x=0;x<width;x+=23) {
        c.box(x+cycle(f+x,16)*3,1,5,1,night?"tower":theme%2?"teal":"sea");
        c.dot(x+(f%5),3+(x%7),night?"star":"teal");
    }
    for(let x=4;x<width;x+=33) {
        const shift=Math.round(cycle(f+x,16)), height=2+(level>0?1:0)+(level>2?1:0);
        c.box(x,14-height,1,height,night?"teal":"leaf");
        c.box(x+shift,13-height,1,height-1,night?"sea":"jade");
        if(theme<2&&x%3===1) c.box(x+11,13,5,1,night?"steel":"olive");
        if(theme<2&&level>=2&&x%4===0) c.box(x+12,11,4,2,theme?"pink":"sandstone");
    }
    for(let i=0;i<12;i++) {
        const lane=network===3?i%2+1:network, count=lane?12:4;
        if(i>=count) break;
        const x=wrap(31*i+11+cycle(i+f,8)*3,width), y=wrap(i*3-f,11)+1;
        const color=lane===1?"cyan":lane===2?"electric":"teal";
        c.dot(x,y,color);
        if(lane&&i%3===0) c.dot(x+1,y-1,color);
    }
}
function aquarium(c,f,level,night,network,theme,feeding=false,pin=false) {
    water(c,f,level,night,network,theme);
    const lanes = 3;
    for(let i=0;i<lanes;i++) {
        const species=level*3+i, [,color,,speed,depth]=fishArt[species];
        const wave=cycle(f,64), travel=Math.floor(26+wave*(22+speed*13));
        const flip=f>=16&&f<48, lane=31+i*127;
        const drawX=feeding?lane+(206-lane)*scale(f)*(.48+i*.15):lane+travel;
        const drawY=feeding?Math.min(10,depth+scale(f)*4):depth+Math.round(cycle(f*(i+1)+i*7,32));
        fish(c,drawX,drawY,species,feeding?i===2:flip,f,level>=2);
        if(feeding&&f>=10) { c.dot(drawX+6,drawY-2,color); c.dot(drawX+8,drawY-3,"cyan"); }
    }
    if(feeding) for(let i=0;i<4;i++) c.dot(205+i*3,2+Math.min(10,Math.floor(f*.65+i*.6)),"amber");
    if (f%32>18) c.sprite(389,8,[".FFF.","FF.FF",".F.F."],{F:night?"tower":"sea"});
    if (pin) {
        c.box(400,1,10,9,"ink");
        c.sprite(401,2,["..PPPP..",".PPPPPP.","...PP...","...PP...","..PPPP..","...PP...","...P...."],{P:"electric"});
    }
}
for(let level=0;level<4;level++) for(let night=0;night<2;night++) {
    for(let theme=0;theme<4;theme++) {
        for (const pin of [false,true]) {
            const group=pin?"aquarium-pinned":"aquarium";
            for(let network=0;network<4;network++) {
                series(group,`${level}-${night}-${network}-${theme}`,64,(c,f)=>aquarium(c,f,level,night,network,theme,false,pin));
            }
            series(group,`${level}-${night}-feed-${theme}`,16,(c,f)=>aquarium(c,f,level,night,0,theme,true,pin));
        }
    }
}
const actions=["feed","pet","play","treat","ball","sleep","wake","stats","accessory","level","low","charge","cpu","idle","late","download","packet","train","aquarium","cyber","space","night","storm","comets"];
for(const kind of ["cat","dog"]) for (const action of actions) series("pets",`${kind}-${action}`,12,(c,f)=>{
    const x=85+21*f, moving=["play","ball","wake","packet","train","comets","night"].includes(action);
    const sleepy=["sleep","idle","late"].includes(action);
    const foreground=moving?x:194;
    if (["train","aquarium","cyber","space","night","storm","comets"].includes(action)) {
        if(action==="aquarium") water(c,f,0,false,1,false);
        else if(action==="storm") flecks(c,f,"rain");
        else if(action==="train") eggs.cargo(c,f);
        else if(action==="space"||action==="comets") flecks(c,f,"star");
        else if(action==="cyber") for(let i=0;i<14;i++) c.box(i*33,9-i%5,17,i%5+6,"tower");
        else track(c,12,"steel");
    }
    track(c,14,"rail");
    pet(c,foreground,sleepy?9:moving?7+cycle(f,5)*2:7,kind,action==="pet"&&f%6<2);
    if(sleepy) c.sprite(foreground+9+Math.floor(f/2),4-f%3,["###","..#",".#.","###"],{"#":"electric"});
    else if(["play","ball","packet"].includes(action)) c.box(x+16,8+cycle(f,5)*3,3,3,"red");
    else if(["low","charge"].includes(action)) { c.box(208,6,13,7,"steel"); c.box(209,7,action==="low"?2:1+f,5,action==="low"?"red":"lime"); }
    else if(["feed","treat"].includes(action)) { c.box(209,11,9,2,"redShade"); c.box(210,10,6-f%4,1,"amber"); }
    else if(action==="accessory") { c.box(foreground,6,6,1,"pink"); c.box(foreground+2,4,3,2,"violet"); }
    else if(action==="cpu") burst(c,208,6,2+cycle(f,5),"orange");
    else if(action==="space") c.box(foreground-1,6,5,1,"cyan");
    else if(action==="storm") c.box(foreground,8,7,1,"yellow");
    else burst(c,212,6,2+scale(f,12)*3,action==="level"?"amber":"pink");
});
function icon(c,x,f,name,color) {
    switch(name) {
        case "plug": case "unplug": case "full": case "low":
            c.box(x,4,16,8,"steel"); c.box(x+16,6,2,4,"steel"); c.box(x+1,5,14,6,"ink");
            c.box(x+2,6,name==="full"?12:name==="low"?2:1+(name==="plug"?f:11-f),4,color);
            if(name==="unplug") c.box(x-7-f,7,6,1,"steam");
            break;
        case "network": case "offline": case "online":
            for(let i=0;i<3;i++) c.box(x+i*3,4+i*3,18-i*6,1,i<=f%4?color:"steel");
            if(name==="offline") c.box(x+3+f%8,3,2,8,"red");
            break;
        case "git":
            c.box(x,7,21,1,color); c.box(x+6,4,10,1,"violet"); c.box(x+6,4,1,4,"violet"); c.box(x+16,4,1,4,"violet"); c.box(x+f,6,2,3,"white");
            break;
        case "docker":
            c.box(x,9,24,3,"sea"); c.box(x+6+f%5,6,6,2,color); c.box(x+11,3+f%3,6,2,"cyan"); break;
        case "ollama":
            for(let i=0;i<5;i++) {c.box(x+3*i,4+i%3*2,2,2,i<=f%6?color:"steel"); c.dot(x+2+3*i,5+i%3*2,"violet");} break;
        case "photo": case "heic": case "video": case "convert": case "shot":
            c.box(x,4,20,9,"steel"); c.box(x+1,5,18,7,"ink");
            c.box(x+6,8-f%3,4,3,color); c.box(x+11,6+f%4,4,3,"sea"); break;
        case "compile": case "brew":
            c.box(x,12,23,1,"steel");
            for(let i=0;i<5;i++) c.box(x+i*4,11-i%3*2,3,1+i%3*2,i<=f%6?color:"tower"); break;
        case "display":
            c.box(x,3,16,9,"steel"); c.box(x+1,4,14,7,color); c.box(x+7,12,3,1,"steam"); c.box(x+18,6,8,5,"violet"); break;
        case "bluetooth":
            c.box(x+8,2,1,11,color);
            for(let i=0;i<4;i++) { c.dot(x+8+i,2+i,color); c.dot(x+8+i,12-i,color); c.dot(x+4+i,8-i,color); c.dot(x+4+i,6+i,color); }
            break;
        case "success": case "failure": case "cancel":
            for(let i=0;i<7;i++) { c.dot(x+i,6+i/2,color); c.dot(x+6+i,9-i,color); }
            if(name==="failure"||name==="cancel") c.box(x+2,6,11,2,color);
            break;
        default:
            c.box(x,6,19,7,"steel"); c.box(x+2,5,7,2,color); c.box(x+1,7,17,5,color);
            c.box(x+4+f%9,7,2,2,"white");
    }
}
const icons=["plug","unplug","full","low","bluetooth","drive","eject","network","offline","online","shot","download","unlock","display","success","failure","cancel",...catalog.tasks];
for(const name of new Set(icons)) series("icons",name,12,(c,f)=>{
    const tone=["low","offline","failure"].includes(name)?"red":name==="unplug"?"amber":["success","full","online"].includes(name)?"lime":"cyan";
    for(let x=6;x<width;x+=17) c.box(x,13,3+Math.floor(scale(f,12)*4),1,f%6===Math.floor(x/17)%6?tone:"tower");
    icon(c,16,f,name,tone); icon(c,377,11-f,name,tone);
});

Object.entries(eggs).forEach(([key, draw])=>series("eggs",key,16,draw));
Object.entries(seasons).forEach(([key, draw])=>series("eggs",key,16,draw));
