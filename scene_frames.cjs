const { mkdirSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
const { deflateSync, crc32 } = require("node:zlib");

const width = 413;
const loop = 64;
const span = width + 18;
const center = Math.floor(width / 2);
const height = 15;
const colors = {
    clear: "#000000", rail: "#263240", steel: "#516b83", white: "#eaf2ff",
    red: "#ee7165", redShade: "#a84545", amber: "#ffc15a", steam: "#a6bfd2",
    pond: "#0b2029", sea: "#16485b", teal: "#35b59f", mint: "#9addba", orange: "#ffac68",
    ink: "#121b35", tower: "#263552", violet: "#725de3", pink: "#f78bb6",
    star: "#6b95ba", cyan: "#77ecff", electric: "#ba9fff", cyanDim: "#236a7b", violetDim: "#5c4583",
    planet: "#537db5", planetDark: "#2c4b81", cream: "#ffe2ad",
    moss: "#113d32", leaf: "#217149", lime: "#80ffad", forest: "#1b5740", jade: "#49dd85",
    dusk: "#352543", lightDusk: "#69476b", warmSky: "#d88b6c", sky: "#3879a4", paleSky: "#79aaca",
    sandstone: "#b27d53", desert: "#754833", sand: "#dda26d", dog: "#d59053", dogShade: "#915b39",
    rainDim: "#20334a", rain: "#52718f", neonBlue: "#4762ff", hotPink: "#fa5196",
    graphite: "#151824", grass: "#537f63", olive: "#767c4b", aquaDark: "#104050",
    grid: "#103622", yellow: "#e9e35a", glowRed: "#fb6d66", sun: "#ffd463",
    asphalt: "#1d2231", tealNeon: "#27ebd6", phaseMoon: "#bccdf1",

};
const names = Object.keys(colors);
const palette = Buffer.from(Object.values(colors).flatMap(hex => [...Buffer.from(hex.slice(1), "hex")]));
const rgba = name => names.indexOf(name);
const wrap = (n, width) => ((n % width) + width) % width;
const cycle = (value, period) => Math.sin(value * Math.PI * 2 / period);
const round = Math.round;

function canvas() {
    const rows = Buffer.alloc((width + 1) * height);
    function dot(x, y, color) {
        x = round(x);
        y = round(y);
        if (x >= 0 && x < width && y >= 0 && y < height) rows[y * (width + 1) + x + 1] = rgba(color);
    }
    function box(x, y, w, h, color) {
        for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) dot(x + dx, y + dy, color);
    }
    function sprite(x, y, art, shades, mirrored = false) {
        art.forEach((line, dy) => [...line].forEach((key, dx) => {
            if (shades[key]) dot(x + (mirrored ? line.length - 1 - dx : dx), y + dy, shades[key]);
        }));
    }
    return { rows, dot, box, sprite };
}

function train(c, frame, tap) {
    c.box(0, 13, width, 1, "rail");
    for (let x = 0; x < width; x += 7) c.box(x, 14, 3, 1, "steel");
    for (const station of [1, width - 15]) {
        c.box(station, 1, 13, 1, "steel");
        c.box(station + 1, 2, 11, 1, "rail");
        c.box(station + 2, 3, 1, 6, "steel");
        c.box(station + 10, 3, 1, 6, "steel");
        c.dot(station + 6, 3, "amber");
    }
    const half = frame % loop;
    const right = frame < loop;
    const progress = Math.min(1, Math.max(0, (half - 5) / (loop - 12)));
    const offset = round(8 + (width - 69) * (right ? progress : 1 - progress));
    const mark = (x, y, w, h, shade) => c.box(offset + (right ? x : 51 - x - w), y, w, h, shade);
    for (const body of [0, 15]) {
        mark(body, 7, 13, 4, "redShade");
        mark(body, 6, 13, 1, "red");
        for (const window of [2, 6, 10]) mark(body + window, 7, 2, 2, "amber");
        mark(body + 2, 11, 2, 2, "steel");
        mark(body + 9, 11, 2, 2, "steel");
        mark(body + 13, 9, 2, 1, "steel");
    }
    mark(30, 3, 8, 8, "red");
    mark(31, 4, 4, 3, "white");
    mark(38, 6, 11, 5, "red");
    mark(45, 4, 3, 3, "redShade");
    mark(44, 3, 5, 1, "red");
    mark(48, 7, 2, 2, "amber");
    mark(32, 11, 3, 2, "steel");
    mark(43, 11, 3, 2, "steel");
    const puff = frame % 5;
    if (tap || puff < 3) {
        mark(44 - puff * 2, Math.max(0, 2 - puff), tap ? 5 : 3, 1, "steam");
        if (tap) mark(36 - puff, 0, 4, 1, "white");
    }
}

const fish = ["...FFFFF....", "T.FFFFFFFF..", "TFFFFFFFWFF.", "TFFFFFFFFFF.", "T.FFFFFFFF..", "...FFFFF...."];
function aquarium(c, frame, tap) {
    c.box(0, 1, width, 13, "pond");
    c.box(0, 14, width, 1, "sea");
    for (let x = 4; x < width; x += 24) {
        const sway = round(cycle(frame + x, 16));
        c.box(x, 11, 1, 3, "teal");
        c.box(x + sway, 9, 1, 3, "teal");
        c.dot(x + 2, 12, "mint");
    }
    for (let n = 0; 4 + n * 18 < width; n++) {
        const x = 4 + n * 18 + round(cycle(frame + n * 7, 16));
        const y = 12 - wrap(frame + n * 3, 10);
        c.dot(x, y, "sea");
        if (n % 3 === 0) c.dot(x + 1, y - 1, "teal");
    }
    const rise = (phase) => 2 + round(1.5 * cycle(frame + phase, 32));
    const travel = frame * span / loop;
    const a = tap ? center - 18 + round(cycle(frame, 16) * 2) : wrap(travel + 23, span) - 11;
    const b = tap ? center + 8 - round(cycle(frame, 16) * 2) : width - wrap(travel * 2 + 84, span);
    c.sprite(a, rise(4), fish, {F: "orange", T: "amber", W: "white"});
    c.sprite(b, 5 + rise(11), fish, {F: "teal", T: "mint", W: "white"}, true);
    if (tap) for (const [x, delay] of [[center - 4, 0], [center + 1, 2], [center + 5, 5], [center - 2, 7]]) {
        c.dot(x, 1 + wrap(frame + delay, 10), "cream");
    }
}

function night(c, frame, tap) {
    c.box(0, 0, width, 13, "ink");
    c.sprite(width - 34, 1, [".ww.", "wwww", "ww...", ".www"], {w: "cream"});
    for (let x = 8; x < width; x += 25) c.dot(x, x * x % 6, "star");
    const buildings = Math.ceil(span / 12);
    for (let i = 0; i < buildings; i++) {
        const x = wrap(i * 12 - frame * buildings * 12 / loop, buildings * 12) - 9;
        const h = 3 + (i * 7 % 8);
        c.box(x, 11 - h, 8, h, i % 2 === 0 ? "tower" : "rail");
        if (i % 3) c.dot(x + 2, 13 - h, "amber");
        if (h > 5) c.dot(x + 5, 14 - h, "violet");
    }
    c.box(0, 11, width, 4, "rail");
    const markings = Math.ceil(span / 16);
    for (let i = 0; i < markings; i++) {
        c.box(wrap(i * 16 - frame * markings * 32 / loop, markings * 16) - 9, 14, 5, 1, "steel");
    }
    const x = center - 18 + round(cycle(frame, loop) * 26);
    if (tap) {
        c.box(x + 25, 10, 23, 1, "amber");
        c.box(x + 32, 9, 19, 1, "cream");
    }
    c.sprite(x, 5, ["......RRRRRRRR.........", ".....RVVVVVVVVRR.......", "...RRVVVVVVVVVVRRR.....", "..RRRRRRRRRRRRRRRRR....", ".RRRRRRRRRRRRRRRRRRY...", "RRRKRRRRRRRRRRRKRRRRR..", "...KKK.........KKK....."],
        {R: "pink", V: "violet", K: "white", Y: "amber"});
}

function space(c, frame, rocket) {
    for (let i = 0; i < Math.ceil(width / 6); i++) {
        const x = wrap(i * 29 - frame * span / loop, span) - 9;
        const y = wrap(i * i * 13 + i * 7, height);
        c.dot(x, y, i % 8 === (frame >> 3) % 8 ? "white" : "star");
    }
    const x = center - 10 + round(cycle(frame, loop) * 55);
    c.sprite(x, 1, ["........PPPPP........", "......PPPPPPPPP......", ".....PPPPPPPPPPP.....", "....PPPPPPPDDPPPP....", "...PPPPPDDDDPPPPRR...", "..RPPPPPDDPPPPPRR....", ".RRPPPPPPPPPRRRPP....", "..RRRPPPRRRRRRPPP....", "....RRRRRRRPDPPP.....", ".....PPPDDPPPPP......", ".......PPPPPPP.......", "........PPPPP........"],
        {P: "planet", D: "planetDark", R: "cream"});
    if (frame >= 46 && frame <= 53) {
        const trail = width - 16 - (frame - 46) * 18;
        c.sprite(trail, 1 + Math.floor((frame - 46) / 3), [".sssw", "ssw.."], {s: "star", w: "white"}, true);
    }
    if (rocket !== undefined) {
        const x = center - 75 + rocket * 19;
        const y = 12 - round(rocket * 1.8);
        c.sprite(x, y, ["...ww.", ".wccww", "ywcccc", "yyw..."], {w: "white", c: "cyan", y: "amber"});
        for (let n = 1; n <= 5; n++) c.dot(x - n * 2, y + 3 + round(n / 2), n < 3 ? "amber" : "red");
    }
}

function comets(c, frame, down, up) {
    c.box(0, 7, width, 1, "rail");
    for (let i = 0; i < Math.ceil(width / 5); i++) {
        const x = wrap(i * 29 - frame * span * 2 / loop, span) - 9;
        const y = i % 2 === 0 ? (i * 11) % 7 : 8 + (i * 11) % 7;
        c.dot(x, y, i % 2 === 0 ? "pond" : "ink");
    }
    function stream(level, direction, top) {
        const bright = direction < 0 ? "cyan" : "electric";
        const mid = direction < 0 ? "cyanDim" : "violetDim";
        const speed = span * [1, 2, 4][level] / loop;
        const length = [8, 16, 25][level];
        for (let i = 0; i < (level + 2) * 2; i++) {
            const x = wrap(direction * frame * speed + i * 57 + top * 3, span) - 9;
            const y = top + (i * 3) % 5;
            for (let tail = 1; tail <= length; tail++) {
                c.dot(x - direction * tail, y, tail < length * 0.55 ? mid : "rail");
            }
            c.dot(x - direction, y, bright);
            c.dot(x, y, level === 0 ? mid : bright);
            if (level === 2) c.dot(x, y + 1, "white");
        }
    }
    stream(down, -1, 1);
    stream(up, 1, 9);
}

function chunk(name, data) {
    const body = Buffer.concat([Buffer.from(name), data]);
    const size = Buffer.alloc(4);
    size.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([size, body, crc]);
}

function writeFrame(file, draw) {
    const c = canvas();
    draw(c);
    const dimensions = Buffer.alloc(13);
    dimensions.writeUInt32BE(width, 0);
    dimensions.writeUInt32BE(height, 4);
    dimensions[8] = 8;
    dimensions[9] = 3;
    writeFileSync(file, Buffer.concat([
        Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
        chunk("IHDR", dimensions), chunk("PLTE", palette), chunk("tRNS", Buffer.from([0])),
        chunk("IDAT", deflateSync(c.rows)), chunk("IEND", Buffer.alloc(0)),
    ]));
}

module.exports = { width, height, writeFrame, wrap, cycle };

if (require.main === module) {
const scenes = join(__dirname, "Wide Scene Frames");
for (const [name, draw] of Object.entries({ train, aquarium, night })) {
    const folder = join(scenes, name);
    mkdirSync(folder, { recursive: true });
    const totalFrames = name === "train" ? 2 * loop : loop;
    for (let frame = 0; frame < totalFrames; frame++) for (const tap of [0, 1]) {
        writeFrame(join(folder, `${frame}-${tap}.png`), c => draw(c, frame, Boolean(tap)));
    }
}
const orbit = join(scenes, "space");
mkdirSync(orbit, { recursive: true });
for (let frame = 0; frame < loop; frame++) writeFrame(join(orbit, `${frame}.png`), c => space(c, frame));
for (let rocket = 0; rocket < 9; rocket++) writeFrame(join(orbit, `rocket-${rocket}.png`), c => space(c, 24 + rocket, rocket));

const traffic = join(scenes, "comets");
mkdirSync(traffic, { recursive: true });
for (let frame = 0; frame < loop; frame++) {
    for (let down = 0; down < 3; down++) for (let up = 0; up < 3; up++) {
        writeFrame(join(traffic, `${frame}-${down}-${up}.png`), c => comets(c, frame, down, up));
    }
}
}
