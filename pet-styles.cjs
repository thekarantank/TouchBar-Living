// Recolour or decorate the existing indexed sprites without changing their timing or movement.
const { mkdirSync, readdirSync, readFileSync, writeFileSync } = require("node:fs");
const { dirname, join } = require("node:path");
const { crc32, deflateSync, inflateSync } = require("node:zlib");
const source = process.argv[2] || __dirname;
const root = join(__dirname,"Living Frames","pet-styles");
const signature=Buffer.from([137,80,78,71,13,10,26,10]);
const accent = [[255,143,188],[137,228,255],[191,103,243],[110,222,143],[238,103,109],[218,184,246]];
const shapes = [
    ["#.#",".#.","#.#"], ["##.##","#W#W#"], ["####",".###","..#."],
    ["####","..#."], [".##.","###.","WWWW","...W"]
];
const pin=["..PPPP..",".PPPPPP.","...PP...","...PP...","..PPPP..","...PP...","...P...."];
function chunk(type, data) {
    const key=Buffer.from(type), size=Buffer.alloc(4), end=Buffer.alloc(4), all=Buffer.concat([key,data]);
    size.writeUInt32BE(data.length);
    end.writeUInt32BE(crc32(all));
    return Buffer.concat([size,all,end]);
}
function parts(file) {
    const png=readFileSync(file), data={};
    for(let p=8;p<png.length;) {
        const count=png.readUInt32BE(p), type=png.toString("ascii",p+4,p+8);
        const bytes=png.subarray(p+8,p+8+count);
        data[type]=data[type]?Buffer.concat([data[type],bytes]):bytes;
        p+=12+count;
    }
    data.rows=inflateSync(data.IDAT);
    return data;
}
function fur(palette, rgb) {
    for(let i=0;i<palette.length;i+=3) {
        if(rgb.every((part,j)=>palette[i+j]===part)) return i/3;
    }
    return -1;
}
function renders(file, kind, name) {
    const { IHDR, PLTE, tRNS, rows }=parts(file);
    const width=IHDR.readUInt32BE(0), stride=width+1;
    const hue=fur(PLTE,kind==="cat"?[249,165,93]:[213,144,83]);
    if(hue<0) throw Error("Original pet colour missing "+file);
    const coords=[];
    for(let y=0;y<14;y++) for(let x=0;x<width;x++) if(rows[y*stride+x+1]===hue) coords.push([x,y]);
    const xmin=Math.min(...coords.map(p=>p[0])), xmax=Math.max(...coords.map(p=>p[0]));
    const ymin=Math.min(...coords.map(p=>p[1]));
    const f=Number(name.split("-")[0]);
    const front=kind==="cat" ? !name.startsWith("walk-") : name.includes("-sleep");
    const left=kind==="cat" ? name.includes("-left") : f>32&&!name.includes("-hit");
    const head=front?Math.round((xmin+xmax)/2):left?xmin+4:xmax-5;
    for(let style=1;style<=6;style++) {
        const pixels=Buffer.from(rows), palette=Buffer.from(PLTE);
        const shade=palette.length/3;
        const apply=(shape,x,y)=>{
            shape.forEach((line,dy)=>[...line].forEach((letter,dx)=>{
                if(letter==="." || y+dy<0 || y+dy>=15 || x+dx<0 || x+dx>=width) return;
                pixels[(y+dy)*stride+x+dx+1]=shade+({W:1,P:2,B:3}[letter]||0);
            }));
        };
        if(style===6) palette.set(accent[style-1],hue*3);
        else {
            const y=Math.max(0,ymin+[0,3,6,6,-1][style-1]);
            apply(shapes[style-1],head-(style===3||style===4?(left?-1:4):2),y);
        }
        const combined=Buffer.concat([palette,Buffer.from([...accent[style-1],244,242,255,192,202,236,22,27,39])]);
        for(const pinned of [false,true]) {
            if(pinned){apply(Array(9).fill("BBBBBBBBBB"),400,1);apply(pin,401,2);}
            const out=join(root,pinned?"pinned":"plain",kind,String(style),name);
            mkdirSync(dirname(out),{recursive:true});
            writeFileSync(out,Buffer.concat([signature,chunk("IHDR",IHDR),chunk("PLTE",combined),chunk("tRNS",tRNS),
                chunk("IDAT",deflateSync(pixels)),chunk("IEND",Buffer.alloc(0))]));
        }
    }
}
for(const [kind, dir] of [["cat","Pixel Cat/Wide Walk Frames"],["dog","Deluxe Scene Frames/dog"]]) {
    for(const name of readdirSync(join(source,dir))) if(name.endsWith(".png")) renders(join(source,dir,name),kind,name);
}
