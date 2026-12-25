#pragma once
// Office Open XML (DOCX) import/export. Port of the Rust ooxml design:
// importer maps WordprocessingML into the structured Document; native
// objects keep raw XML payloads; unmodeled parts are preserved verbatim.

#include "model/document.hpp"

#include <string>
#include <vector>

namespace aw::ooxml {

struct Error {
    std::string message;
    bool ok() const { return message.empty(); }
};

// DOCX bytes -> Document. On failure returns false and sets err.
bool read_docx(const std::vector<uint8_t>& data, Document& out, std::string& err);
// Document -> DOCX bytes. Always succeeds for a well-formed model;
// returns false only on internal inconsistency.
bool write_docx(const Document& doc, std::vector<uint8_t>& out, std::string& err);

// Resolve a relationship target against the source part name.
std::string resolve_target(const std::string& source_part, const std::string& target);

} // namespace aw::ooxml
