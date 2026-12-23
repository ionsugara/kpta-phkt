export type ScanResult = { ok: true } | { ok: false; reason: string };

const MAX_INFLATED = 30 * 1024 * 1024;

const RISKY_NAMES =
  /\/(JavaScript|JS|Launch|OpenAction|AA|EmbeddedFile|EmbeddedFiles|RichMedia|XFA|SubmitForm|ImportData|GoToE|GoToR|Rendition|Encrypt|Crypt|LZWDecode|ASCII85Decode|ASCIIHexDecode)(?![A-Za-z0-9])/;

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const PNG_END = [0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82];

const startsWith = (b: Uint8Array, sig: number[], at = 0) => sig.every((v, i) => b[at + i] === v);

function latin1(b: Uint8Array): string {
  let out = '';
  for (let i = 0; i < b.length; i += 0x8000) {
    out += String.fromCharCode(...b.subarray(i, i + 0x8000));
  }
  return out;
}

async function inflate(chunk: Uint8Array, budget: number): Promise<Uint8Array> {
  const ds = new DecompressionStream('deflate');
  const writer = ds.writable.getWriter();
  writer.write(chunk).catch(() => {});
  writer.close().catch(() => {});
  const reader = ds.readable.getReader();
  const parts: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > budget) throw new Error('budget');
      parts.push(value);
    }
  } catch (e) {
    if (e instanceof Error && e.message === 'budget') throw e;
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

// nama PDF bisa disamarkan dengan #xx (misal /J#61vaScript)
const unescapeNames = (s: string) =>
  s.replace(/#([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));

async function scanPdf(bytes: Uint8Array): Promise<ScanResult> {
  if (!startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) {
    return { ok: false, reason: 'bukan file PDF yang valid' };
  }
  const text = latin1(bytes);
  if (RISKY_NAMES.test(unescapeNames(text))) {
    return { ok: false, reason: 'PDF memuat skrip, lampiran tersembunyi, atau enkripsi' };
  }

  let budget = MAX_INFLATED;
  let from = 0;
  for (;;) {
    const s = text.indexOf('stream', from);
    if (s === -1) break;
    from = s + 6;
    if (text.startsWith('endstream', s - 3)) continue;
    let begin = s + 6;
    if (text[begin] === '\r') begin++;
    if (text[begin] === '\n') begin++;
    const end = text.indexOf('endstream', begin);
    if (end === -1) break;
    from = end + 9;
    const head = text.slice(Math.max(0, s - 400), s);
    if (!/FlateDecode/.test(head)) continue;
    try {
      const out = await inflate(bytes.subarray(begin, end), budget);
      budget -= out.length;
      if (RISKY_NAMES.test(unescapeNames(latin1(out)))) {
        return { ok: false, reason: 'PDF memuat skrip, lampiran tersembunyi, atau enkripsi' };
      }
    } catch {
      return { ok: false, reason: 'struktur PDF terlalu rumit untuk diperiksa' };
    }
  }
  return { ok: true };
}

function scanPng(bytes: Uint8Array): ScanResult {
  if (!startsWith(bytes, PNG_SIG)) return { ok: false, reason: 'bukan file PNG yang valid' };
  if (!startsWith(bytes, PNG_END, bytes.length - PNG_END.length)) {
    return { ok: false, reason: 'ada data tambahan di dalam gambar' };
  }
  return { ok: true };
}

function scanJpg(bytes: Uint8Array): ScanResult {
  if (!startsWith(bytes, [0xff, 0xd8, 0xff])) return { ok: false, reason: 'bukan file JPG yang valid' };
  let end = bytes.length;
  while (end > 0 && bytes[end - 1] === 0) end--;
  if (!(bytes[end - 2] === 0xff && bytes[end - 1] === 0xd9)) {
    return { ok: false, reason: 'ada data tambahan di dalam gambar' };
  }
  return { ok: true };
}

export async function scanFile(ext: string, bytes: Uint8Array): Promise<ScanResult> {
  if (bytes.length === 0) return { ok: false, reason: 'file kosong' };
  if (ext === 'pdf') return await scanPdf(bytes);
  if (ext === 'png') return scanPng(bytes);
  if (ext === 'jpg') return scanJpg(bytes);
  return { ok: false, reason: 'format tidak didukung' };
}
