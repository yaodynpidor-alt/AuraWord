#pragma once
// Minimal ZIP reader/writer with self-contained DEFLATE (inflate for reading
// Word-produced files; LZ77 + fixed-Huffman deflate for writing).

#include <cstdint>
#include <string>
#include <utility>
#include <vector>

namespace aw::zip {

struct ZipError {
    std::string message;
};

uint32_t crc32(const uint8_t* data, size_t len);
std::vector<uint8_t> deflate(const uint8_t* data, size_t len);
// Returns false and sets err on failure.
bool inflate(const uint8_t* data, size_t len, std::vector<uint8_t>& out, std::string& err);

// entries: (name, bytes). Returns ZIP archive bytes. Entry names are used
// as-is for writing (caller controls them); reading sanitizes on demand.
std::vector<uint8_t> zip_write(const std::vector<std::pair<std::string, std::vector<uint8_t>>>& entries);

// Returns false and sets err on failure.
bool unzip(const uint8_t* data, size_t len,
           std::vector<std::pair<std::string, std::vector<uint8_t>>>& out,
           std::string& err);

// Guard against zip-slip: true if name is a safe relative package path.
bool is_safe_entry_name(const std::string& name);

} // namespace aw::zip
