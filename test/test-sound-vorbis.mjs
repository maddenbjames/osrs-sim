// Newer sound effects in cache index 4 are Vorbis recordings, not synthesizer
// programs; client/audio/vorbis.js decodes them and soundEffectWav picks the
// decoder by content. This checks both halves:
//
// - The trimmed cache's effects: each is a synthesizer program or a recording,
//   by its content. A program's WAV stays 8-bit at 22,050 Hz; a recording an
//   encounter lists decodes to its stated sample count, audibly, at 16 bits.
// - Recordings, compared with Chrome: ten from the full OpenRS2 cache that
//   `npm run assets` keeps in
//   .cache/assets (this checkout's, else the main checkout's of this
//   worktree; FULL_CACHE names another). Without it, that half is skipped.
//   Each decodes to its stated sample count, audibly; and the same packets,
//   wrapped in a standard Ogg stream, decode in Chrome (its own Vorbis
//   decoder) to the same samples.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { chromium } from "playwright-core";
import { browserOptions } from "../tools/browser.mjs";
import { unpack, unzipCache } from "../tools/assets/cache.mjs";
import { readCacheGroups } from "../tools/assets/cache-groups.mjs";
import { SAMPLE_RATE, soundEffectWav } from "../client/audio/soundEffects.js";
import { decodeVorbisSoundEffect, isVorbisSoundEffect } from "../client/audio/vorbis.js";

const repo = path.resolve(import.meta.dirname, "..");
const trimmed = await unzipCache(fs.readFileSync(path.join(repo, "client/osrs-cache/disk.zip")));

// CACHE: the recordings are index 4's groups 11988 to 12844, 171 of them; no group below is one.
const FIRST_RECORDING = 11988;

test("the trimmed cache's effects are programs or recordings, and a recording decodes", async () => {
  let program = null;
  for (const id of readCacheGroups()[4]) {
    const bytes = await unpack(await trimmed.group(4, id));
    if (!isVorbisSoundEffect(bytes)) {
      program ??= bytes;
      continue;
    }
    assert.ok(id >= FIRST_RECORDING, id + " taken for Vorbis");
    const { sampleRate, samples, decoded } = decodeVorbisSoundEffect(bytes);
    assert.equal(decoded, samples.length, id + ": the packets ran out after " + decoded + " of " + samples.length + " samples");
    assert.ok(samples.length >= 1000 && samples.length <= 10 * sampleRate, id + ": " + samples.length + " samples");
    assert.ok(samples.some((sample) => Math.abs(sample) >= 0.05), id + " is silent");
    const view = new DataView(soundEffectWav(bytes).buffer);
    assert.deepEqual([view.getUint32(24, true), view.getUint16(34, true), view.getUint32(40, true)], [sampleRate, 16, samples.length * 2], id + " WAV header");
  }
  const view = new DataView(soundEffectWav(program).buffer);
  assert.deepEqual([view.getUint32(24, true), view.getUint16(34, true)], [SAMPLE_RATE, 8]);
});

// ------------------------------------------------------------- recordings

const name = "openrs2-" + JSON.parse(fs.readFileSync(path.join(repo, "client/osrs-cache/manifest.json"), "utf8")).id + "-disk.zip";
function fullCachePath() {
  if (process.env.FULL_CACHE) return process.env.FULL_CACHE;
  const here = path.join(repo, ".cache/assets", name);
  if (fs.existsSync(here)) return here;
  try {
    const common = execFileSync("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd: repo, encoding: "utf8" }).trim();
    return path.join(path.dirname(common), ".cache/assets", name);
  } catch {
    return here;
  }
}
const fullPath = fullCachePath();

// CACHE: the Archive Guardian's animation sounds, 12728 beside them, and
// 12176, a synthesizer program between them.
const RECORDINGS = [12728, 12729, 12730, 12737, 12739, 12741, 12742, 12743, 12744, 12745];

// The packets of one recording as an Ogg Vorbis file (RFC 3533; Vorbis I
// specification, sections 4.2.2-4.2.4 and appendix A): the identification and
// comment headers it lacks, its setup with the packet type and "vorbis" put
// back in front, one audio packet per page, granule positions from the block
// sizes so the decoder trims the end to the stated sample count.
function oggOf(bytes) {
  const int = (at) => bytes.readUInt32BE(at);
  const setupLength = int(0);
  const blocksizes = bytes[4];
  let at = 4 + setupLength;
  const [rate, count, packetCount] = [int(at), int(at + 4), int(at + 16)];
  at += 20;
  const packets = [];
  for (let i = 0; i < packetCount; i++) {
    let length = 0, byte;
    do length += byte = bytes[at++];
    while (byte === 255);
    packets.push(bytes.subarray(at, at + length));
    at += length;
  }
  const id = Buffer.alloc(30);
  id.write("\x01vorbis", 0, "latin1");
  id.writeUInt8(1, 11); // channels
  id.writeUInt32LE(rate, 12);
  id[28] = blocksizes;
  id[29] = 1;
  const comment = Buffer.from("\x03vorbis\0\0\0\0\0\0\0\0\x01", "latin1");
  const setup = Buffer.concat([Buffer.from("\x05vorbis", "latin1"), bytes.subarray(5, 4 + setupLength)]);

  // The mode of each packet, for its block size: one bit of packet type,
  // then ilog(modes - 1) bits. CACHE: 2 modes, mode 0 short, mode 1 long.
  const size = (packet) => (packet[0] & 2 ? 1 << (blocksizes >> 4) : 1 << (blocksizes & 15));
  const crcTable = Array.from({ length: 256 }, (_, i) => {
    let r = i << 24;
    for (let k = 0; k < 8; k++) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1;
    return r >>> 0;
  });
  let sequence = 0;
  const page = (contents, granule, flags) => {
    const lacing = [];
    for (const packet of contents) {
      let left = packet.length;
      for (; left >= 255; left -= 255) lacing.push(255);
      lacing.push(left);
    }
    const header = Buffer.alloc(27 + lacing.length);
    header.write("OggS", 0, "latin1");
    header[5] = flags;
    header.writeBigUInt64LE(BigInt(granule), 6);
    header.writeUInt32LE(1, 14); // serial
    header.writeUInt32LE(sequence++, 18);
    header[26] = lacing.length;
    header.set(lacing, 27);
    const out = Buffer.concat([header, ...contents]);
    let crc = 0;
    for (const byte of out) crc = ((crc << 8) ^ crcTable[((crc >>> 24) ^ byte) & 255]) >>> 0;
    out.writeUInt32LE(crc, 22);
    return out;
  };
  const pages = [page([id], 0, 2), page([comment, setup], 0, 0)];
  let granule = 0, previous = 0;
  packets.forEach((packet, i) => {
    const n = size(packet);
    if (previous) granule += previous / 4 + n / 4;
    previous = n;
    pages.push(page([packet], i === packets.length - 1 ? count : Math.min(granule, count), i === packets.length - 1 ? 4 : 0));
  });
  return Buffer.concat(pages);
}

test("Vorbis recordings decode to audible PCM of their stated length, as Chrome decodes them", { skip: !fs.existsSync(fullPath) && "no full cache at " + fullPath }, async () => {
  const full = await unzipCache(fs.readFileSync(fullPath));
  const files = new Map();
  for (const id of RECORDINGS) files.set(id, await unpack(await full.group(4, id)));
  assert.equal(isVorbisSoundEffect(await unpack(await full.group(4, 12176))), false, "12176 is a synthesizer program");

  const ours = new Map();
  for (const [id, bytes] of files) {
    assert.ok(isVorbisSoundEffect(bytes), id + " not taken for Vorbis");
    const { sampleRate, samples, decoded } = decodeVorbisSoundEffect(bytes);
    // In the browser the cache system hands the file over as signed bytes: the same recording, the same samples.
    const signed = new Int8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    assert.ok(isVorbisSoundEffect(signed), id + " not taken for Vorbis as an Int8Array");
    assert.deepEqual(decodeVorbisSoundEffect(signed).samples, samples, id + " decodes otherwise as an Int8Array");
    const seconds = samples.length / sampleRate;
    let peak = 0, energy = 0;
    for (const sample of samples) {
      peak = Math.max(peak, Math.abs(sample));
      energy += sample * sample;
    }
    const rms = Math.sqrt(energy / samples.length);
    // CACHE: all 44,100 Hz; 41,400 to 108,228 samples, 0.9 to 2.5 seconds.
    assert.equal(sampleRate, 44100, id + " sample rate");
    assert.equal(decoded, samples.length, id + ": the packets ran out after " + decoded + " of " + samples.length + " samples");
    assert.ok(seconds >= 0.5 && seconds <= 5, id + ": " + seconds.toFixed(2) + " s");
    assert.ok(peak >= 0.2 && peak <= 1.2 && rms >= 0.01, id + ": peak " + peak.toFixed(3) + ", rms " + rms.toFixed(4));
    const wav = soundEffectWav(bytes);
    const view = new DataView(wav.buffer);
    assert.deepEqual([view.getUint32(24, true), view.getUint16(34, true), view.getUint32(40, true)], [44100, 16, samples.length * 2], id + " WAV header");
    ours.set(id, samples);
  }

  const browser = await chromium.launch(browserOptions);
  try {
    const page = await browser.newPage();
    for (const [id, bytes] of files) {
      const theirs = await page.evaluate(async (base64) => {
        const context = new OfflineAudioContext(1, 1, 44100);
        const audio = await context.decodeAudioData(Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)).buffer);
        return [audio.sampleRate, Array.from(audio.getChannelData(0))];
      }, oggOf(bytes).toString("base64"));
      const [rate, samples] = theirs;
      const mine = ours.get(id);
      assert.equal(rate, 44100);
      assert.equal(samples.length, mine.length, id + ": samples decoded by Chrome and by vorbis.js");
      let ab = 0, aa = 0, bb = 0, worst = 0;
      for (let i = 0; i < Math.min(samples.length, mine.length); i++) {
        ab += samples[i] * mine[i];
        aa += mine[i] * mine[i];
        bb += samples[i] * samples[i];
        worst = Math.max(worst, Math.abs(samples[i] - mine[i]));
      }
      const correlation = ab / Math.sqrt(aa * bb);
      console.log(id + ": " + mine.length + " samples, correlation with Chrome " + correlation.toFixed(6) + ", largest difference " + worst.toFixed(5));
      assert.ok(correlation >= 0.99999 && worst < 0.001, id + ": correlation with Chrome's decoding " + correlation + ", largest difference " + worst);
    }
  } finally {
    await browser.close();
  }
});
