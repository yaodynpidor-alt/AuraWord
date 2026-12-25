//! Minimal ZIP reader/writer with a self-contained DEFLATE implementation.
//!
//! Reader supports stored and deflated entries (the forms Word/LibreOffice
//! produce). Writer emits deflated entries using fixed-Huffman LZ77.

use std::collections::HashMap;
use std::fmt;

#[derive(Debug)]
pub enum ZipError {
    BadSignature(&'static str),
    Truncated,
    UnsupportedMethod(u16),
    Invalid(String),
    CrcMismatch(String),
}

impl fmt::Display for ZipError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            ZipError::BadSignature(s) => write!(f, "bad zip signature: {}", s),
            ZipError::Truncated => write!(f, "zip data truncated"),
            ZipError::UnsupportedMethod(m) => write!(f, "unsupported compression method {}", m),
            ZipError::Invalid(m) => write!(f, "invalid zip: {}", m),
            ZipError::CrcMismatch(n) => write!(f, "crc mismatch in {}", n),
        }
    }
}

impl std::error::Error for ZipError {}

fn u16le(d: &[u8], off: usize) -> Result<u16, ZipError> {
    if off + 2 > d.len() {
        return Err(ZipError::Truncated);
    }
    Ok(u16::from_le_bytes([d[off], d[off + 1]]))
}

fn u32le(d: &[u8], off: usize) -> Result<u32, ZipError> {
    if off + 4 > d.len() {
        return Err(ZipError::Truncated);
    }
    Ok(u32::from_le_bytes([
        d[off],
        d[off + 1],
        d[off + 2],
        d[off + 3],
    ]))
}

/// CRC-32 (IEEE) table-driven.
pub fn crc32(data: &[u8]) -> u32 {
    let mut table = [0u32; 256];
    for i in 0..256 {
        let mut c = i as u32;
        for _ in 0..8 {
            c = if c & 1 != 0 {
                0xEDB88320 ^ (c >> 1)
            } else {
                c >> 1
            };
        }
        table[i] = c;
    }
    let mut crc = 0xFFFF_FFFFu32;
    for &b in data {
        crc = table[((crc ^ b as u32) & 0xFF) as usize] ^ (crc >> 8);
    }
    crc ^ 0xFFFF_FFFF
}

struct CentralEntry {
    name: String,
    method: u16,
    crc: u32,
    comp_size: usize,
    uncomp_size: usize,
    local_offset: usize,
}

/// Read all entries from a ZIP archive (in central-directory order).
pub fn unzip(data: &[u8]) -> Result<Vec<(String, Vec<u8>)>, ZipError> {
    if data.len() < 22 {
        return Err(ZipError::Truncated);
    }
    // Find End Of Central Directory (search last 64K for PK\x05\x06).
    let search_from = data.len().saturating_sub(65557).max(0);
    let mut eocd = None;
    let mut i = data.len() - 22;
    loop {
        if &data[i..i + 4] == b"PK\x05\x06" {
            eocd = Some(i);
            break;
        }
        if i == search_from {
            break;
        }
        i -= 1;
    }
    let eocd = eocd.ok_or(ZipError::BadSignature("no EOCD"))?;
    let total = u16le(data, eocd + 10)? as usize;
    let cd_offset = u32le(data, eocd + 16)? as usize;

    let mut entries: Vec<CentralEntry> = Vec::new();
    let mut p = cd_offset;
    for _ in 0..total {
        if u32le(data, p)? != 0x0201_4B50 {
            return Err(ZipError::BadSignature("central directory"));
        }
        let method = u16le(data, p + 10)?;
        let crc = u32le(data, p + 16)?;
        let comp_size = u32le(data, p + 20)? as usize;
        let uncomp_size = u32le(data, p + 24)? as usize;
        let name_len = u16le(data, p + 28)? as usize;
        let extra_len = u16le(data, p + 30)? as usize;
        let comment_len = u16le(data, p + 32)? as usize;
        let local_offset = u32le(data, p + 42)? as usize;
        if p + 46 + name_len > data.len() {
            return Err(ZipError::Truncated);
        }
        let name = String::from_utf8_lossy(&data[p + 46..p + 46 + name_len]).to_string();
        entries.push(CentralEntry {
            name,
            method,
            crc,
            comp_size,
            uncomp_size,
            local_offset,
        });
        p += 46 + name_len + extra_len + comment_len;
    }

    let mut out = Vec::with_capacity(entries.len());
    for e in entries {
        let lp = e.local_offset;
        if u32le(data, lp)? != 0x0403_4B50 {
            return Err(ZipError::BadSignature("local header"));
        }
        let nlen = u16le(data, lp + 26)? as usize;
        let elen = u16le(data, lp + 28)? as usize;
        let start = lp + 30 + nlen + elen;
        let end = start + e.comp_size;
        if end > data.len() {
            return Err(ZipError::Truncated);
        }
        let raw = &data[start..end];
        let bytes = match e.method {
            0 => raw.to_vec(),
            8 => inflate(raw).map_err(|m| ZipError::Invalid(m))?,
            m => return Err(ZipError::UnsupportedMethod(m)),
        };
        if bytes.len() != e.uncomp_size {
            return Err(ZipError::Invalid(format!(
                "size mismatch for {}: {} vs {}",
                e.name,
                bytes.len(),
                e.uncomp_size
            )));
        }
        if crc32(&bytes) != e.crc {
            return Err(ZipError::CrcMismatch(e.name.clone()));
        }
        out.push((e.name, bytes));
    }
    Ok(out)
}

/// Write a ZIP archive with deflated entries.
pub fn zip(entries: &[(String, Vec<u8>)]) -> Vec<u8> {
    let mut out: Vec<u8> = Vec::new();
    struct Meta {
        name: Vec<u8>,
        crc: u32,
        comp: usize,
        uncomp: usize,
        offset: usize,
    }
    let mut metas: Vec<Meta> = Vec::new();
    for (name, data) in entries {
        let offset = out.len();
        let crc = crc32(data);
        let comp = deflate(data);
        let nb = name.as_bytes();
        // Local file header
        out.extend_from_slice(&0x0403_4B50u32.to_le_bytes());
        out.extend_from_slice(&20u16.to_le_bytes()); // version needed (deflate)
        out.extend_from_slice(&0x0800u16.to_le_bytes()); // UTF-8 flag
        out.extend_from_slice(&8u16.to_le_bytes()); // method = deflate
        out.extend_from_slice(&0u16.to_le_bytes()); // time
        out.extend_from_slice(&0u16.to_le_bytes()); // date
        out.extend_from_slice(&crc.to_le_bytes());
        out.extend_from_slice(&(comp.len() as u32).to_le_bytes());
        out.extend_from_slice(&(data.len() as u32).to_le_bytes());
        out.extend_from_slice(&(nb.len() as u16).to_le_bytes());
        out.extend_from_slice(&0u16.to_le_bytes()); // extra len
        out.extend_from_slice(nb);
        out.extend_from_slice(&comp);
        metas.push(Meta {
            name: nb.to_vec(),
            crc,
            comp: comp.len(),
            uncomp: data.len(),
            offset,
        });
    }
    let cd_start = out.len();
    for m in &metas {
        out.extend_from_slice(&0x0201_4B50u32.to_le_bytes());
        out.extend_from_slice(&20u16.to_le_bytes()); // version made by
        out.extend_from_slice(&20u16.to_le_bytes()); // version needed
        out.extend_from_slice(&0x0800u16.to_le_bytes()); // flags
        out.extend_from_slice(&8u16.to_le_bytes()); // method
        out.extend_from_slice(&0u16.to_le_bytes());
        out.extend_from_slice(&0u16.to_le_bytes());
        out.extend_from_slice(&m.crc.to_le_bytes());
        out.extend_from_slice(&(m.comp as u32).to_le_bytes());
        out.extend_from_slice(&(m.uncomp as u32).to_le_bytes());
        out.extend_from_slice(&(m.name.len() as u16).to_le_bytes());
        out.extend_from_slice(&0u16.to_le_bytes()); // extra
        out.extend_from_slice(&0u16.to_le_bytes()); // comment
        out.extend_from_slice(&0u16.to_le_bytes()); // disk
        out.extend_from_slice(&0u16.to_le_bytes()); // internal attrs
        out.extend_from_slice(&0u32.to_le_bytes()); // external attrs
        out.extend_from_slice(&(m.offset as u32).to_le_bytes());
        out.extend_from_slice(&m.name);
    }
    let cd_size = out.len() - cd_start;
    out.extend_from_slice(&0x0605_4B50u32.to_le_bytes());
    out.extend_from_slice(&0u16.to_le_bytes());
    out.extend_from_slice(&0u16.to_le_bytes());
    out.extend_from_slice(&(metas.len() as u16).to_le_bytes());
    out.extend_from_slice(&(metas.len() as u16).to_le_bytes());
    out.extend_from_slice(&(cd_size as u32).to_le_bytes());
    out.extend_from_slice(&(cd_start as u32).to_le_bytes());
    out.extend_from_slice(&0u16.to_le_bytes());
    out
}

// ---------------------------------------------------------------------------
// DEFLATE compressor (fixed Huffman + LZ77)
// ---------------------------------------------------------------------------

struct BitWriter {
    out: Vec<u8>,
    acc: u32,
    nbits: u32,
}

impl BitWriter {
    fn new() -> BitWriter {
        BitWriter {
            out: Vec::new(),
            acc: 0,
            nbits: 0,
        }
    }
    fn bits(&mut self, value: u32, count: u32) {
        self.acc |= value << self.nbits;
        self.nbits += count;
        while self.nbits >= 8 {
            self.out.push((self.acc & 0xFF) as u8);
            self.acc >>= 8;
            self.nbits -= 8;
        }
    }
    fn huff(&mut self, code: u32, len: u32) {
        // Huffman codes are emitted MSB-first: reverse bits.
        let mut rev = 0u32;
        for i in 0..len {
            if code & (1 << (len - 1 - i)) != 0 {
                rev |= 1 << i;
            }
        }
        self.bits(rev, len);
    }
    fn finish(mut self) -> Vec<u8> {
        if self.nbits > 0 {
            self.out.push((self.acc & 0xFF) as u8);
        }
        self.out
    }
}

const LEN_BASE: [u16; 29] = [
    3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131,
    163, 195, 227, 258,
];
const LEN_EXTRA: [u32; 29] = [
    0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0,
];
const DIST_BASE: [u16; 30] = [
    1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537,
    2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577,
];
const DIST_EXTRA: [u32; 30] = [
    0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13,
    13,
];

fn fixed_lit_code(sym: usize) -> (u32, u32) {
    // Fixed Huffman literal/length codes.
    match sym {
        0..=143 => (0x30 + sym as u32, 8),
        144..=255 => (0x190 + (sym as u32 - 144), 9),
        256..=279 => (sym as u32 - 256, 7),
        _ => (0xC0 + (sym as u32 - 280), 8),
    }
}

pub fn deflate(data: &[u8]) -> Vec<u8> {
    let mut bw = BitWriter::new();
    bw.bits(1, 1); // BFINAL
    bw.bits(1, 2); // BTYPE = fixed Huffman (01, LSB first -> bits value 01)
    // LZ77 greedy with hash of 3-byte sequences.
    let mut table: HashMap<u32, usize> = HashMap::new();
    let mut i = 0usize;
    while i < data.len() {
        let mut best_len = 0usize;
        let mut best_dist = 0usize;
        if i + 3 <= data.len() {
            let key = u32::from_le_bytes([data[i], data[i + 1], data[i + 2], 0]);
            if let Some(&prev) = table.get(&key) {
                let dist = i - prev;
                if dist <= 32768 {
                    let maxlen = (data.len() - i).min(258);
                    let mut l = 0;
                    while l < maxlen && data[prev + l] == data[i + l] {
                        l += 1;
                    }
                    if l >= 3 {
                        best_len = l;
                        best_dist = dist;
                    }
                }
            }
        }
        if best_len >= 3 {
            // length symbol
            let mut sym = 28usize;
            for s in 0..29 {
                if (best_len as u16) < LEN_BASE[s] + (1u16 << LEN_EXTRA[s]) {
                    sym = s;
                    break;
                }
            }
            let (code, clen) = fixed_lit_code(257 + sym);
            bw.huff(code, clen);
            if LEN_EXTRA[sym] > 0 {
                bw.bits(
                    (best_len as u16 - LEN_BASE[sym]) as u32,
                    LEN_EXTRA[sym],
                );
            }
            // distance symbol
            let mut dsym = 29usize;
            for s in 0..30 {
                if (best_dist as u16) < DIST_BASE[s] + (1u16 << DIST_EXTRA[s]) {
                    dsym = s;
                    break;
                }
            }
            bw.huff(dsym as u32, 5);
            if DIST_EXTRA[dsym] > 0 {
                bw.bits(
                    (best_dist as u16 - DIST_BASE[dsym]) as u32,
                    DIST_EXTRA[dsym],
                );
            }
            // register positions consumed
            let mut j = i;
            while j < i + best_len && j + 3 <= data.len() {
                let key = u32::from_le_bytes([data[j], data[j + 1], data[j + 2], 0]);
                table.insert(key, j);
                j += 1;
            }
            i += best_len;
        } else {
            let (code, clen) = fixed_lit_code(data[i] as usize);
            bw.huff(code, clen);
            if i + 3 <= data.len() {
                let key = u32::from_le_bytes([data[i], data[i + 1], data[i + 2], 0]);
                table.insert(key, i);
            }
            i += 1;
        }
    }
    bw.huff(0, 7); // end of block (256)
    bw.finish()
}

// ---------------------------------------------------------------------------
// DEFLATE decompressor (inflate)
// ---------------------------------------------------------------------------

struct BitReader<'a> {
    data: &'a [u8],
    pos: usize,
    acc: u32,
    nbits: u32,
}

impl<'a> BitReader<'a> {
    fn new(data: &'a [u8]) -> BitReader<'a> {
        BitReader {
            data,
            pos: 0,
            acc: 0,
            nbits: 0,
        }
    }
    fn bits(&mut self, count: u32) -> Result<u32, String> {
        while self.nbits < count {
            if self.pos >= self.data.len() {
                return Err("inflate: unexpected end of input".to_string());
            }
            self.acc |= (self.data[self.pos] as u32) << self.nbits;
            self.pos += 1;
            self.nbits += 8;
        }
        let v = self.acc & ((1u32 << count) - 1);
        self.acc >>= count;
        self.nbits -= count;
        Ok(v)
    }
    fn align_byte(&mut self) {
        let consumed = self.nbits % 8;
        if consumed > 0 {
            self.acc >>= consumed;
            self.nbits -= consumed;
        }
    }
}

struct Huffman {
    // (code, len) per symbol; decode by walking bits.
    codes: Vec<(u32, u32)>,
    max_len: u32,
}

impl Huffman {
    fn new(lengths: &[u8]) -> Huffman {
        let max_len = *lengths.iter().max().unwrap_or(&0) as u32;
        let mut bl_count = vec![0u32; (max_len + 1) as usize];
        for &l in lengths {
            if l > 0 {
                bl_count[l as usize] += 1;
            }
        }
        let mut next_code = vec![0u32; (max_len + 1) as usize];
        let mut code = 0u32;
        for bits in 1..=max_len as usize {
            code = (code + bl_count[bits - 1]) << 1;
            next_code[bits] = code;
        }
        let mut codes = vec![(0u32, 0u32); lengths.len()];
        for (sym, &l) in lengths.iter().enumerate() {
            if l > 0 {
                codes[sym] = (next_code[l as usize], l as u32);
                next_code[l as usize] += 1;
            }
        }
        Huffman { codes, max_len }
    }
    fn decode(&self, br: &mut BitReader) -> Result<usize, String> {
        let mut code: u32 = 0;
        for len in 1..=self.max_len {
            code = (code << 1) | br.bits(1)?;
            for (sym, &(c, l)) in self.codes.iter().enumerate() {
                if l == len && c == code {
                    return Ok(sym);
                }
            }
        }
        Err("inflate: invalid huffman code".to_string())
    }
}

pub fn inflate(data: &[u8]) -> Result<Vec<u8>, String> {
    let mut br = BitReader::new(data);
    let mut out: Vec<u8> = Vec::new();
    loop {
        let bfinal = br.bits(1)?;
        let btype = br.bits(2)?;
        match btype {
            0 => {
                br.align_byte();
                // LEN / NLEN u16 LE.
                let len_lo = br.bits(8)? as u16;
                let len_hi = br.bits(8)? as u16;
                let len = (len_hi << 8) | len_lo;
                let _nlen_lo = br.bits(8)?;
                let _nlen_hi = br.bits(8)?;
                for _ in 0..len {
                    out.push(br.bits(8)? as u8);
                }
            }
            1 => {
                let mut lit_lengths = [0u8; 288];
                for i in 0..144 {
                    lit_lengths[i] = 8;
                }
                for i in 144..256 {
                    lit_lengths[i] = 9;
                }
                for i in 256..280 {
                    lit_lengths[i] = 7;
                }
                for i in 280..288 {
                    lit_lengths[i] = 8;
                }
                let dist_lengths = [5u8; 30];
                inflate_block(
                    &mut br,
                    &mut out,
                    &Huffman::new(&lit_lengths),
                    &Huffman::new(&dist_lengths),
                )?;
            }
            2 => {
                let hlit = br.bits(5)? as usize + 257;
                let hdist = br.bits(5)? as usize + 1;
                let hclen = br.bits(4)? as usize + 4;
                const ORDER: [usize; 19] = [
                    16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15,
                ];
                let mut code_lengths = [0u8; 19];
                for i in 0..hclen {
                    code_lengths[ORDER[i]] = br.bits(3)? as u8;
                }
                let code_huff = Huffman::new(&code_lengths);
                let mut lengths: Vec<u8> = Vec::with_capacity(hlit + hdist);
                while lengths.len() < hlit + hdist {
                    let sym = code_huff.decode(&mut br)?;
                    match sym {
                        0..=15 => lengths.push(sym as u8),
                        16 => {
                            let prev = *lengths
                                .last()
                                .ok_or("inflate: repeat with no previous")?;
                            let rep = 3 + br.bits(2)? as usize;
                            for _ in 0..rep {
                                lengths.push(prev);
                            }
                        }
                        17 => {
                            let rep = 3 + br.bits(3)? as usize;
                            for _ in 0..rep {
                                lengths.push(0);
                            }
                        }
                        18 => {
                            let rep = 11 + br.bits(7)? as usize;
                            for _ in 0..rep {
                                lengths.push(0);
                            }
                        }
                        _ => return Err("inflate: bad length symbol".to_string()),
                    }
                }
                if lengths.len() < hlit + hdist {
                    return Err("inflate: truncated dynamic table".to_string());
                }
                let lit = Huffman::new(&lengths[..hlit]);
                let dist = Huffman::new(&lengths[hlit..hlit + hdist]);
                inflate_block(&mut br, &mut out, &lit, &dist)?;
            }
            _ => return Err("inflate: reserved block type".to_string()),
        }
        if bfinal == 1 {
            break;
        }
    }
    Ok(out)
}

fn inflate_block(
    br: &mut BitReader,
    out: &mut Vec<u8>,
    lit: &Huffman,
    dist: &Huffman,
) -> Result<(), String> {
    loop {
        let sym = lit.decode(br)?;
        match sym {
            0..=255 => out.push(sym as u8),
            256 => return Ok(()),
            257..=285 => {
                let idx = sym - 257;
                if idx >= 29 {
                    return Err("inflate: length symbol out of range".to_string());
                }
                let len = LEN_BASE[idx] as usize
                    + if LEN_EXTRA[idx] > 0 {
                        br.bits(LEN_EXTRA[idx])? as usize
                    } else {
                        0
                    };
                let dsym = dist.decode(br)?;
                if dsym >= 30 {
                    return Err("inflate: distance symbol out of range".to_string());
                }
                let d = DIST_BASE[dsym] as usize
                    + if DIST_EXTRA[dsym] > 0 {
                        br.bits(DIST_EXTRA[dsym])? as usize
                    } else {
                        0
                    };
                if d > out.len() {
                    return Err("inflate: distance too far back".to_string());
                }
                let start = out.len() - d;
                for i in 0..len {
                    let b = out[start + i];
                    out.push(b);
                }
            }
            _ => return Err("inflate: invalid literal/length symbol".to_string()),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn crc_known() {
        assert_eq!(crc32(b"123456789"), 0xCBF43926);
    }

    #[test]
    fn deflate_roundtrip() {
        let samples: Vec<Vec<u8>> = vec![
            b"".to_vec(),
            b"a".to_vec(),
            b"hello hello hello hello world".to_vec(),
            (0u8..=255).cycle().take(5000).collect(),
            b"<w:document xmlns:w=\"http://schemas.openxmlformats.org/wordprocessingml/2006/main\"><w:body><w:p><w:r><w:t>Test</w:t></w:r></w:p></w:body></w:document>".repeat(4),
        ];
        for s in samples {
            let c = deflate(&s);
            let back = inflate(&c).unwrap();
            assert_eq!(back, s);
        }
    }

    #[test]
    fn zip_roundtrip() {
        let entries = vec![
            (
                "[Content_Types].xml".to_string(),
                b"<Types/>".to_vec(),
            ),
            (
                "word/document.xml".to_string(),
                b"<w:document>hello hello hello</w:document>".to_vec(),
            ),
            ("word/media/image1.png".to_string(), vec![7u8; 9999]),
        ];
        let bytes = zip(&entries);
        let back = unzip(&bytes).unwrap();
        assert_eq!(back.len(), entries.len());
        for (a, b) in entries.iter().zip(back.iter()) {
            assert_eq!(a, b);
        }
    }
}
