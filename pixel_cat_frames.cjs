const { mkdirSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
const { deflateSync } = require("node:zlib");
const width = 413;
const height = 15;
const color = {
    track: 1, dash: 2, shadow: 3, fur: 4, stripe: 5, cream: 6, eye: 7,
    cheek: 8, blue: 9, heart: 10, bolt: 11,
};
const palette = [
    [0, 0, 0], [22, 26, 33], [42, 49, 62], [86, 47, 38],
    [249, 165, 93], [226, 109, 61], [255, 221, 169], [54, 36, 37],
    [247, 127, 143], [143, 162, 243], [249, 99, 142], [255, 213, 104],
];

function paint(pose, powered, x, direction, step) {
    const rows = new Uint8Array((width + 1) * height);
    function pixel(column, row, shade) {
        if (column >= 0 && column < width && row >= 0 && row < height) {
            rows[row * (width + 1) + 1 + column] = shade;
        }
    }
    function span(from, to, y, shade) {
        for (let column = from; column <= to; column++) pixel(column, y, shade);
    }
    function sprite(pattern, column, row, shades, flip = false) {
        for (let y = 0; y < pattern.length; y++) {
            const line = pattern[y];
            for (let index = 0; index < line.length; index++) {
                const shade = shades[line[index]];
                if (shade) pixel(column + (flip ? line.length - 1 - index : index), row + y, shade);
            }
        }
    }

    span(1, width - 2, 14, color.track);
    for (let marker = 4; marker < width - 1; marker += 8) {
        span(marker, marker + 2, 14, color.dash);
    }
    const ballX = direction > 0 ? width - 5 : 3;
    sprite([".*.", "***", ".*."], ballX, 10, {"*": color.dash});
    pixel(ballX + 1, 10, color.blue);
    const shades = {C: color.fur, S: color.stripe, W: color.cream, D: color.eye, P: color.cheek};
    const flip = direction < 0;
    const asleep = pose === "nap";
    const front = pose !== "walk";
    if (front) {
        const face = [
            "..CC........CC..",
            ".CSCC......CCSC.",
            ".CPSCCCCCCCCSPC.",
            ".CCSCWWWWCSCCCC.",
            "CCCCCCCCCCCCCCCC",
            asleep ? "CCCCCCCCCCCCCCCC" : "CCCDCCCCCCCCDCCC",
            asleep ? "CCDDCCCCCCCCDDCC" : pose === "heart" ? "CCDDDCCCCCCDDDCC" : "CCCDCCCCCCCCDCCC",
            "CPPCCCCPPCCCCPPC",
            ".CCWWWWDWWWWCCC.",
            "..CCCCCCCCCCCC..",
            "...SS......SS...",
        ];
        sprite(face, x + 2, asleep ? 3 : 2, shades);
    } else {
        const tail = step % 2 === 0 ? "CS..........C...C..." : ".CS.........C...C...";
        const cat = [
            tail,
            ".CC........CDC.CDC..",
            "..CC.......CCCCCCC..",
            "...CC.....CCCCCCCCC.",
            "....CC...CCCCCCCDCC.",
            ".....CCCCCSCCCCCCCCP",
            ".....CCCCCSCCCCWWWC.",
            ".....CSCCSCCCCCCCCC.",
            "......CCCCCCCCCCCC..",
            ".......CSSSSSSSCC...",
        ];
        sprite(cat, x, 2, shades, flip);
        const paws = [[6, 10, 13, 16], [7, 9, 14, 15], [6, 9, 13, 17], [7, 11, 14, 16]][step];
        for (const [index, foot] of paws.entries()) {
            const column = x + (flip ? 19 - foot : foot);
            const lift = index % 2 === step % 2 && step % 2 === 1;
            pixel(column, 12, color.stripe);
            span(column - 1, column, lift ? 12 : 13, color.fur);
        }
    }
    if (powered) sprite([".yy", ".y.", "yy.", ".yy", ".y.", "y.."], x - 5, 5, {y: color.bolt});
    if (asleep) sprite(["zzz", "..z", ".z.", "z..", "zzz"], x + 18, 1, {z: color.blue});
    if (pose === "heart") sprite(["rr.rr", "rrrrr", ".rrr.", "..r.."], x + 18, 0, {r: color.heart});
    return rows;
}

function indexedPNG(rows) {
    const output = [137, 80, 78, 71, 13, 10, 26, 10];
    const bytes32 = value => [value >>> 24, (value >>> 16) & 255, (value >>> 8) & 255, value & 255];
    const crcNibble = [0, 0x1db71064, 0x3b6e20c8, 0x26d930ac, 0x76dc4190, 0x6b6b51f4,
        0x4db26158, 0x5005713c, 0xedb88320, 0xf00f9344, 0xd6d6a3e8, 0xcb61b38c,
        0x9b64c2b0, 0x86d3d2d4, 0xa00ae278, 0xbdbdf21c];
    function chunk(name, bytes) {
        output.push(...bytes32(bytes.length));
        let crc = -1;
        function append(value) {
            crc ^= value;
            crc = (crc >>> 4) ^ crcNibble[crc & 15];
            crc = (crc >>> 4) ^ crcNibble[crc & 15];
            output.push(value);
        }
        for (const letter of name) append(letter.charCodeAt(0));
        for (const byte of bytes) append(byte);
        output.push(...bytes32(crc ^ -1));
    }
    chunk("IHDR", [...bytes32(width), ...bytes32(height), 8, 3, 0, 0, 0]);
    chunk("PLTE", palette.flat());
    chunk("tRNS", [0]);
    chunk("IDAT", deflateSync(rows));
    chunk("IEND", []);
    return output;
}


const destination = join(__dirname, "Pixel Cat", "Wide Walk Frames");
mkdirSync(destination, { recursive: true });
const left = 6, right = 84;
function save(pose, powered, x, direction, step = 0) {
    const facing = pose === "walk" ? (direction > 0 ? "-right" : "-left") : "";
    const power = powered ? "-power" : "";
    const path = join(destination, `${pose}-${x}${facing}${power}.png`);
    const imageX = Math.round(left + (x - left) * (width - 27 - left) / (right - left));
    writeFileSync(path, Buffer.from(indexedPNG(paint(pose, powered, imageX, direction, step))));
}
for (const powered of [false, true]) {
    for (let x = left; x <= right; x += 3) {
        const step = (x - left) / 3 % 4;
        save("walk", powered, x, 1, step);
        save("walk", powered, x, -1, (4 - step) % 4);
        save("heart", powered, x, 1);
    }
    for (const x of [left, right]) {
        for (const pose of ["look", "nap"]) save(pose, powered, x, 1);
    }
}
