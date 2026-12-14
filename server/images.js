// Identify an image by its bytes and remove metadata (EXIF GPS, camera serials,
// comments) on the server, so direct API uploads cannot leak location either.

export function inspect(buf) {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { mime: "image/jpeg", clean: jpeg(buf) };
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return { mime: "image/png", clean: png(buf) };
  if (buf.length > 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return { mime: "image/webp", clean: webp(buf) };
  return null;
}

function jpeg(b) {
  const out = [b.subarray(0, 2)];
  let i = 2;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) throw new Error("bad jpeg");
    const marker = b[i + 1];
    if (marker === 0xff) { i += 1; continue; }
    if (marker === 0xda) { out.push(b.subarray(i)); return Buffer.concat(out); }
    const len = b.readUInt16BE(i + 2);
    if (len < 2 || i + 2 + len > b.length) throw new Error("bad jpeg");
    // APP1 = EXIF/XMP, APP13 = IPTC, FE = comment
    if (![0xe1, 0xed, 0xfe].includes(marker)) out.push(b.subarray(i, i + 2 + len));
    i += 2 + len;
  }
  throw new Error("bad jpeg");
}

function png(b) {
  const drop = new Set(["eXIf", "tEXt", "zTXt", "iTXt", "tIME"]);
  const out = [b.subarray(0, 8)];
  let i = 8;
  while (i + 12 <= b.length) {
    const end = i + 12 + b.readUInt32BE(i);
    if (end > b.length) throw new Error("bad png");
    const type = b.toString("ascii", i + 4, i + 8);
    if (!drop.has(type)) out.push(b.subarray(i, end));
    if (type === "IEND") return Buffer.concat(out);
    i = end;
  }
  throw new Error("bad png");
}

function webp(b) {
  const chunks = [];
  let i = 12;
  while (i + 8 <= b.length) {
    const size = b.readUInt32LE(i + 4);
    const end = i + 8 + size + (size & 1);
    if (i + 8 + size > b.length) throw new Error("bad webp");
    const type = b.toString("ascii", i, i + 4);
    if (type !== "EXIF" && type !== "XMP ") {
      const chunk = Buffer.from(b.subarray(i, Math.min(end, b.length)));
      if (type === "VP8X") chunk[8] &= ~0x0c; // clear EXIF and XMP flags
      chunks.push(chunk);
    }
    i = end;
  }
  const body = Buffer.concat([Buffer.from("WEBP"), ...chunks]);
  const head = Buffer.alloc(8);
  head.write("RIFF");
  head.writeUInt32LE(body.length, 4);
  return Buffer.concat([head, body]);
}
