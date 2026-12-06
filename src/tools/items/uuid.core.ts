/**
 * UUID 生成核心。
 *
 * 职责：提供同步、无 DOM 依赖的 UUID v1/v3/v4/v5/v6/v7 生成逻辑，以及
 * MD5 / SHA-1 摘要实现；组件只收集参数、渲染结果。
 *
 * 不变量：所有返回的 UUID 都是小写、带连字符的 36 字符规范形式；
 * version 半字节与 variant 高位在字节层面写入，调用方不能绕过。
 *
 * 为什么自己实现 MD5 / SHA-1：Web Crypto 不提供 MD5；crypto.subtle.digest
 * 是异步的，会让「一次生成 N 个」变成异步链，且 jsdom 测试环境没有
 * crypto.subtle。同步纯函数才能在 node 环境直接单测。
 */

/** 支持的 UUID 版本标识。 */
export type UuidVersion = 'v1' | 'v3' | 'v4' | 'v5' | 'v6' | 'v7';

/** 一次批量生成的硬上限，与界面数量输入一致。 */
export const UUID_MAX_COUNT = 1000;

/**
 * RFC 9562 附录 B 的四个预定义命名空间。
 *
 * 值固定且大小写不敏感；界面只允许引用，不允许修改。
 */
export const UUID_NAMESPACES = {
  DNS: '6ba7b810-9dad-11d1-80b4-00c04fd430c8',
  URL: '6ba7b811-9dad-11d1-80b4-00c04fd430c8',
  OID: '6ba7b812-9dad-11d1-80b4-00c04fd430c8',
  X500: '6ba7b814-9dad-11d1-80b4-00c04fd430c8',
} as const;

/** 预定义命名空间名称。 */
export type NamespacePreset = keyof typeof UUID_NAMESPACES;

/**
 * 批量生成参数。
 *
 * - namespace / name 只在 v3、v5 时读取；namespace 必须是可解析的 UUID。
 * - now 仅供测试注入时钟；默认 Date.now，返回 Unix 毫秒。
 */
export interface GenerateUuidsOptions {
  version: UuidVersion;
  count: number;
  namespace?: string;
  name?: string;
  now?: () => number;
}

/** UUID 采用公历 1582-10-15 起算的 100ns 计数，这里是与 Unix 纪元的差值。 */
const UUID_EPOCH_OFFSET = 0x01b21dd213814000n;

/** 每个 UUID 固定 16 字节。 */
const UUID_BYTE_LENGTH = 16;

// TextEncoder 只用于把名称转成 UTF-8 字节；复用实例避免每次生成都分配。
const utf8Encoder = new TextEncoder();

/* ------------------------------------------------------------------ *
 * 基础工具
 * ------------------------------------------------------------------ */

/**
 * 把 UTF-8 文本编码为字节。
 *
 * 名称必须走 UTF-8 而不是 latin1：中文等多字节字符按 latin1 编码会丢字节，
 * 导致同名得到错误的 UUID。
 */
export function encodeUtf8(text: string): Uint8Array {
  return utf8Encoder.encode(text);
}

/**
 * 字节数组转小写十六进制字符串。
 *
 * 用于测试断言与 UUID 格式化；空数组返回空串。
 */
export function toHex(bytes: Uint8Array): string {
  let out = '';
  for (const byte of bytes) out += byte.toString(16).padStart(2, '0');
  return out;
}

/**
 * 取密码学安全随机字节。
 *
 * 不使用 Math.random：它可被预测且不保证均匀，生成 ID 一旦可预测就会
 * 被用来枚举或碰撞。浏览器与 Node 20+ 均提供 crypto.getRandomValues。
 */
export function randomBytes(length: number): Uint8Array {
  const out = new Uint8Array(length);
  crypto.getRandomValues(out);
  return out;
}

/**
 * 解析 UUID 文本为 16 字节。
 *
 * 接受带或不带连字符、大小写混合的 32 位十六进制；其它形式（含空串、
 * 花括号、非十六进制字符）一律返回 null，由调用方决定如何提示。
 */
export function parseUuid(value: string): Uint8Array | null {
  const hex = value.replace(/-/g, '').toLowerCase();
  if (!/^[0-9a-f]{32}$/.test(hex)) return null;
  const out = new Uint8Array(UUID_BYTE_LENGTH);
  for (let i = 0; i < UUID_BYTE_LENGTH; i += 1) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

/**
 * 把 16 字节格式化为 8-4-4-4-12 的小写 UUID。
 *
 * 长度不是 16 时抛 RangeError：UUID 布局固定，静默截断会产出非法值。
 */
export function formatUuid(bytes: Uint8Array): string {
  if (bytes.length !== UUID_BYTE_LENGTH) {
    throw new RangeError(`UUID 必须是 16 字节，实际 ${bytes.length}`);
  }
  const hex = toHex(bytes);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * 写入 RFC 9562 的 version 与 variant 位。
 *
 * 第 7 字节高 4 位放版本号，第 9 字节高 2 位固定为 10xx；返回新数组，
 * 不修改调用方传入的摘要结果。
 */
function withVersionAndVariant(bytes: Uint8Array, version: number): Uint8Array {
  const out = bytes.slice(0, UUID_BYTE_LENGTH);
  out[6] = (out[6] & 0x0f) | (version << 4);
  out[8] = (out[8] & 0x3f) | 0x80;
  return out;
}

/** 拼接两段字节，用于「命名空间 + 名称」参与摘要前的预处理。 */
function concatBytes(left: Uint8Array, right: Uint8Array): Uint8Array {
  const out = new Uint8Array(left.length + right.length);
  out.set(left, 0);
  out.set(right, left.length);
  return out;
}

/**
 * 按 MD5 / SHA-1 的填充规则把消息补到 64 字节块，并写入 64 位长度。
 *
 * littleEndianLength 为 true 时用于 MD5（小端长度），false 用于 SHA-1。
 * 消息长度上限远大于本工具实际输入，仍保留高低 32 位写法避免溢出。
 */
function padMessage(input: Uint8Array, littleEndianLength: boolean): Uint8Array {
  const padLength = (56 - ((input.length + 1) % 64) + 64) % 64;
  const total = input.length + 1 + padLength + 8;
  const out = new Uint8Array(total);
  out.set(input, 0);
  out[input.length] = 0x80;

  // 长度单位是 bit；input.length * 8 在 2^53 内精确，高 32 位单独算。
  const bitLengthHigh = Math.floor(input.length / 0x20000000);
  const bitLengthLow = (input.length * 8) >>> 0;
  const view = new DataView(out.buffer);
  // 小端用于 MD5：低 32 位在前。大端用于 SHA-1：高 32 位在前。
  if (littleEndianLength) {
    view.setUint32(total - 8, bitLengthLow, true);
    view.setUint32(total - 4, bitLengthHigh, true);
  } else {
    view.setUint32(total - 8, bitLengthHigh, false);
    view.setUint32(total - 4, bitLengthLow, false);
  }
  return out;
}

/** 32 位循环左移；移位量为 0 时单独返回原值，避免 >>> 32 的未定义行为。 */
function rotateLeft(value: number, bits: number): number {
  if (bits === 0) return value | 0;
  return ((value << bits) | (value >>> (32 - bits))) | 0;
}

/* ------------------------------------------------------------------ *
 * MD5
 * ------------------------------------------------------------------ */

/** MD5 每轮使用的 32 位常量（RFC 1321 附录中的 T 表）。 */
const MD5_K = [
  0xd76aa478, 0xe8c7b756, 0x242070db, 0xc1bdceee,
  0xf57c0faf, 0x4787c62a, 0xa8304613, 0xfd469501,
  0x698098d8, 0x8b44f7af, 0xffff5bb1, 0x895cd7be,
  0x6b901122, 0xfd987193, 0xa679438e, 0x49b40821,
  0xf61e2562, 0xc040b340, 0x265e5a51, 0xe9b6c7aa,
  0xd62f105d, 0x02441453, 0xd8a1e681, 0xe7d3fbc8,
  0x21e1cde6, 0xc33707d6, 0xf4d50d87, 0x455a14ed,
  0xa9e3e905, 0xfcefa3f8, 0x676f02d9, 0x8d2a4c8a,
  0xfffa3942, 0x8771f681, 0x6d9d6122, 0xfde5380c,
  0xa4beea44, 0x4bdecfa9, 0xf6bb4b60, 0xbebfbc70,
  0x289b7ec6, 0xeaa127fa, 0xd4ef3085, 0x04881d05,
  0xd9d4d039, 0xe6db99e5, 0x1fa27cf8, 0xc4ac5665,
  0xf4292244, 0x432aff97, 0xab9423a7, 0xfc93a039,
  0x655b59c3, 0x8f0ccc92, 0xffeff47d, 0x85845dd1,
  0x6fa87e4f, 0xfe2ce6e0, 0xa3014314, 0x4e0811a1,
  0xf7537e82, 0xbd3af235, 0x2ad7d2bb, 0xeb86d391,
] as const;

/** MD5 四轮各自的循环左移量。 */
const MD5_S = [
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
  5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
  4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
  6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
] as const;

/**
 * 计算 MD5 摘要（RFC 1321）。
 *
 * @param input 任意长度字节，可为空数组。
 * @returns 固定 16 字节摘要。
 *
 * 输出按小端写回，与 RFC 测试向量一致；这是同步实现，不依赖 crypto.subtle。
 */
export function md5(input: Uint8Array): Uint8Array {
  const padded = padMessage(input, true);
  const view = new DataView(padded.buffer);
  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;

  for (let offset = 0; offset < padded.length; offset += 64) {
    const words = new Uint32Array(16);
    for (let i = 0; i < 16; i += 1) words[i] = view.getUint32(offset + i * 4, true);

    let a = a0;
    let b = b0;
    let c = c0;
    let d = d0;

    for (let i = 0; i < 64; i += 1) {
      let f: number;
      let g: number;
      if (i < 16) {
        f = (b & c) | (~b & d);
        g = i;
      } else if (i < 32) {
        f = (d & b) | (~d & c);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        f = b ^ c ^ d;
        g = (3 * i + 5) % 16;
      } else {
        f = c ^ (b | ~d);
        g = (7 * i) % 16;
      }

      const rotated = rotateLeft((a + f + MD5_K[i] + words[g]) | 0, MD5_S[i]);
      const nextA = d;
      d = c;
      c = b;
      b = (b + rotated) | 0;
      a = nextA;
    }

    a0 = (a0 + a) | 0;
    b0 = (b0 + b) | 0;
    c0 = (c0 + c) | 0;
    d0 = (d0 + d) | 0;
  }

  const out = new Uint8Array(UUID_BYTE_LENGTH);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, a0 >>> 0, true);
  outView.setUint32(4, b0 >>> 0, true);
  outView.setUint32(8, c0 >>> 0, true);
  outView.setUint32(12, d0 >>> 0, true);
  return out;
}

/* ------------------------------------------------------------------ *
 * SHA-1
 * ------------------------------------------------------------------ */

/**
 * 计算 SHA-1 摘要（FIPS PUB 180-4）。
 *
 * @param input 任意长度字节，可为空数组。
 * @returns 固定 20 字节摘要。
 *
 * v5 的既有标准依赖 SHA-1，不能换成 SHA-256，否则结果与 RFC 4122 不兼容。
 */
export function sha1(input: Uint8Array): Uint8Array {
  const padded = padMessage(input, false);
  const view = new DataView(padded.buffer);
  let h0 = 0x67452301;
  let h1 = 0xefcdab89;
  let h2 = 0x98badcfe;
  let h3 = 0x10325476;
  let h4 = 0xc3d2e1f0;

  for (let offset = 0; offset < padded.length; offset += 64) {
    const words = new Uint32Array(80);
    for (let i = 0; i < 16; i += 1) words[i] = view.getUint32(offset + i * 4, false);
    for (let i = 16; i < 80; i += 1) {
      words[i] = rotateLeft(words[i - 3] ^ words[i - 8] ^ words[i - 14] ^ words[i - 16], 1);
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;

    for (let i = 0; i < 80; i += 1) {
      let f: number;
      let k: number;
      if (i < 20) {
        f = (b & c) | (~b & d);
        k = 0x5a827999;
      } else if (i < 40) {
        f = b ^ c ^ d;
        k = 0x6ed9eba1;
      } else if (i < 60) {
        f = (b & c) | (b & d) | (c & d);
        k = 0x8f1bbcdc;
      } else {
        f = b ^ c ^ d;
        k = 0xca62c1d6;
      }

      const temp = (rotateLeft(a, 5) + f + e + k + words[i]) | 0;
      e = d;
      d = c;
      c = rotateLeft(b, 30);
      b = a;
      a = temp;
    }

    h0 = (h0 + a) | 0;
    h1 = (h1 + b) | 0;
    h2 = (h2 + c) | 0;
    h3 = (h3 + d) | 0;
    h4 = (h4 + e) | 0;
  }

  const out = new Uint8Array(20);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, h0 >>> 0, false);
  outView.setUint32(4, h1 >>> 0, false);
  outView.setUint32(8, h2 >>> 0, false);
  outView.setUint32(12, h3 >>> 0, false);
  outView.setUint32(16, h4 >>> 0, false);
  return out;
}

/* ------------------------------------------------------------------ *
 * 各版本 UUID
 * ------------------------------------------------------------------ */

/**
 * 生成 UUID v3：MD5(命名空间字节 + UTF-8 名称)，再写入版本 3 与变体位。
 *
 * @param namespace 命名空间 UUID 文本，非法时抛 TypeError。
 * @param name 名称，允许空串；空串是合法的摘要输入。
 */
export function uuidV3(namespace: string, name: string): string {
  const ns = parseUuid(namespace);
  if (!ns) throw new TypeError('命名空间必须是合法的 UUID');
  return formatUuid(withVersionAndVariant(md5(concatBytes(ns, encodeUtf8(name))), 3));
}

/**
 * 生成 UUID v5：SHA-1(命名空间字节 + UTF-8 名称)，取前 16 字节并写入
 * 版本 5 与变体位。
 *
 * @param namespace 命名空间 UUID 文本，非法时抛 TypeError。
 * @param name 名称，允许空串。
 */
export function uuidV5(namespace: string, name: string): string {
  const ns = parseUuid(namespace);
  if (!ns) throw new TypeError('命名空间必须是合法的 UUID');
  return formatUuid(withVersionAndVariant(sha1(concatBytes(ns, encodeUtf8(name))).slice(0, 16), 5));
}

/**
 * 生成 UUID v4。
 *
 * 优先用 crypto.randomUUID；它不可用时（旧环境或非安全上下文）退回
 * getRandomValues 并手动写入版本与变体位，保证语义一致。
 */
export function uuidV4(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return formatUuid(withVersionAndVariant(randomBytes(UUID_BYTE_LENGTH), 4));
}

/** 把 48 位 node 值写成 6 字节；node 已随机生成，不尝试读取真实 MAC。 */
function writeNode(out: Uint8Array, offset: number, node: Uint8Array): void {
  out.set(node.slice(0, 6), offset);
}

/**
 * 构造 v1 / v6 共用的后半段：clock_seq 与 node。
 *
 * clock_seq 取 14 位随机值并写入 variant 位；node 取 48 位随机值，
 * 同时把多播位（第一字节最低位）置 1——RFC 9562 §6.10 允许用随机 node
 * 代替 MAC，多播位用来明确表示「这不是真实硬件地址」。
 */
function writeClockAndNode(out: Uint8Array, clockSeq: number, node: Uint8Array): void {
  out[8] = 0x80 | ((clockSeq >> 8) & 0x3f);
  out[9] = clockSeq & 0xff;
  writeNode(out, 10, node);
}

/** 按 v1 布局写入 60 位时间戳：time_low | time_mid | time_hi_and_version。 */
function writeV1Timestamp(out: Uint8Array, timestamp: bigint): void {
  const timeLow = Number(timestamp & 0xffffffffn);
  const timeMid = Number((timestamp >> 32n) & 0xffffn);
  const timeHigh = Number((timestamp >> 48n) & 0x0fffn);
  const view = new DataView(out.buffer);
  view.setUint32(0, timeLow, false);
  view.setUint16(4, timeMid, false);
  view.setUint16(6, (0x1 << 12) | timeHigh, false);
}

/** 按 v6 布局重排时间戳：time_high(32) | time_mid(16) | time_low_12。 */
function writeV6Timestamp(out: Uint8Array, timestamp: bigint): void {
  const timeHigh = Number((timestamp >> 28n) & 0xffffffffn);
  const timeMid = Number((timestamp >> 12n) & 0xffffn);
  const timeLow = Number(timestamp & 0x0fffn);
  const view = new DataView(out.buffer);
  view.setUint32(0, timeHigh, false);
  view.setUint16(4, timeMid, false);
  view.setUint16(6, (0x6 << 12) | timeLow, false);
}

/** 生成随机 node 与 14 位 clock_seq；两者每次生成都重新取，避免跨进程关联。 */
function randomClockAndNode(): { clockSeq: number; node: Uint8Array } {
  const bytes = randomBytes(8);
  const node = bytes.slice(0, 6);
  node[0] |= 0x01;
  return { clockSeq: ((bytes[6] << 8) | bytes[7]) & 0x3fff, node };
}

/**
 * 生成一个 UUID v1。
 *
 * 时间戳取当前 Unix 毫秒换算到 1582-10-15 起的 100ns 计数；单次调用无跨
 * 调用去重状态，批量生成请用 generateUuids（它在批内保证单调）。
 */
export function uuidV1(now: number = Date.now()): string {
  const out = new Uint8Array(UUID_BYTE_LENGTH);
  const timestamp = BigInt(Math.max(0, Math.floor(now))) * 10000n + UUID_EPOCH_OFFSET;
  const { clockSeq, node } = randomClockAndNode();
  writeV1Timestamp(out, timestamp);
  writeClockAndNode(out, clockSeq, node);
  return formatUuid(out);
}

/**
 * 生成一个 UUID v6。
 *
 * v6 与 v1 共享 60 位时间戳与 clock_seq/node，只是把时间字段重排成
 * 高位在前，使字符串按时间自然排序；时间源语义与 uuidV1 相同。
 */
export function uuidV6(now: number = Date.now()): string {
  const out = new Uint8Array(UUID_BYTE_LENGTH);
  const timestamp = BigInt(Math.max(0, Math.floor(now))) * 10000n + UUID_EPOCH_OFFSET;
  const { clockSeq, node } = randomClockAndNode();
  writeV6Timestamp(out, timestamp);
  writeClockAndNode(out, clockSeq, node);
  return formatUuid(out);
}

/** 把 48 位 Unix 毫秒写成 6 字节大端；48 位用 2^48 以内的整数正好可精确表示。 */
function writeUnixMilliseconds(out: Uint8Array, milliseconds: number): void {
  let value = milliseconds;
  for (let i = 5; i >= 0; i -= 1) {
    out[i] = value % 256;
    value = Math.floor(value / 256);
  }
}

/**
 * 生成一个 UUID v7。
 *
 * 前 48 位是 Unix 毫秒，其余除版本与 variant 位外全部随机；单次调用
 * 无法感知上一次结果，批量生成请用 generateUuids（它在同毫秒内递增计数器）。
 */
export function uuidV7(now: number = Date.now()): string {
  const out = new Uint8Array(UUID_BYTE_LENGTH);
  const milliseconds = Math.max(0, Math.floor(now));
  // 时间戳之后还有 80 位，除 4 位版本与 2 位 variant 外全部留给随机数。
  const random = randomBytes(10);
  out[6] = 0x70 | (random[0] & 0x0f);
  out[7] = random[1];
  out[8] = 0x80 | (random[2] & 0x3f);
  out.set(random.slice(3), 9);
  writeUnixMilliseconds(out, milliseconds);
  return formatUuid(out);
}

/**
 * 批量生成 UUID。
 *
 * @param options 版本、数量（1–1000）、v3/v5 的命名空间与名称；
 *                now 可注入固定时钟用于测试。
 * @returns 规范 UUID 数组，长度等于 count。
 *
 * 批内去重策略：
 * - v1 / v6 维护 100ns 计数，同一毫秒内每次 +1，保证单调且不重复；
 * - v7 在同一毫秒内递增 12 位计数器；
 * - v3 / v5 本质是「命名空间 + 名称」的确定性摘要，同一输入必然得到同一
 *   UUID。为了满足「批量结果唯一」的界面约定，除第一条外给名称追加
 *   `-序号`；单条生成仍严格等于 RFC 4122 对原始名称的结果。
 *
 * count 越界或 v3/v5 命名空间非法时抛错，不静默截断或返回空数组。
 */
export function generateUuids(options: GenerateUuidsOptions): string[] {
  const { version, count } = options;
  if (!Number.isInteger(count) || count < 1 || count > UUID_MAX_COUNT) {
    throw new RangeError(`数量必须是 1–${UUID_MAX_COUNT} 的整数`);
  }

  const now = options.now ?? Date.now;
  const results: string[] = [];

  if (version === 'v3' || version === 'v5') {
    const namespace = options.namespace ?? '';
    if (!parseUuid(namespace)) throw new TypeError('命名空间必须是合法的 UUID');
    const name = options.name ?? '';
    for (let i = 0; i < count; i += 1) {
      const itemName = i === 0 ? name : `${name}-${i}`;
      results.push(version === 'v3' ? uuidV3(namespace, itemName) : uuidV5(namespace, itemName));
    }
    return results;
  }

  if (version === 'v4') {
    for (let i = 0; i < count; i += 1) results.push(uuidV4());
    return results;
  }

  if (version === 'v1' || version === 'v6') {
    let lastTimestamp = 0n;
    for (let i = 0; i < count; i += 1) {
      const milliseconds = Math.max(0, Math.floor(now()));
      let timestamp = BigInt(milliseconds) * 10000n + UUID_EPOCH_OFFSET;
      // 同一毫秒内的 100ns 精度由计数器补齐；时钟回拨时也保持递增。
      if (timestamp <= lastTimestamp) timestamp = lastTimestamp + 1n;
      lastTimestamp = timestamp;

      const out = new Uint8Array(UUID_BYTE_LENGTH);
      const { clockSeq, node } = randomClockAndNode();
      if (version === 'v1') writeV1Timestamp(out, timestamp);
      else writeV6Timestamp(out, timestamp);
      writeClockAndNode(out, clockSeq, node);
      results.push(formatUuid(out));
    }
    return results;
  }

  let lastMilliseconds = -1;
  let counter = 0;
  for (let i = 0; i < count; i += 1) {
    let milliseconds = Math.max(0, Math.floor(now()));
    // 时钟回拨时钳到上一次时间，保证字典序不会倒退。
    if (milliseconds < lastMilliseconds) milliseconds = lastMilliseconds;
    if (milliseconds === lastMilliseconds) {
      if (counter >= 0x0fff) {
        // 12 位计数器溢出（单毫秒超过 4096 条）时借用下一毫秒，仍保持单调。
        milliseconds = lastMilliseconds + 1;
        counter = 0;
      } else {
        counter += 1;
      }
    } else {
      counter = 0;
    }
    lastMilliseconds = milliseconds;

    const out = new Uint8Array(UUID_BYTE_LENGTH);
    out.set(randomBytes(8), 8);
    writeUnixMilliseconds(out, milliseconds);
    out[6] = 0x70 | ((counter >> 8) & 0x0f);
    out[7] = counter & 0xff;
    out[8] = (out[8] & 0x3f) | 0x80;
    results.push(formatUuid(out));
  }
  return results;
}

/** 供界面展示的版本列表，顺序固定。 */
export const UUID_VERSIONS: readonly UuidVersion[] = ['v1', 'v3', 'v4', 'v5', 'v6', 'v7'];
