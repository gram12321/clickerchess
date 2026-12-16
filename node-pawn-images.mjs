// Node adapter for the RGBA DataTextures used by GLTFExporter. The generated
// PNGs have one IDAT chunk and unfiltered 8-bit rows; no DOM or native canvas.
import { crc32, deflateSync, inflateSync } from 'node:zlib';

function chunk(name, data) {
  const block = Buffer.alloc(12 + data.length);
  block.writeUInt32BE(data.length);
  block.write(name, 4);
  block.set(data, 8);
  block.writeUInt32BE(crc32(block.subarray(4, -4)), block.length - 4);
  return block;
}

globalThis.self = globalThis;
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};
globalThis.ImageData = class {
  constructor(data, width, height) { Object.assign(this, { data, width, height }); }
};
globalThis.OffscreenCanvas = class {
  getContext() { return this; }
  putImageData(image) { this.image = image; }
  async convertToBlob({ type }) {
    const { width, height, data } = this.image;
    if (type !== 'image/png' || width !== this.width || height !== this.height)
      throw new Error('Expected unscaled PNG export');
    const header = Buffer.alloc(13);
    header.writeUInt32BE(width);
    header.writeUInt32BE(height, 4);
    header.set([8, 6], 8);
    const stride = width * 4;
    const rows = Buffer.alloc((stride + 1) * height);
    for (let y = 0; y < height; y++)
      rows.set(data.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
    return new Blob([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header),
      chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))], { type });
  }
};

// Decode our own PNG layout for the GLTFLoader round trip.
globalThis.createImageBitmap = async blob => {
  const png = Buffer.from(await blob.arrayBuffer());
  const width = png.readUInt32BE(16), height = png.readUInt32BE(20);
  const rows = inflateSync(png.subarray(41, 41 + png.readUInt32BE(33)));
  const stride = width * 4;
  if (rows.length !== (stride + 1) * height) throw new Error('Invalid PNG row length');
  const data = new Uint8ClampedArray(stride * height);
  for (let y = 0; y < height; y++) {
    const offset = y * (stride + 1);
    if (rows[offset] !== 0) throw new Error('Expected unfiltered row');
    data.set(rows.subarray(offset + 1, offset + 1 + stride), y * stride);
  }
  return new ImageData(data, width, height);
};
