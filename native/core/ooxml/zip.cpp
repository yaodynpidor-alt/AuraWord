// ZIP reader/writer with self-contained DEFLATE (port of the Rust design).

#include "ooxml/zip.hpp"

#include <array>
#include <cstring>
#include <unordered_map>

namespace aw::zip {
namespace {

uint16_t u16le(const uint8_t* d, size_t len, size_t off, bool& ok) {
    if (off + 2 > len) { ok = false; return 0; }
    return (uint16_t)(d[off] | (d[off + 1] << 8));
}
uint32_t u32le(const uint8_t* d, size_t len, size_t off, bool& ok) {
    if (off + 4 > len) { ok = false; return 0; }
    return (uint32_t)d[off] | ((uint32_t)d[off + 1] << 8) |
           ((uint32_t)d[off + 2] << 16) | ((uint32_t)d[off + 3] << 24);
}
void put16(std::vector<uint8_t>& o, uint16_t v) {
    o.push_back((uint8_t)(v & 0xFF));
    o.push_back((uint8_t)((v >> 8) & 0xFF));
}
void put32(std::vector<uint8_t>& o, uint32_t v) {
    o.push_back((uint8_t)(v & 0xFF));
    o.push_back((uint8_t)((v >> 8) & 0xFF));
    o.push_back((uint8_t)((v >> 16) & 0xFF));
    o.push_back((uint8_t)((v >> 24) & 0xFF));
}

// ---- bit IO ---------------------------------------------------------------
struct BitWriter {
    std::vector<uint8_t> out;
    uint32_t acc = 0;
    uint32_t nbits = 0;
    void bits(uint32_t value, uint32_t count) {
        acc |= value << nbits;
        nbits += count;
        while (nbits >= 8) {
            out.push_back((uint8_t)(acc & 0xFF));
            acc >>= 8;
            nbits -= 8;
        }
    }
    void huff(uint32_t code, uint32_t len) {
        uint32_t rev = 0;
        for (uint32_t i = 0; i < len; ++i)
            if (code & (1u << (len - 1 - i))) rev |= (1u << i);
        bits(rev, len);
    }
    std::vector<uint8_t> finish() {
        if (nbits > 0) out.push_back((uint8_t)(acc & 0xFF));
        return std::move(out);
    }
};

struct BitReader {
    const uint8_t* data;
    size_t len;
    size_t pos = 0;
    uint32_t acc = 0;
    uint32_t nbits = 0;
    bool bits(uint32_t count, uint32_t& v) {
        while (nbits < count) {
            if (pos >= len) return false;
            acc |= (uint32_t)data[pos++] << nbits;
            nbits += 8;
        }
        v = acc & ((count >= 32) ? 0xFFFFFFFFu : ((1u << count) - 1));
        acc >>= count;
        nbits -= count;
        return true;
    }
    void align_byte() {
        uint32_t c = nbits % 8;
        if (c) { acc >>= c; nbits -= c; }
    }
};

struct Huffman {
    std::vector<std::pair<uint32_t, uint32_t>> codes; // (code,len) per symbol
    uint32_t max_len = 0;
    explicit Huffman(const std::vector<uint8_t>& lengths) {
        for (uint8_t l : lengths) max_len = std::max(max_len, (uint32_t)l);
        std::vector<uint32_t> bl(max_len + 1, 0);
        for (uint8_t l : lengths) if (l) bl[l]++;
        std::vector<uint32_t> next(max_len + 1, 0);
        uint32_t code = 0;
        for (uint32_t b = 1; b <= max_len; ++b) {
            code = (code + bl[b - 1]) << 1;
            next[b] = code;
        }
        codes.assign(lengths.size(), {0, 0});
        for (size_t s = 0; s < lengths.size(); ++s) {
            if (lengths[s]) {
                codes[s] = {next[lengths[s]]++, lengths[s]};
            }
        }
    }
    bool decode(BitReader& br, size_t& sym) const {
        uint32_t code = 0;
        for (uint32_t len = 1; len <= max_len; ++len) {
            uint32_t bit;
            if (!br.bits(1, bit)) return false;
            code = (code << 1) | bit;
            for (size_t s = 0; s < codes.size(); ++s)
                if (codes[s].second == len && codes[s].first == code) { sym = s; return true; }
        }
        return false;
    }
};

constexpr uint16_t LEN_BASE[29] = {3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258};
constexpr uint32_t LEN_EXTRA[29] = {0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0};
constexpr uint16_t DIST_BASE[30] = {1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577};
constexpr uint32_t DIST_EXTRA[30] = {0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13};

bool inflate_block(BitReader& br, std::vector<uint8_t>& out,
                   const Huffman& lit, const Huffman& dist, std::string& err) {
    for (;;) {
        size_t sym;
        if (!lit.decode(br, sym)) { err = "inflate: bad code"; return false; }
        if (sym < 256) {
            out.push_back((uint8_t)sym);
        } else if (sym == 256) {
            return true;
        } else {
            size_t idx = sym - 257;
            if (idx >= 29) { err = "inflate: length sym"; return false; }
            uint32_t extra = 0;
            if (LEN_EXTRA[idx] && !br.bits(LEN_EXTRA[idx], extra)) { err = "inflate: eof"; return false; }
            size_t len = (size_t)LEN_BASE[idx] + extra;
            size_t dsym;
            if (!dist.decode(br, dsym)) { err = "inflate: bad dist code"; return false; }
            if (dsym >= 30) { err = "inflate: dist sym"; return false; }
            uint32_t dextra = 0;
            if (DIST_EXTRA[dsym] && !br.bits(DIST_EXTRA[dsym], dextra)) { err = "inflate: eof"; return false; }
            size_t d = (size_t)DIST_BASE[dsym] + dextra;
            if (d > out.size()) { err = "inflate: dist too far"; return false; }
            size_t start = out.size() - d;
            for (size_t i = 0; i < len; ++i) out.push_back(out[start + i]);
        }
    }
}

std::pair<uint32_t, uint32_t> fixed_lit_code(size_t sym) {
    if (sym <= 143) return {0x30 + (uint32_t)sym, 8};
    if (sym <= 255) return {0x190 + (uint32_t)(sym - 144), 9};
    if (sym <= 279) return {(uint32_t)(sym - 256), 7};
    return {0xC0 + (uint32_t)(sym - 280), 8};
}

} // namespace

uint32_t crc32(const uint8_t* data, size_t len) {
    static uint32_t table[256];
    static bool init = false;
    if (!init) {
        for (uint32_t i = 0; i < 256; ++i) {
            uint32_t c = i;
            for (int k = 0; k < 8; ++k) c = (c & 1) ? (0xEDB88320u ^ (c >> 1)) : (c >> 1);
            table[i] = c;
        }
        init = true;
    }
    uint32_t crc = 0xFFFFFFFFu;
    for (size_t i = 0; i < len; ++i)
        crc = table[(crc ^ data[i]) & 0xFF] ^ (crc >> 8);
    return crc ^ 0xFFFFFFFFu;
}

std::vector<uint8_t> deflate(const uint8_t* data, size_t len) {
    BitWriter bw;
    bw.bits(1, 1); // BFINAL
    bw.bits(1, 2); // BTYPE fixed (01)
    std::unordered_map<uint32_t, size_t> table;
    size_t i = 0;
    auto key_at = [&](size_t p) -> uint32_t {
        return (uint32_t)data[p] | ((uint32_t)data[p + 1] << 8) | ((uint32_t)data[p + 2] << 16);
    };
    while (i < len) {
        size_t best_len = 0, best_dist = 0;
        if (i + 3 <= len) {
            auto it = table.find(key_at(i));
            if (it != table.end()) {
                size_t prev = it->second;
                size_t dist = i - prev;
                if (dist <= 32768) {
                    size_t maxlen = std::min(len - i, (size_t)258);
                    size_t l = 0;
                    while (l < maxlen && data[prev + l] == data[i + l]) ++l;
                    if (l >= 3) { best_len = l; best_dist = dist; }
                }
            }
        }
        if (best_len >= 3) {
            size_t sym = 28;
            for (size_t s = 0; s < 29; ++s)
                if (best_len < (size_t)LEN_BASE[s] + (1u << LEN_EXTRA[s])) { sym = s; break; }
            auto [code, clen] = fixed_lit_code(257 + sym);
            bw.huff(code, clen);
            if (LEN_EXTRA[sym])
                bw.bits((uint32_t)(best_len - LEN_BASE[sym]), LEN_EXTRA[sym]);
            size_t dsym = 29;
            for (size_t s = 0; s < 30; ++s)
                if (best_dist < (size_t)DIST_BASE[s] + (1u << DIST_EXTRA[s])) { dsym = s; break; }
            bw.huff((uint32_t)dsym, 5);
            if (DIST_EXTRA[dsym])
                bw.bits((uint32_t)(best_dist - DIST_BASE[dsym]), DIST_EXTRA[dsym]);
            for (size_t j = i; j < i + best_len && j + 3 <= len; ++j)
                table[key_at(j)] = j;
            i += best_len;
        } else {
            auto [code, clen] = fixed_lit_code(data[i]);
            bw.huff(code, clen);
            if (i + 3 <= len) table[key_at(i)] = i;
            ++i;
        }
    }
    bw.huff(0, 7); // end of block
    return bw.finish();
}

bool inflate(const uint8_t* data, size_t len, std::vector<uint8_t>& out, std::string& err) {
    BitReader br{data, len, 0, 0, 0};
    out.clear();
    for (;;) {
        uint32_t bfinal, btype;
        if (!br.bits(1, bfinal) || !br.bits(2, btype)) { err = "inflate: eof"; return false; }
        if (btype == 0) {
            br.align_byte();
            uint32_t lo1, hi1, lo2, hi2;
            if (!br.bits(8, lo1) || !br.bits(8, hi1) || !br.bits(8, lo2) || !br.bits(8, hi2)) {
                err = "inflate: eof stored"; return false;
            }
            uint32_t n = lo1 | (hi1 << 8);
            for (uint32_t k = 0; k < n; ++k) {
                uint32_t b;
                if (!br.bits(8, b)) { err = "inflate: eof stored data"; return false; }
                out.push_back((uint8_t)b);
            }
        } else if (btype == 1) {
            std::vector<uint8_t> lit_lengths(288);
            for (int i = 0; i < 144; ++i) lit_lengths[i] = 8;
            for (int i = 144; i < 256; ++i) lit_lengths[i] = 9;
            for (int i = 256; i < 280; ++i) lit_lengths[i] = 7;
            for (int i = 280; i < 288; ++i) lit_lengths[i] = 8;
            std::vector<uint8_t> dist_lengths(30, 5);
            Huffman lit(std::vector<uint8_t>(lit_lengths.begin(), lit_lengths.end()));
            Huffman dist(dist_lengths);
            if (!inflate_block(br, out, lit, dist, err)) return false;
        } else if (btype == 2) {
            uint32_t hlit_n, hdist_n, hclen_n;
            if (!br.bits(5, hlit_n) || !br.bits(5, hdist_n) || !br.bits(4, hclen_n)) {
                err = "inflate: eof dyn hdr"; return false;
            }
            size_t hlit = hlit_n + 257, hdist = hdist_n + 1, hclen = hclen_n + 4;
            static const size_t ORDER[19] = {16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15};
            std::vector<uint8_t> code_lengths(19, 0);
            for (size_t i = 0; i < hclen; ++i) {
                uint32_t v;
                if (!br.bits(3, v)) { err = "inflate: eof code lengths"; return false; }
                code_lengths[ORDER[i]] = (uint8_t)v;
            }
            Huffman code_huff(code_lengths);
            std::vector<uint8_t> lengths;
            while (lengths.size() < hlit + hdist) {
                size_t sym;
                if (!code_huff.decode(br, sym)) { err = "inflate: bad dyn code"; return false; }
                if (sym <= 15) {
                    lengths.push_back((uint8_t)sym);
                } else if (sym == 16) {
                    if (lengths.empty()) { err = "inflate: repeat w/o prev"; return false; }
                    uint32_t v; if (!br.bits(2, v)) { err = "inflate: eof"; return false; }
                    uint8_t prev = lengths.back();
                    for (uint32_t k = 0; k < 3 + v; ++k) lengths.push_back(prev);
                } else if (sym == 17) {
                    uint32_t v; if (!br.bits(3, v)) { err = "inflate: eof"; return false; }
                    for (uint32_t k = 0; k < 3 + v; ++k) lengths.push_back(0);
                } else if (sym == 18) {
                    uint32_t v; if (!br.bits(7, v)) { err = "inflate: eof"; return false; }
                    for (uint32_t k = 0; k < 11 + v; ++k) lengths.push_back(0);
                } else {
                    err = "inflate: bad length sym"; return false;
                }
            }
            Huffman lit(std::vector<uint8_t>(lengths.begin(), lengths.begin() + (long)hlit));
            Huffman dist(std::vector<uint8_t>(lengths.begin() + (long)hlit, lengths.begin() + (long)(hlit + hdist)));
            if (!inflate_block(br, out, lit, dist, err)) return false;
        } else {
            err = "inflate: reserved block type";
            return false;
        }
        if (bfinal == 1) break;
    }
    return true;
}

bool is_safe_entry_name(const std::string& name) {
    if (name.empty() || name[0] == '/' || name[0] == '\\') return false;
    if (name.find("://") != std::string::npos) return false;
    size_t pos = 0;
    while (pos <= name.size()) {
        size_t slash = name.find_first_of("/\\", pos);
        std::string seg = name.substr(pos, slash == std::string::npos ? std::string::npos : slash - pos);
        if (seg == "..") return false;
        if (slash == std::string::npos) break;
        pos = slash + 1;
    }
    return true;
}

bool unzip(const uint8_t* data, size_t len,
           std::vector<std::pair<std::string, std::vector<uint8_t>>>& out,
           std::string& err) {
    out.clear();
    if (len < 22) { err = "zip: truncated"; return false; }
    size_t search_from = len > 65557 ? len - 65557 : 0;
    long eocd = -1;
    for (long i = (long)len - 22; i >= (long)search_from; --i) {
        if (data[i] == 'P' && data[i + 1] == 'K' && data[i + 2] == 0x05 && data[i + 3] == 0x06) {
            eocd = i; break;
        }
        if (i == 0) break;
    }
    if (eocd < 0) { err = "zip: no EOCD"; return false; }
    bool ok = true;
    size_t total = u16le(data, len, (size_t)eocd + 10, ok);
    size_t cd_off = u32le(data, len, (size_t)eocd + 16, ok);
    if (!ok) { err = "zip: truncated"; return false; }
    struct Entry { std::string name; uint16_t method; uint32_t crc;
                   size_t comp, uncomp, local; };
    std::vector<Entry> entries;
    size_t p = cd_off;
    for (size_t e = 0; e < total; ++e) {
        if (u32le(data, len, p, ok) != 0x02014B50u || !ok) { err = "zip: bad central dir"; return false; }
        Entry en;
        en.method = u16le(data, len, p + 10, ok);
        en.crc = u32le(data, len, p + 16, ok);
        en.comp = u32le(data, len, p + 20, ok);
        en.uncomp = u32le(data, len, p + 24, ok);
        size_t nlen = u16le(data, len, p + 28, ok);
        size_t elen = u16le(data, len, p + 30, ok);
        size_t clen = u16le(data, len, p + 32, ok);
        en.local = u32le(data, len, p + 42, ok);
        if (!ok || p + 46 + nlen > len) { err = "zip: truncated entry"; return false; }
        en.name.assign((const char*)data + p + 46, nlen);
        entries.push_back(std::move(en));
        p += 46 + nlen + elen + clen;
    }
    for (const auto& en : entries) {
        if (u32le(data, len, en.local, ok) != 0x04034B50u || !ok) { err = "zip: bad local header"; return false; }
        size_t nlen = u16le(data, len, en.local + 26, ok);
        size_t elen = u16le(data, len, en.local + 28, ok);
        size_t start = en.local + 30 + nlen + elen;
        if (!ok || start + en.comp > len) { err = "zip: truncated data"; return false; }
        std::vector<uint8_t> bytes;
        if (en.method == 0) {
            bytes.assign(data + start, data + start + en.comp);
        } else if (en.method == 8) {
            if (!inflate(data + start, en.comp, bytes, err)) return false;
        } else {
            err = "zip: unsupported method " + std::to_string(en.method);
            return false;
        }
        if (bytes.size() != en.uncomp) { err = "zip: size mismatch " + en.name; return false; }
        if (crc32(bytes.data(), bytes.size()) != en.crc) {
            err = "zip: crc mismatch " + en.name; return false;
        }
        out.emplace_back(en.name, std::move(bytes));
    }
    return true;
}

std::vector<uint8_t> zip_write(
    const std::vector<std::pair<std::string, std::vector<uint8_t>>>& entries) {
    std::vector<uint8_t> out;
    struct Meta { std::string name; uint32_t crc; size_t comp, uncomp, offset; };
    std::vector<Meta> metas;
    for (const auto& [name, bytes] : entries) {
        size_t offset = out.size();
        uint32_t crc = crc32(bytes.data(), bytes.size());
        std::vector<uint8_t> comp = deflate(bytes.data(), bytes.size());
        put32(out, 0x04034B50u);
        put16(out, 20);          // version needed
        put16(out, 0x0800);      // UTF-8 flag
        put16(out, 8);           // method deflate
        put16(out, 0); put16(out, 0);
        put32(out, crc);
        put32(out, (uint32_t)comp.size());
        put32(out, (uint32_t)bytes.size());
        put16(out, (uint16_t)name.size());
        put16(out, 0);
        out.insert(out.end(), name.begin(), name.end());
        out.insert(out.end(), comp.begin(), comp.end());
        metas.push_back({name, crc, comp.size(), bytes.size(), offset});
    }
    size_t cd_start = out.size();
    for (const auto& m : metas) {
        put32(out, 0x02014B50u);
        put16(out, 20); put16(out, 20);
        put16(out, 0x0800);
        put16(out, 8);
        put16(out, 0); put16(out, 0);
        put32(out, m.crc);
        put32(out, (uint32_t)m.comp);
        put32(out, (uint32_t)m.uncomp);
        put16(out, (uint16_t)m.name.size());
        put16(out, 0); put16(out, 0); put16(out, 0); put16(out, 0);
        put32(out, 0);
        put32(out, (uint32_t)m.offset);
        out.insert(out.end(), m.name.begin(), m.name.end());
    }
    size_t cd_size = out.size() - cd_start;
    put32(out, 0x06054B50u);
    put16(out, 0); put16(out, 0);
    put16(out, (uint16_t)metas.size());
    put16(out, (uint16_t)metas.size());
    put32(out, (uint32_t)cd_size);
    put32(out, (uint32_t)cd_start);
    put16(out, 0);
    return out;
}

} // namespace aw::zip
