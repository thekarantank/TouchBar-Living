const { mkdirSync } = require("node:fs");
const { join } = require("node:path");
const { width, height, writeFrame, wrap, cycle } = require("./scene_frames.cjs");

const root = join(__dirname, "Deluxe Scene Frames");
const middle = Math.floor(width / 2);
const round = Math.round;
const tau = Math.PI * 2;
const hash = (n) => (Math.imul((n ^ (n >>> 13)) * 127 | 0, 15485863) >>> 8) & 0xffff;
const chance = (n, top) => hash(n) % top;
const range = (count) => Array.from({length: count}, (_, i) => i);

function line(c, x1, y1, x2, y2, color) {
    const steps = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1), 1);
    for (let i = 0; i <= steps; i++) c.dot(x1 + (x2 - x1) * i / steps, y1 + (y2 - y1) * i / steps, color);
}

function stars(c, frame, count = 48) {
    for (let n = 0; n < count; n++) {
        const x = wrap(chance(n + 180, width) - frame * (1 + n % 3) * 0.25, width);
        const y = chance(n + 725, height - 1);
        c.dot(x, y, n % 11 === Math.floor(frame / 7) % 11 ? "white" : "star");
    }
}

function meteor(c, x, y, color = "cream") {
    for (let t = 1; t < 14; t++) c.dot(x + t, y - t / 5, t < 6 ? "star" : "tower");
    c.dot(x, y, color);
    c.dot(x + 1, y, color);
}

const glyphs = [
    ["###", "#.#", "#.#", "#.#", "###"], [".#.", "##.", ".#.", ".#.", "###"],
    ["###", "..#", "###", "#..", "###"], ["###", "..#", ".##", "..#", "###"],
    ["#.#", "#.#", "###", "..#", "..#"], ["###", "#..", "###", "..#", "###"],
    ["###", "#..", "###", "#.#", "###"], ["###", "..#", ".#.", ".#.", ".#."],
    [".#.", "#.#", ".#.", "#.#", ".#."], ["###", "#.#", "###", "..#", "###"],
    [".#.", "###", "#.#", "###", "#.#"], ["##.", "#.#", "##.", "#.#", "##."],
    ["###", "#..", "#..", "#..", "###"], [".#.", "###", ".#.", ".#.", "###"],
];

function matrix(c, frame, level, hit) {
    const bright = ["white", "lime", "jade", "leaf", "forest", "moss"];
    for (let col = 0; col * 7 < width; col++) {
        if (chance(col + 500, 10) > 4 + level * 2 && !hit) continue;
        const speed = (0.45 + chance(col, 9) * 0.13) * (hit ? 2.8 : 1);
        const head = Math.floor(frame * speed) + chance(col + 310, 40);
        const tail = 2 + chance(col + 113, 5);
        for (let j = 0; j < tail; j++) {
            const y = wrap(head * 2 - j * 6, 25) - 5;
            const art = glyphs[chance(col * 29 + Math.floor(head / 3) * 7 + j * 71, glyphs.length)];
            c.sprite(col * 7 + (hit ? (frame % 3) - 1 : 0), y, art, {"#": bright[Math.min(j, bright.length - 1)]});
        }
    }
    if (hit) {
        const y = wrap(frame * 2, height);
        for (let x = 0; x < width; x += 9) c.box(x, y, 3 + chance(x + frame, 6), 1, frame < 3 ? "lime" : "leaf");
    }
}

function cyber(c, frame, hit) {
    c.box(0, 0, width, height, "ink");
    stars(c, frame, 23);
    for (let i = 0; i < 55; i++) {
        const x = wrap(i * 8 - frame * 0.6, 440) - 8;
        const h = 3 + chance(i + 99, 9);
        c.box(x, 13 - h, 7, h, i % 3 === 0 ? "lightDusk" : "tower");
        for (let y = 14 - h; y < 12; y += 3) {
            if (chance(i * 7 + y, 4)) c.dot(x + 2, y, i % 2 ? "violet" : "neonBlue");
        }
    }
    for (let i = 0; i < 34; i++) {
        const x = wrap(i * 13 - frame * 1.65, 442) - 9;
        const h = 3 + chance(i + 873, 10);
        const hue = ["tealNeon", "hotPink", "violet", "cyan"][i % 4];
        c.box(x, 14 - h, 10, h, "graphite");
        c.box(x + 1, 14 - h, 5, 1, hue);
        if (i % 4 === 0) c.dot(x + 3, 13 - h, "white");
        for (let y = 16 - h; y < 13; y += 2) {
            c.dot(x + 2, y, chance(i * 13 + y + Math.floor(frame / 13), 4) ? hue : "tower");
            c.dot(x + 7, y + 1, i % 2 ? "neonBlue" : "pink");
        }
        if (hit && Math.abs(x - frame * 30) < 35) c.box(x + 8, 14 - h, 1, h, "hotPink");
    }
    c.box(0, 13, width, 2, "asphalt");
    for (let j = 0; j < 10; j++) {
        const x = wrap(j * 49 - frame * (2 + (j % 3)), width + 18) - 8;
        c.box(x, 12 + j % 2, 5, 1, j % 2 ? "tealNeon" : "pink");
        c.dot(x + 5, 12 + j % 2, "white");
    }
    for (let n = 0; n < 22; n++) {
        const x = wrap(chance(n + 1397, width) - frame * 2, width);
        const y = wrap(frame * 2 + chance(n + 651, 23), 17);
        c.dot(x, y, "rainDim");
    }
    if (hit || frame % 64 > 45) {
        const x = hit ? frame * 29 - 15 : (frame - 45) * 25;
        c.sprite(x, 3, ["..ccccc....", ".ccpcpccc..", "cccccccccw.", "..p...p...."], {c:"cyan", p:"hotPink", w:"white"});
    }
}

function ecg(c, frame, level, hit) {
    for (let x = 0; x < width; x += 12) {
        for (let y = 1; y < height; y += 3) c.dot(x, y, "grid");
    }
    for (let x = 0; x < width; x++) if (x % 3 === 0) c.dot(x, 8, "grid");
    const beat = [0,0,0,-1,-2,-1,0,1,-5,5,-2,0,0,-1,-2,-1,0,0,0];
    const gap = hit ? 36 : [66, 47, 34][level];
    const drift = frame * (hit ? 10 : 3 + level * 1.25);
    let prior = 8;
    for (let x = 0; x < width; x++) {
        const offset = Math.floor(wrap(x + drift, gap));
        const y = 8 + round((beat[offset] || 0) * (hit ? 1.28 : 1));
        const sweep = wrap(x + drift * 0.9, width);
        const shade = sweep > width - 25 ? "lime" : sweep > width - 120 ? "jade" : sweep > width - 230 ? "leaf" : "forest";
        line(c, x - 1, prior, x, Math.max(0, Math.min(14, y)), shade);
        if (offset === 8) c.dot(x, Math.max(0, y), "white");
        prior = Math.max(0, Math.min(14, y));
    }
}

const dinosaur = [
    "..........gggggg.",
    ".........ggggwggg",
    ".........ggggggg.",
    "........gggR.....",
    "g......gggRRg....",
    "gg....ggggR......",
    ".gggggggggg......",
    "...ggggggg.......",
];
const dinosaurShades = {g:"jade", R:"red", w:"white"};
function dino(c, frame, mode = 0) {
    const night = mode === 2 || (mode === 0 && frame >= 64);
    c.box(0, 0, width, height, night ? "ink" : "sky");
    if (night) stars(c, frame, 32);
    const sun = night ? "phaseMoon" : "cream";
    c.box(width - 35, 1, 7, 3, sun);
    c.box(width - 34, 0, 5, 5, sun);
    for (let i = 0; i < 9; i++) {
        const x = wrap(i * 57 - frame, width + 25) - 11;
        const y = 2 + chance(i + 601, 3);
        c.box(x, y, 9, 1, night ? "tower" : "paleSky");
        c.box(x + 3, y - 1, 4, 1, night ? "tower" : "paleSky");
    }
    c.box(0, 13, width, 2, night ? "desert" : "sandstone");
    for (let i = 0; i < 48; i++) {
        const x = wrap(i * 9 - frame * 5, width);
        c.dot(x, 14, i % 2 ? "desert" : "sand");
    }
    const player = 86;
    const local = wrap(frame, 32);
    const obstacle = player + 10 + (21 - local) * 7;
    for (const x of [obstacle, obstacle + 224]) {
        c.box(x, 11, 3, 3, night ? "forest" : "leaf");
        c.dot(x - 1, 12, "leaf");
        c.dot(x + 3, 11, "jade");
    }
    const auto = local > 15 && local < 26 ? Math.sin((local - 15) / 11 * Math.PI) : 0;
    const up = mode ? Math.max(0, Math.sin(frame / 15 * Math.PI)) * 4 : auto * 3;
    const y = 4 - round(up);
    c.sprite(player, y, dinosaur, dinosaurShades);
    for (const [i, x] of [5, 8].entries()) {
        const step = (frame + i * 2) % 4;
        c.dot(player + x + (step === 3 ? 1 : 0), y + 8, "leaf");
        c.dot(player + x - (step < 2 ? 1 : 0), y + 9 - (up > 1 ? 1 : 0), "jade");
    }
    if (mode) {
        for (let n = 0; n < 8; n++) c.dot(player - n * 3 - frame, 12 - chance(n + frame, 3), "cream");
    }
    if (frame % 37 > 25) {
        const x = width - wrap(frame * 9, width);
        c.sprite(x, 4, [".#.#.", "..#.."], {"#": night ? "star" : "desert"});
    }
    if (night && local > 22 && local < 29) meteor(c, width - (local - 22) * 19, 2 + (local - 22) / 2);
}

function disc(c, x, y, radius, shade, light) {
    for (let dx = -radius; dx <= radius; dx++) for (let dy = -radius; dy <= radius; dy++) {
        if (dx * dx + dy * dy <= radius * radius + 0.35) c.dot(x + dx, y + dy, dx + dy < -radius / 2 ? light : shade);
    }
}
function solar(c, frame, hit) {
    stars(c, frame, 62);
    for (let x = 12; x < width - 12; x += 7) {
        c.dot(x, 9 + cycle(x + 3, 116), "tower");
        if ((x + frame) % 13 < 3) c.dot(x, 5 + chance(x, 4), "steel");
    }
    disc(c, middle, 7, 7, "desert", "sandstone");
    disc(c, middle, 7, 5, "sun", "cream");
    c.dot(middle + round(cycle(frame, 23) * 3), 4, "white");
    const planets = [
        [25,1,"sand","cream",5], [48,1,"orange","amber",4], [76,2,"planet","cyan",3],
        [109,1,"red","pink",2], [146,3,"sandstone","cream",2], [188,2,"violet","electric",1],
    ];
    planets.forEach(([orbit,r,color,light,speed], i) => {
        const spin = hit ? frame * 3.4 : frame;
        const a = spin / 64 * tau * speed + i * 1.47;
        const x = middle + Math.cos(a) * orbit;
        const y = 7 + Math.sin(a) * (2.5 + i * 0.37);
        if (i === 4) line(c, x - 5, y + 2, x + 5, y - 2, "cream");
        if (radiusClear(x, y)) disc(c, round(x), round(y), r, color, light);
        if (i === 2 || i === 5) c.dot(x + Math.cos(a * 3) * 4, y + Math.sin(a * 3) * 2, "white");
    });
    if (hit) meteor(c, width - frame * 24, 12 - frame / 2, "cyan");
}
function radiusClear(x, y) {
    return Math.abs(x - middle) > 6 || Math.abs(y - 7) > 4;
}

function packets(c, frame, down, up) {
    const edge = 19;
    c.box(edge, 4, width - 2 * edge, 1, "aquaDark");
    c.box(edge, 10, width - 2 * edge, 1, "violetDim");
    for (let x = edge + 6; x < width - edge; x += 11) c.dot(x, 7, "rail");
    function lane(level, direction, y, soft, bright) {
        const spacing = [103, 65, 41, 25][level];
        const speed = [3, 5, 8, 13][level];
        let signal = false;
        for (let j = 0; j * spacing < width; j++) {
            const offset = wrap(j * spacing + frame * speed, width - 2 * edge);
            const x = direction > 0 ? edge + offset : width - edge - offset;
            c.box(x - 2, y - 1, 4, 3, soft);
            c.box(x - 1, y, 3, 1, level === 0 ? soft : bright);
            if (level > 1) c.dot(x + direction * 2, y, "white");
            signal ||= offset >= width - 2 * edge - 13;
        }
        return signal;
    }
    const received = lane(down, -1, 4, "cyanDim", "cyan");
    const sent = lane(up, 1, 10, "violetDim", "electric");
    for (const [x, flash, color] of [[2, received, "cyan"], [width - 20, sent, "electric"]]) {
        c.box(x, 1, 17, 13, "tower");
        c.box(x + 1, 2, 15, 11, "graphite");
        for (const y of [3, 7, 11]) {
            c.box(x + 2, y, 12, 2, "rail");
            c.dot(x + 12, y, flash || (frame + y) % 9 === 0 ? color : "teal");
            c.box(x + 3, y, 4, 1, "steel");
        }
    }
}

const mountainTones = [
    ["warmSky","sand","lightDusk","dusk","forest","teal","cream"],
    ["sky","paleSky","planet","planetDark","forest","teal","sun"],
    ["dusk","warmSky","lightDusk","ink","moss","rain","amber"],
    ["ink","tower","planetDark","graphite","moss","aquaDark","phaseMoon"],
];
function mountain(c, frame, phase, hit) {
    const [top, horizon, far, near, trees, lake, sun] = mountainTones[phase];
    c.box(0, 0, width, 9, top);
    c.box(0, 5, width, 4, horizon);
    if (phase === 3) stars(c, frame, 57);
    disc(c, middle + (phase - 1) * 51, [6,2,6,3][phase], 3, sun, "cream");
    for (let i = 0; i < 10; i++) {
        const x = wrap(i * 44 - frame / 2, width + 34) - 16;
        c.box(x, 2 + i % 3, 12, 1, phase === 3 ? "tower" : "cream");
    }
    for (let x = 0; x < width; x++) {
        const remote = 6 - Math.abs(cycle(x + frame * 0.6, 92)) * 4 + cycle(x, 47);
        const ridge = 10 - Math.abs(cycle(x - frame * 1.2, 68)) * 5 + cycle(x, 36);
        c.box(x, round(remote), 1, 10 - round(remote), far);
        c.box(x, round(ridge), 1, 12 - round(ridge), near);
    }
    c.box(0, 12, width, 3, lake);
    for (let i = 0; i < 31; i++) {
        c.box(wrap(i * 29 - frame * ((i % 3) + 1), width), 12 + i % 3, 3 + i % 5, 1, phase === 3 ? "tower" : "rain");
    }
    for (let i = 0; i < 28; i++) {
        const x = wrap(i * 17 - frame * 2.4, width + 12) - 5;
        if (chance(i + 307, 6) < 3) continue;
        const tall = chance(i + 5, 3);
        c.dot(x, 8 - tall, trees);
        c.box(x - 1, 9 - tall, 3, tall + 4, trees);
        c.box(x - 2, 11, 5, 2, trees);
    }
    if (phase === 3 && (hit || frame > 53)) for (let n = 0; n < (hit ? 6 : 1); n++) {
        meteor(c, wrap(width + n * 72 - frame * 19, width), 5 + n % 3);
    }
    if (phase < 3 && (hit || frame % 43 > 35)) for (let n = 0; n < (hit ? 11 : 4); n++) {
        const x = wrap(frame * 19 + n * 13, width);
        const y = 1 + n % 4;
        c.sprite(x, y, frame % 2 ? ["b...b", ".b.b.", "..b.."] : [".b.b.", "b.b.b"], {b:"ink"});
    }
}

const dogArt = [
    "...............dd....",
    "..............ddds...",
    "..............dddsdd.",
    "....ddddddd..ddwwdnd.",
    "...dddddddddddddwwdn.",
    "..ddddddddddddddwww..",
    "..dddsdddddddddd.....",
    "...dddddddddddd......",
];
const dogShade = {d:"dog", s:"dogShade", w:"cream", n:"ink"};
function dog(c, frame, mode) {
    const power = mode === "run";
    const play = mode === "play" || power && frame % 48 < 11;
    const sleeping = mode === "sleep";
    const excited = mode === "hit";
    const ball = play && !excited;
    c.box(0, 14, width, 1, "rail");
    for (let i = 0; i < 32; i++) {
        const x = wrap(i * 15 - frame, width);
        c.dot(x, 13, "forest");
        if (i % 3 === 0) c.dot(x + 1, 12, "moss");
    }
    const travel = wrap(frame, 64) / 64;
    const x = sleeping ? middle - 13 : excited ? middle - 13 : round(12 + (width - 51) * (1 - Math.abs(travel * 2 - 1)));
    const flip = travel > 0.5 && !excited;
    const jump = excited ? round(Math.max(0, Math.sin(frame / 16 * Math.PI)) * 5) : play ? round(Math.abs(cycle(frame, 12)) * 2) : 0;
    const sit = !sleeping && !excited && frame % 31 >= 25;
    const stretch = !sleeping && !excited && !sit && frame % 23 === 1;
    const y = sleeping ? 7 : sit ? 5 : stretch ? 5 : 3 - jump;
    if (sleeping) {
        c.box(x + 1, 10, 13, 4, "dogShade");
        c.box(x + 4, 9 - (frame % 13 < 4 ? 1 : 0), 11, 3, "dog");
        c.box(x + 13, 10, 7, 3, "cream");
        c.dot(x + 17, 11, "ink");
        c.sprite(x + 20 + frame % 3, 3, [".zzz", "..z.", ".z..", ".zzz"], {z:"cyan"});
    } else {
        c.sprite(x, y, dogArt, dogShade, flip);
        const at = (n) => x + (flip ? 20 - n : n);
        const tail = frame % 2 === 0 || excited ? 2 : 4;
        line(c, at(3), y + 5, at(0), y + tail, "dogShade");
        if (sit) {
            c.box(at(9), y + 7, 5, 2, "dogShade");
            c.box(at(14), 13, 3, 1, "cream");
        } else if (stretch) {
            line(c, at(5), y + 7, at(1), 13, "dogShade");
            line(c, at(14), y + 6, at(19), 13, "cream");
        } else {
            for (const [i, foot] of [4,7,13,16].entries()) {
                const aim = foot + ((frame + i * 2) % 4 < 2 ? -1 : 1);
                line(c, at(foot), y + 6, at(aim), y + 9 + (i % 2), i % 2 ? "cream" : "dogShade");
            }
        }
    }
    if (ball) disc(c, x + (flip ? -22 : 35), 11 - Math.abs(cycle(frame, 10)) * 6, 2, "red", "amber");
    if (excited) c.sprite(x + 23 + Math.floor(frame / 4), Math.max(0, 3 - Math.floor(frame / 5)),
        ["hh.hh","hhhhh",".hhh.","..h.."], {h:"hotPink"});
}

function equalizer(c, frame, tap) {
    const palette = ["cyan","tealNeon","jade","lime","yellow","amber","orange","red","glowRed"];
    const bands = 64;
    for (let band = 0; band < bands; band++) {
        const x = 2 + band * 6 + (band > 31 ? 8 : 0);
        if (x + 3 >= width) break;
        const variation = chance(band + 705, 7) / 6;
        const target = f => Math.max(1.1, (0.6 + variation * 0.4) * (6 + 5 * cycle(f + band * 2.1, 32)
          + 2.25 * cycle(f * 2.4 + band * 0.4, 17)));
        let level = target(frame - 7), peak = 0;
        for (let t = -7; t <= 0; t++) {
            const wanted = target(frame + t);
            level += (wanted - level) * (wanted > level ? 0.62 : 0.27);
            peak = Math.max(level + 1, peak - 0.35);
        }
        const wave = tap ? Math.max(0, 4 - Math.abs(band - frame * 4.8) * 0.24) : 0;
        const high = Math.min(13, Math.max(1, round(level + wave)));
        c.box(x, 1, 4, 13, "ink");
        for (let y = 0; y < high; y++) {
            const shade = tap ? wrap(y + band + frame * 2, palette.length) : Math.min(palette.length - 1, Math.floor(y * 0.69));
            c.box(x, 13 - y, 4, 1, palette[shade]);
        }
        c.box(x, Math.max(0, 13 - Math.round(Math.max(high, peak))), 4, 1, tap ? "white" : "steam");
    }
}

function storm(c, frame, level, hit) {
    const burst = hit ? frame : frame - 53;
    const flash = burst >= 0 && burst < 7;
    c.box(0, 0, width, height, flash && burst === 0 ? "tower" : "ink");
    for (let i = 0; i < 34; i++) {
        const x = wrap(i * 14 - frame * 0.6, width + 25) - 10;
        const y = chance(i + 733, 4);
        c.box(x, y, 13, 2 + chance(i, 3), flash ? "steel" : "tower");
        c.box(x + 4, y - 1, 6, 1, "rainDim");
    }
    for (let x = 0; x < width; x++) {
        const y = 13 - round(Math.max(0, cycle(x, 51) * 2 + cycle(x, 23)));
        c.box(x, y, 1, height - y, flash ? "rainDim" : "graphite");
    }
    const winds = cycle(frame + 11, 37) > 0.68 ? 2.3 : 0.8;
    for (let i = 0; i < 106 + (hit ? 122 : level * 54); i++) {
        const layer = i % 3;
        const x = wrap(chance(i + 627, width) - frame * (layer + 1) * winds, width);
        const y = wrap(chance(i + 317, 19) + frame * (layer + 1) * 2, 19) - 2;
        c.dot(x, y, layer === 0 ? "rain" : "rainDim");
        if (layer === 0 && (hit || level > 0)) c.dot(x - 1, y + 1, "rainDim");
    }
    if (flash) {
        const seed = hit ? 11 : 23;
        let x = middle - 77 + chance(seed, 126), y = 0;
        const tint = burst < 2 ? "white" : burst < 4 ? "cyan" : "violetDim";
        for (let k = 0; k < 4; k++) {
            const nx = x + chance(seed + k * 81, 19) - 9;
            line(c, x, y, nx, y + 3, tint);
            if (k < 3) line(c, nx, y + 3, nx + (k % 2 ? 15 : -18), y + 5, burst < 2 ? "star" : "tower");
            x = nx;
            y += 3;
        }
    }
}

function frames(name, variants, render) {
    const folder = join(root, name);
    mkdirSync(folder, {recursive:true});
    for (const [suffix, count, ...args] of variants) {
        for (let f = 0; f < count; f++) writeFrame(join(folder, `${f}${suffix}.png`), c => render(c, f, ...args));
    }
}
const bands = () => [[ "-0",64,0,false ],["-1",64,1,false],["-2",64,2,false],["-hit",16,2,true]];
const regular = [["",64,false],["-hit",16,true]];
frames("matrix",bands(),matrix);
frames("cyber",regular,cyber);
frames("ecg",bands(),ecg);
frames("dino",[["",128,0],["-day",16,1],["-night",16,2]],dino);
frames("solar",[["",64,false],["-hit",16,true]],solar);
frames("packets",range(3).flatMap(d => range(3).map(u => [`-${d}-${u}`,64,d,u])).concat([["-hit",16,3,3]]),packets);
frames("mountain",range(4).flatMap(p => [[`-${p}`,64,p,false],[`-${p}-hit`,16,p,true]]),mountain);
frames("dog",[["-walk",64,"walk"],["-run",64,"run"],["-play",64,"play"],["-sleep",32,"sleep"],["-hit",16,"hit"]],dog);
frames("equalizer",regular,equalizer);
frames("storm",bands(),storm);
