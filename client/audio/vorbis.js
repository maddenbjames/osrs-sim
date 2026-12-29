// Sound effects of cache index 4 that are recordings rather than synthesizer
// programs: Vorbis audio without the Ogg container and without Vorbis's
// identification and comment headers. This decodes them to float PCM.
//
// The layout of one such file, as read from the cache (CACHE, openrs2 2762,
// index 4; 171 groups, ids 11988-12844):
//
//   int32   setup length L (4032 in every one of them)
//   L bytes the setup: blocksize 0 and blocksize 1 as two 4-bit exponents
//           (0xb8: 256 and 2048), then a Vorbis setup header from its
//           codebook count on, without the packet type and "vorbis" that
//           begin a standard one (Vorbis I specification, section 4.2.4).
//           The same 4032 bytes in every file.
//   int32   sample rate (44,100 in all of them)
//   int32   sample count
//   int32   loop start, int32 loop end (the end bitwise inverted when looped)
//   int32   packet count, then each packet: its length as a run of bytes
//           summed while they are 255, then its bytes: Vorbis audio packets.
//
// The part after the setup is the layout of the game client's VorbisSample
// for music; the setup in front of each file is how sound effects differ
// (CACHE: the setup length matches the offset of the sample rate field in
// all 171). The channel count is not stored; there is one (inferred: mono is
// what every packet decodes cleanly as, ending on the sample count given).
//
// Everything about decoding packets below is the Vorbis I specification
// (https://xiph.org/vorbis/doc/Vorbis_I_spec.html), cited by section.

// ------------------------------------------------------------------ the bits

class Bits {
  constructor(bytes, start = 0, end = bytes.length) {
    this.bytes = bytes;
    this.at = start * 8;
    this.end = end * 8;
  }
  get eop() {
    return this.at > this.end;
  }
  // Least significant bit first (section 2.1.4). Past the end: zeros, with eop set.
  read(count) {
    let value = 0;
    for (let i = 0; i < count; i++) {
      const at = this.at++;
      if (at < this.end && (this.bytes[at >> 3] >> (at & 7)) & 1) value += 2 ** i;
    }
    return value;
  }
  bit() {
    const at = this.at++;
    return at < this.end ? (this.bytes[at >> 3] >> (at & 7)) & 1 : 0;
  }
}

const ilog = (x) => (x <= 0 ? 0 : 32 - Math.clz32(x)); // section 9.2.1

// Section 9.2.2.
function float32Unpack(x) {
  let mantissa = x & 0x1fffff;
  const exponent = (x >>> 21) & 0x3ff;
  if (x & 0x80000000) mantissa = -mantissa;
  return mantissa * 2 ** (exponent - 788);
}

// ------------------------------------------------------------- codebooks (3)

class Codebook {
  constructor(bits) {
    if (bits.read(24) !== 0x564342) throw new Error("Vorbis: codebook sync not found");
    this.dimensions = bits.read(16);
    const entries = (this.entries = bits.read(24));
    const lengths = new Uint8Array(entries);
    if (!bits.bit()) {
      const sparse = bits.bit();
      for (let i = 0; i < entries; i++) if (!sparse || bits.bit()) lengths[i] = bits.read(5) + 1;
    } else {
      let entry = 0;
      for (let length = bits.read(5) + 1; entry < entries; length++) {
        const number = bits.read(ilog(entries - entry));
        lengths.fill(length, entry, entry + number);
        entry += number;
      }
    }
    this.tree(lengths);

    this.lookupType = bits.read(4);
    if (this.lookupType === 1 || this.lookupType === 2) {
      const minimum = float32Unpack(bits.read(32));
      const delta = float32Unpack(bits.read(32));
      const valueBits = bits.read(4) + 1;
      const sequenceP = bits.bit();
      let values = entries * this.dimensions;
      if (this.lookupType === 1) {
        // lookup1_values (section 9.2.3): the largest r with r ** dimensions <= entries.
        values = Math.floor(entries ** (1 / this.dimensions));
        while ((values + 1) ** this.dimensions <= entries) values++;
        while (values ** this.dimensions > entries) values--;
      }
      const multiplicands = new Float64Array(values);
      for (let i = 0; i < values; i++) multiplicands[i] = bits.read(valueBits);
      // Every entry's vector, worked out once (section 3.2.1, "VQ lookup").
      const dims = this.dimensions;
      const vectors = (this.vectors = new Float32Array(entries * dims));
      for (let entry = 0; entry < entries; entry++) {
        let last = 0;
        let divisor = 1;
        for (let i = 0; i < dims; i++) {
          const offset = this.lookupType === 1 ? Math.floor(entry / divisor) % values : entry * dims + i;
          const value = multiplicands[offset] * delta + minimum + last;
          vectors[entry * dims + i] = value;
          if (sequenceP) last = value;
          divisor *= values;
        }
      }
    } else if (this.lookupType !== 0) throw new Error("Vorbis: codebook lookup type " + this.lookupType);
  }

  // Codewords in entry order, each the first free one of its length
  // (section 3.2.1, "Huffman decision tree"). Node n's children are
  // child[2n] and child[2n + 1]: 0 for none, a negative ~entry for a leaf.
  tree(lengths) {
    let child = new Int32Array(64);
    let full = new Uint8Array(32);
    let nodes = 1;
    const insert = (node, depth, length, entry) => {
      if (full[node]) return false;
      for (let side = 0; side < 2; side++) {
        const at = node * 2 + side;
        if (depth + 1 === length) {
          if (child[at] !== 0) continue;
          child[at] = ~entry;
        } else {
          if (child[at] < 0) continue;
          if (child[at] === 0) {
            if (nodes * 2 + 2 > child.length) {
              const grown = new Int32Array(child.length * 2);
              grown.set(child);
              child = grown;
              const grownFull = new Uint8Array(full.length * 2);
              grownFull.set(full);
              full = grownFull;
            }
            child[at] = nodes++;
          }
          if (!insert(child[at], depth + 1, length, entry)) continue;
        }
        const left = child[node * 2], right = child[node * 2 + 1];
        full[node] = (left < 0 || (left > 0 && full[left])) && (right < 0 || (right > 0 && full[right])) ? 1 : 0;
        return true;
      }
      return false;
    };
    this.single = -1;
    const used = [];
    for (let entry = 0; entry < lengths.length; entry++) if (lengths[entry]) used.push(entry);
    if (used.length === 1) this.single = used[0];
    else for (const entry of used) if (!insert(0, 0, lengths[entry], entry)) throw new Error("Vorbis: overspecified codebook");
    this.child = child;
  }

  // An entry number, or -1 at the end of the packet.
  decode(bits) {
    if (this.single >= 0) {
      bits.bit();
      return bits.eop ? -1 : this.single;
    }
    let node = 0;
    for (;;) {
      node = this.child[node * 2 + bits.bit()];
      if (bits.eop || node === 0) return -1;
      if (node < 0) return ~node;
    }
  }
}

// ---------------------------------------------------------------- floor 1 (7)

// Section 10.1.
const INVERSE_DB = Float32Array.from({ length: 256 }, (_, i) => Math.exp((i - 255) * (-Math.log(1.0649863e-7) / 255)));

class Floor1 {
  constructor(bits) {
    const partitions = bits.read(5);
    this.partitionClass = [];
    let maxClass = -1;
    for (let i = 0; i < partitions; i++) maxClass = Math.max(maxClass, (this.partitionClass[i] = bits.read(4)));
    this.classDimensions = [];
    this.classSubclasses = [];
    this.classMasterbook = [];
    this.subclassBooks = [];
    for (let i = 0; i <= maxClass; i++) {
      this.classDimensions[i] = bits.read(3) + 1;
      this.classSubclasses[i] = bits.read(2);
      if (this.classSubclasses[i]) this.classMasterbook[i] = bits.read(8);
      this.subclassBooks[i] = [];
      for (let j = 0; j < 1 << this.classSubclasses[i]; j++) this.subclassBooks[i][j] = bits.read(8) - 1;
    }
    this.multiplier = bits.read(2) + 1;
    const rangeBits = bits.read(4);
    const x = [0, 1 << rangeBits];
    for (const cls of this.partitionClass) for (let j = 0; j < this.classDimensions[cls]; j++) x.push(bits.read(rangeBits));
    this.x = x;
    this.sorted = x.map((_, i) => i).sort((a, b) => x[a] - x[b]);
    // low_neighbor and high_neighbor (sections 9.2.4, 9.2.5).
    this.low = [];
    this.high = [];
    for (let i = 2; i < x.length; i++) {
      let low = 0, high = 1;
      for (let j = 0; j < i; j++) {
        if (x[j] < x[i] && x[j] > x[low]) low = j;
        if (x[j] > x[i] && x[j] < x[high]) high = j;
      }
      this.low[i] = low;
      this.high[i] = high;
    }
  }

  // Section 7.2.3: the floor's Y values, or null for an unused floor.
  decode(bits, books) {
    if (!bits.bit()) return null;
    const range = [256, 128, 86, 64][this.multiplier - 1];
    const y = [bits.read(ilog(range - 1)), bits.read(ilog(range - 1))];
    for (const cls of this.partitionClass) {
      const cdim = this.classDimensions[cls];
      const cbits = this.classSubclasses[cls];
      const csub = (1 << cbits) - 1;
      let cval = 0;
      if (cbits) cval = books[this.classMasterbook[cls]].decode(bits);
      for (let j = 0; j < cdim; j++) {
        const book = this.subclassBooks[cls][cval & csub];
        cval >>>= cbits;
        y.push(book >= 0 ? books[book].decode(bits) : 0);
      }
    }
    return bits.eop ? null : y;
  }

  // Section 7.2.4: the curve, n / 2 values.
  curve(y, half) {
    const { x } = this;
    const range = [256, 128, 86, 64][this.multiplier - 1];
    const used = new Uint8Array(x.length);
    const final = new Int32Array(x.length);
    used[0] = used[1] = 1;
    final[0] = y[0];
    final[1] = y[1];
    for (let i = 2; i < x.length; i++) {
      const low = this.low[i], high = this.high[i];
      const predicted = renderPoint(x[low], final[low], x[high], final[high], x[i]);
      const value = y[i];
      const highRoom = range - predicted;
      const lowRoom = predicted;
      const room = (highRoom < lowRoom ? highRoom : lowRoom) * 2;
      if (value) {
        used[low] = used[high] = used[i] = 1;
        if (value >= room) final[i] = highRoom > lowRoom ? value - lowRoom + predicted : predicted - value + highRoom - 1;
        else final[i] = value & 1 ? predicted - ((value + 1) >> 1) : predicted + (value >> 1);
      } else final[i] = predicted;
    }
    const out = new Int32Array(half);
    let lx = 0, ly = final[0] * this.multiplier, hx = 0, hy = 0;
    for (const i of this.sorted.slice(1)) {
      if (!used[i]) continue;
      hy = final[i] * this.multiplier;
      hx = x[i];
      renderLine(lx, ly, hx, hy, out);
      lx = hx;
      ly = hy;
    }
    if (hx < half) renderLine(hx, hy, half, hy, out);
    const curve = new Float32Array(half);
    for (let i = 0; i < half; i++) curve[i] = INVERSE_DB[Math.max(0, Math.min(255, out[i]))];
    return curve;
  }
}

// Section 9.2.6.
function renderPoint(x0, y0, x1, y1, x) {
  const dy = y1 - y0;
  const offset = Math.trunc((Math.abs(dy) * (x - x0)) / (x1 - x0));
  return dy < 0 ? y0 - offset : y0 + offset;
}

// Section 9.2.7, clipped to the length of `out`.
function renderLine(x0, y0, x1, y1, out) {
  const dy = y1 - y0;
  const adx = x1 - x0;
  const base = Math.trunc(dy / adx);
  const sy = dy < 0 ? base - 1 : base + 1;
  const ady = Math.abs(dy) - Math.abs(base) * adx;
  let y = y0, err = 0;
  if (x0 < out.length) out[x0] = y;
  for (let x = x0 + 1; x < x1 && x < out.length; x++) {
    err += ady;
    if (err >= adx) {
      err -= adx;
      y += sy;
    } else y += base;
    out[x] = y;
  }
}

// ---------------------------------------------------------------- residue (8)

class Residue {
  constructor(bits, type) {
    if (type > 2) throw new Error("Vorbis: residue type " + type);
    this.type = type;
    this.begin = bits.read(24);
    this.end = bits.read(24);
    this.partitionSize = bits.read(24) + 1;
    this.classifications = bits.read(6) + 1;
    this.classbook = bits.read(8);
    const cascade = [];
    for (let i = 0; i < this.classifications; i++) {
      const low = bits.read(3);
      cascade[i] = (bits.bit() ? bits.read(5) : 0) * 8 + low;
    }
    this.books = cascade.map((flags) => Array.from({ length: 8 }, (_, pass) => ((flags >> pass) & 1 ? bits.read(8) : -1)));
  }

  // Section 8.6, one channel (where formats 1 and 2 coincide): adds into v.
  decode(bits, books, v) {
    const begin = Math.min(this.begin, v.length);
    const end = Math.min(this.end, v.length);
    const size = this.partitionSize;
    const partitions = Math.floor(Math.max(0, end - begin) / size);
    const classbook = books[this.classbook];
    const perWord = classbook.dimensions;
    const classes = new Int32Array(partitions + perWord);
    for (let pass = 0; pass < 8; pass++) {
      for (let partition = 0; partition < partitions; ) {
        if (pass === 0) {
          let word = classbook.decode(bits);
          if (word < 0) return;
          for (let i = perWord - 1; i >= 0; i--) {
            classes[partition + i] = word % this.classifications;
            word = Math.floor(word / this.classifications);
          }
        }
        for (let i = 0; i < perWord && partition < partitions; i++, partition++) {
          const book = this.books[classes[partition]][pass];
          if (book < 0) continue;
          const codebook = books[book];
          const dims = codebook.dimensions;
          const offset = begin + partition * size;
          if (this.type === 0) {
            const step = size / dims;
            for (let j = 0; j < step; j++) {
              const entry = codebook.decode(bits);
              if (entry < 0) return;
              for (let k = 0; k < dims; k++) v[offset + j + k * step] += codebook.vectors[entry * dims + k];
            }
          } else {
            for (let j = 0; j < size; ) {
              const entry = codebook.decode(bits);
              if (entry < 0) return;
              for (let k = 0; k < dims; k++, j++) v[offset + j] += codebook.vectors[entry * dims + k];
            }
          }
        }
      }
    }
  }
}

// ------------------------------------------------------------- inverse MDCT

// y[n] = sum over k of X[k] cos(2 pi / N (n + 1/2 + N/4)(k + 1/2)), unscaled
// (section 4.3.6 points to it; libvorbis's mdct_backward has no factor), by a
// DCT-IV of N/2 points computed with a complex FFT of N/4 points.
const transforms = new Map();
function imdct(X) {
  const M = X.length; // N / 2
  const Q = M >> 1; // FFT size
  let t = transforms.get(M);
  if (!t) {
    // Before the FFT, input pair k turns by -pi (k + 1/4) / M; after it, output n by -pi n / M.
    const twiddle = new Float64Array(2 * Q), post = new Float64Array(2 * Q);
    for (let k = 0; k < Q; k++) {
      twiddle[2 * k] = Math.cos((-Math.PI * (4 * k + 1)) / (4 * M));
      twiddle[2 * k + 1] = Math.sin((-Math.PI * (4 * k + 1)) / (4 * M));
      post[2 * k] = Math.cos((-Math.PI * k) / M);
      post[2 * k + 1] = Math.sin((-Math.PI * k) / M);
    }
    const reverse = new Uint32Array(Q);
    for (let i = 1, j = 0; i < Q; i++) {
      let bit = Q >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      reverse[i] = j;
    }
    t = { twiddle, post, reverse, re: new Float64Array(Q), im: new Float64Array(Q), u: new Float64Array(M) };
    transforms.set(M, t);
  }
  const { twiddle, post, reverse, re, im, u } = t;
  for (let k = 0; k < Q; k++) {
    const a = X[2 * k], b = X[M - 1 - 2 * k];
    const c = twiddle[2 * k], s = twiddle[2 * k + 1];
    const at = reverse[k];
    re[at] = a * c - b * s;
    im[at] = a * s + b * c;
  }
  for (let size = 2; size <= Q; size <<= 1) {
    const step = (-2 * Math.PI) / size;
    for (let k = 0; k < size / 2; k++) {
      const wr = Math.cos(step * k), wi = Math.sin(step * k);
      for (let start = k; start < Q; start += size) {
        const b = start + size / 2;
        const xr = re[b] * wr - im[b] * wi, xi = re[b] * wi + im[b] * wr;
        re[b] = re[start] - xr;
        im[b] = im[start] - xi;
        re[start] += xr;
        im[start] += xi;
      }
    }
  }
  for (let n = 0; n < Q; n++) {
    const c = post[2 * n], s = post[2 * n + 1];
    u[2 * n] = re[n] * c - im[n] * s;
    u[M - 1 - 2 * n] = -(re[n] * s + im[n] * c);
  }
  const y = new Float32Array(2 * M);
  const h = M >> 1;
  for (let n = 0; n < h; n++) y[n] = u[n + h];
  for (let n = h; n < 3 * h; n++) y[n] = -u[3 * h - 1 - n];
  for (let n = 3 * h; n < 2 * M; n++) y[n] = -u[n - 3 * h];
  return y;
}

// ------------------------------------------------------------ the whole file

const setups = new Map(); // setup bytes (as a string key) -> parsed setup

// Section 4.2.4, from the codebook count on; blocksizes first (see the top).
function parseSetup(bytes, start, end) {
  const bits = new Bits(bytes, start, end);
  const blocksize = [1 << bits.read(4), 1 << bits.read(4)];
  const codebooks = Array.from({ length: bits.read(8) + 1 }, () => new Codebook(bits));
  for (let i = bits.read(6) + 1; i > 0; i--) if (bits.read(16) !== 0) throw new Error("Vorbis: time domain transform");
  const floors = Array.from({ length: bits.read(6) + 1 }, () => {
    const type = bits.read(16);
    if (type !== 1) throw new Error("Vorbis: floor type " + type);
    return new Floor1(bits);
  });
  const residues = Array.from({ length: bits.read(6) + 1 }, () => new Residue(bits, bits.read(16)));
  const mappings = Array.from({ length: bits.read(6) + 1 }, () => {
    if (bits.read(16) !== 0) throw new Error("Vorbis: mapping type");
    const submaps = bits.bit() ? bits.read(4) + 1 : 1;
    // Coupling steps: each a magnitude and an angle channel of ilog(channels - 1) = 0 bits.
    if (bits.bit()) bits.read(8);
    if (bits.read(2) !== 0) throw new Error("Vorbis: mapping reserved field");
    const mux = submaps > 1 ? bits.read(4) : 0; // the one channel's submap
    const submap = [];
    for (let i = 0; i < submaps; i++) {
      bits.read(8);
      submap.push({ floor: bits.read(8), residue: bits.read(8) });
    }
    return submap[mux];
  });
  const modes = Array.from({ length: bits.read(6) + 1 }, () => {
    const blockflag = bits.bit();
    bits.read(16);
    bits.read(16);
    return { blockflag, mapping: mappings[bits.read(8)] };
  });
  if (!bits.bit() || bits.eop) throw new Error("Vorbis: setup framing bit");
  return { blocksize, codebooks, floors, residues, modes, bitsLeft: bits.end - bits.at };
}

// Section 4.3.1.
function windowSlope(length) {
  const w = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const s = Math.sin(((i + 0.5) / length) * (Math.PI / 2));
    w[i] = Math.sin((Math.PI / 2) * s * s);
  }
  return w;
}
const slopes = new Map();
const slope = (length) => slopes.get(length) ?? (slopes.set(length, windowSlope(length)), slopes.get(length));

const readInt = (bytes, at) => ((bytes[at] << 24) | (bytes[at + 1] << 16) | (bytes[at + 2] << 8) | bytes[at + 3]) >>> 0;

// The cache's files come as an Int8Array in the browser (its cache system) and as a Uint8Array in Node: read them
// unsigned either way, over the same memory.
const unsigned = (bytes) => (bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength));

/** Whether an index 4 file is a Vorbis recording (else a synthesizer program). */
export function isVorbisSoundEffect(bytes) {
  bytes = unsigned(bytes);
  // CACHE: the setup length, then the first codebook's sync "BCV" two bytes
  // into the setup. No synthesizer program in the cache has both.
  if (bytes.length < 32) return false;
  const length = readInt(bytes, 0);
  return length > 2 && length + 24 <= bytes.length && bytes[6] === 0x42 && bytes[7] === 0x43 && bytes[8] === 0x56;
}

/** The file's samples as floats in [-1, 1] (mostly), and their sample rate. */
export function decodeVorbisSoundEffect(bytes) {
  bytes = unsigned(bytes);
  const setupLength = readInt(bytes, 0);
  const key = String.fromCharCode(...bytes.subarray(4, 4 + Math.min(setupLength, 64))) + setupLength;
  let setup = setups.get(key);
  if (!setup) setups.set(key, (setup = parseSetup(bytes, 4, 4 + setupLength)));
  let at = 4 + setupLength;
  const sampleRate = readInt(bytes, at);
  const sampleCount = readInt(bytes, at + 4);
  const packetCount = readInt(bytes, at + 16);
  at += 20;
  const packets = [];
  for (let i = 0; i < packetCount; i++) {
    let length = 0, byte;
    do length += byte = bytes[at++];
    while (byte === 255);
    packets.push([at, at + length]);
    at += length;
  }

  const out = new Float32Array(sampleCount);
  let written = 0;
  let previous = null; // the right half of the last block, windowed
  const [short, long] = setup.blocksize;
  for (const [start, end] of packets) {
    if (written >= sampleCount) break;
    const bits = new Bits(bytes, start, end);
    if (bits.bit() !== 0) continue; // not an audio packet (section 4.3.1)
    const mode = setup.modes[bits.read(ilog(setup.modes.length - 1))];
    const n = mode.blockflag ? long : short;
    const previousLong = mode.blockflag ? bits.bit() : 0;
    const nextLong = mode.blockflag ? bits.bit() : 0;

    const half = n >> 1;
    const spectrum = new Float32Array(half);
    const floor = setup.floors[mode.mapping.floor];
    const y = floor.decode(bits, setup.codebooks);
    if (y) {
      setup.residues[mode.mapping.residue].decode(bits, setup.codebooks, spectrum);
      const curve = floor.curve(y, half);
      for (let i = 0; i < half; i++) spectrum[i] *= curve[i];
    }
    const block = imdct(spectrum);

    // The window (section 4.3.1): a short slope where the neighbouring block is short.
    const leftN = mode.blockflag && !previousLong ? short >> 1 : half;
    const rightN = mode.blockflag && !nextLong ? short >> 1 : half;
    const leftStart = (n >> 2) - (leftN >> 1);
    const rightStart = ((3 * n) >> 2) - (rightN >> 1);
    const left = slope(leftN), right = slope(rightN);
    for (let i = 0; i < leftStart; i++) block[i] = 0;
    for (let i = 0; i < leftN; i++) block[leftStart + i] *= left[i];
    for (let i = 0; i < rightN; i++) block[rightStart + i] *= right[rightN - 1 - i];
    for (let i = rightStart + rightN; i < n; i++) block[i] = 0;

    // Overlap-add (section 1.3.2): from the centre of the last block to the
    // centre of this one. The first block only primes the overlap.
    if (previous) {
      const length = (previous.length >> 1) + (n >> 2);
      const shift = (n >> 2) - (previous.length >> 1);
      for (let k = 0; k < length && written < sampleCount; k++, written++) {
        let sample = k < previous.length ? previous[k] : 0;
        const j = k + shift;
        if (j >= 0 && j < half) sample += block[j];
        out[written] = sample;
      }
    }
    previous = block.subarray(half);
  }
  return { sampleRate, samples: out, decoded: written };
}
