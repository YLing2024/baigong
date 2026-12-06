/**
 * UUID 核心测试。
 *
 * 覆盖 MD5 / SHA-1 对 RFC 测试向量、v3/v5 对 RFC 4122 附录 C 已知值、
 * 中文名称的 UTF-8 语义、各版本 version/variant 位、v7 时间前缀单调，
 * v1/v4/v6/v7 批量 1000 条不重复，以及 v3/v5 批量按 RFC 必然重复。
 *
 * 所有时间相关用例注入固定 now，避免依赖运行机器时钟。
 */
import { describe, expect, it } from 'vitest';
import {
  encodeUtf8,
  formatUuid,
  generateUuids,
  md5,
  parseUuid,
  sha1,
  toHex,
  UUID_NAMESPACES,
  uuidV3,
  uuidV5,
  type UuidVersion,
} from './uuid.core';

/** 固定时刻：2026-12-01T08:05:09Z，仅用作注入时钟。 */
const FIXED_NOW = 1796112309000;

/** 取 UUID 字符串的版本半字节（第 15 个字符）。 */
function versionOf(uuid: string): number {
  return Number.parseInt(uuid.charAt(14), 16);
}

/** 取 variant 高 2 位；RFC 要求为二进制 10，即字符 8/9/a/b。 */
function variantOf(uuid: string): number {
  return Number.parseInt(uuid.charAt(19), 16);
}

/** 断言 36 字符规范 UUID 的版本号与 variant。 */
function expectVersionAndVariant(uuid: string, version: number): void {
  expect(uuid).toHaveLength(36);
  expect(versionOf(uuid)).toBe(version);
  expect(variantOf(uuid)).toBeGreaterThanOrEqual(0x8);
  expect(variantOf(uuid)).toBeLessThanOrEqual(0xb);
}

describe('md5', () => {
  it('匹配 RFC 1321 测试向量', () => {
    expect(toHex(md5(encodeUtf8('')))).toBe('d41d8cd98f00b204e9800998ecf8427e');
    expect(toHex(md5(encodeUtf8('abc')))).toBe('900150983cd24fb0d6963f7d28e17f72');
    expect(toHex(md5(encodeUtf8('message digest')))).toBe(
      'f96b697d7cb7938d525a2f31aaf161d0',
    );
  });
});

describe('sha1', () => {
  it('匹配 FIPS 180-4 测试向量', () => {
    expect(toHex(sha1(encodeUtf8('abc')))).toBe('a9993e364706816aba3e25717850c26c9cd0d89d');
    expect(toHex(sha1(encodeUtf8('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq')))).toBe(
      '84983e441c3bd26ebaae4aa1f95129e5e54670f1',
    );
  });
});

describe('uuidV3 / uuidV5', () => {
  it('对上 RFC 4122 附录 C 的已知取值', () => {
    expect(generateUuids({
      version: 'v5',
      count: 1,
      namespace: UUID_NAMESPACES.DNS,
      name: 'www.example.com',
    })[0]).toBe('2ed6657d-e927-568b-95e1-2665a8aea6a2');
    expect(generateUuids({
      version: 'v3',
      count: 1,
      namespace: UUID_NAMESPACES.DNS,
      name: 'www.example.com',
    })[0]).toBe('5df41881-3aed-3515-88a7-2f4a814cf09e');
  });

  it('空名称按 RFC 计算，不报错', () => {
    expect(generateUuids({
      version: 'v5',
      count: 1,
      namespace: UUID_NAMESPACES.DNS,
      name: '',
    })[0]).toBe('4ebd0208-8328-5d69-8c44-ec50939c0967');
  });

  it('中文名称按 UTF-8 字节参与摘要', () => {
    const name = '中文测试';
    const namespace = parseUuid(UUID_NAMESPACES.DNS);
    if (!namespace) throw new Error('内置命名空间应可解析');

    // 手工按「命名空间字节 + UTF-8 字节」拼接，独立于 uuidV5 内部实现。
    const nameBytes = encodeUtf8(name);
    const data = new Uint8Array(namespace.length + nameBytes.length);
    data.set(namespace, 0);
    data.set(nameBytes, namespace.length);
    const digest = sha1(data).slice(0, 16);
    digest[6] = (digest[6] & 0x0f) | 0x50;
    digest[8] = (digest[8] & 0x3f) | 0x80;

    const actual = generateUuids({
      version: 'v5',
      count: 1,
      namespace: UUID_NAMESPACES.DNS,
      name,
    })[0];
    expect(actual).toBe('3239fa33-0525-5605-a454-2d274891eaa4');
    expect(actual).toBe(formatUuid(digest));

    // 反向证据：若退化成 latin1（每字符取低 8 位），结果会不同。
    const latin1Bytes = Uint8Array.from(name, (char) => char.charCodeAt(0) & 0xff);
    const latin1Data = new Uint8Array(namespace.length + latin1Bytes.length);
    latin1Data.set(namespace, 0);
    latin1Data.set(latin1Bytes, namespace.length);
    const latin1Digest = sha1(latin1Data).slice(0, 16);
    latin1Digest[6] = (latin1Digest[6] & 0x0f) | 0x50;
    latin1Digest[8] = (latin1Digest[8] & 0x3f) | 0x80;
    expect(actual).not.toBe(formatUuid(latin1Digest));
  });
});

describe('版本位与变体位', () => {
  const versions: UuidVersion[] = ['v1', 'v3', 'v4', 'v5', 'v6', 'v7'];

  for (const version of versions) {
    it(`${version} 的 version 与 variant 正确`, () => {
      const list = generateUuids({
        version,
        count: 3,
        namespace: UUID_NAMESPACES.DNS,
        name: 'version-check',
        now: () => FIXED_NOW,
      });
      const expected = Number.parseInt(version.slice(1), 10);
      for (const uuid of list) expectVersionAndVariant(uuid, expected);
    });
  }
});

describe('批内唯一性与排序', () => {
  it('v7 在固定时钟下字典序不递减', () => {
    const list = generateUuids({
      version: 'v7',
      count: 100,
      now: () => FIXED_NOW,
    });
    for (let i = 1; i < list.length; i += 1) {
      expect(list[i] >= list[i - 1]).toBe(true);
    }
  });

  const uniqueVersions: UuidVersion[] = ['v1', 'v4', 'v6', 'v7'];

  for (const version of uniqueVersions) {
    it(`${version} 批量 1000 条不重复`, () => {
      const list = generateUuids({
        version,
        count: 1000,
        namespace: UUID_NAMESPACES.DNS,
        name: 'batch',
        now: () => FIXED_NOW,
      });
      expect(list).toHaveLength(1000);
      expect(new Set(list).size).toBe(1000);
    });
  }

  it('v3 / v5 批量同名结果必然重复，且等于单条函数结果', () => {
    const namespace = UUID_NAMESPACES.DNS;
    const name = 'same-name';

    const v3List = generateUuids({ version: 'v3', count: 5, namespace, name });
    expect(v3List).toHaveLength(5);
    expect(new Set(v3List).size).toBe(1);
    expect(v3List[0]).toBe(uuidV3(namespace, name));

    const v5List = generateUuids({ version: 'v5', count: 5, namespace, name });
    expect(v5List).toHaveLength(5);
    expect(new Set(v5List).size).toBe(1);
    expect(v5List[0]).toBe(uuidV5(namespace, name));
  });
});
