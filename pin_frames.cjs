const { readdirSync, mkdirSync, readFileSync, writeFileSync } = require("node:fs");
const { join, dirname } = require("node:path");
const { inflateSync, deflateSync, crc32 } = require("node:zlib");
const original = process.argv[2] || __dirname;
const output = join(__dirname, "Pinned Scene Frames");
const pin = ["..PPPP..",".PPPPPP.", "...PP...", "...PP...", "..PPPP..", "...PP...", "...P...."];
const signature = Buffer.from([137,80,78,71,13,10,26,10]);

function chunk(name, bytes) {
    const info = Buffer.concat([Buffer.from(name), bytes]);
    const size = Buffer.alloc(4);
    const crc = Buffer.alloc(4);
    size.writeUInt32BE(bytes.length);
    crc.writeUInt32BE(crc32(info));
    return Buffer.concat([size, info, crc]);
}

function pinned(source) {
    const parts = {};
    for (let pos = 8; pos < source.length;) {
        const count = source.readUInt32BE(pos);
        const label = source.toString("ascii",pos+4,pos+8);
        const data = source.subarray(pos+8,pos+8+count);
        parts[label] = parts[label] ? Buffer.concat([parts[label],data]) : data;
        pos += 12 + count;
    }
    const width = parts.IHDR.readUInt32BE(0);
    const rows = inflateSync(parts.IDAT);
    if (parts.IHDR[8] !== 8 || parts.IHDR[9] !== 3 || rows.length !== (width + 1) * 15) {
        throw new Error("Expected 8-bit indexed frames with 15 rows");
    }
    const outline = parts.PLTE.length / 3;
    const color = outline + 1;
    for (let y = 0; y < 9; y++) {
        if (rows[y * (width + 1)] !== 0) throw new Error("Unexpected PNG filter");
        for (let x = 0; x < 10; x++) {
            rows[(y + 1) * (width + 1) + width - 13 + x] = pin[y-1]?.[x-1] === "P" ? color : outline;
        }
    }
    return Buffer.concat([signature,chunk("IHDR",parts.IHDR),
        chunk("PLTE",Buffer.concat([parts.PLTE,Buffer.from([22,27,39,192,202,236])])),
        chunk("tRNS",parts.tRNS),chunk("IDAT",deflateSync(rows)),chunk("IEND",Buffer.alloc(0))]);
}

function copy(folder, rel) {
    for (const entry of readdirSync(folder, {withFileTypes:true})) {
        const item = join(rel,entry.name);
        if (entry.isDirectory()) copy(join(folder,entry.name), item);
        else if (entry.name.endsWith(".png")) {
            const dest = join(output,item);
            mkdirSync(dirname(dest),{recursive:true});
            writeFileSync(dest,pinned(readFileSync(join(folder,entry.name))));
        }
    }
}

for (const rel of ["Wide Scene Frames", "Pixel Cat/Wide Walk Frames"]) copy(join(original,rel), rel);
copy(join(__dirname,"Deluxe Scene Frames"),"Deluxe Scene Frames");
