// Verifiable-stage harness: exercises the portable core end-to-end from the
// command line (used by `make test` and by document round-trip scenarios).
// Windows shell will use the same core; this CLI is the CI/dev entry point.

#include "model/document.hpp"
#include "editor/editor.hpp"
#include "layout/layout.hpp"
#include "ooxml/ooxml.hpp"
#include "commands/commands.hpp"

#include <cstdio>
#include <cstring>
#include <fstream>
#include <iostream>
#include <sstream>
#include <string>
#include <vector>

using namespace aw;

namespace {

bool read_file(const std::string& path, std::vector<uint8_t>& out) {
    std::ifstream f(path, std::ios::binary);
    if (!f) return false;
    out.assign(std::istreambuf_iterator<char>(f), std::istreambuf_iterator<char>());
    return true;
}

bool write_file(const std::string& path, const std::vector<uint8_t>& data) {
    std::ofstream f(path, std::ios::binary);
    if (!f) return false;
    f.write((const char*)data.data(), (std::streamsize)data.size());
    return f.good();
}

int usage() {
    std::cerr << "AuraWord core CLI\n"
              << "  new <out.docx> [title]          create blank document\n"
              << "  roundtrip <in.docx> <out.docx>  re-open + re-save verbatim parts\n"
              << "  text <in.docx>                  print extracted text\n"
              << "  layout <in.docx>                print pagination summary\n";
    return 2;
}

int cmd_new(const std::vector<std::string>& a) {
    if (a.size() < 3) return usage();
    Document doc = Document::blank(a.size() > 3 ? a[3] : "Document");
    // A single paragraph of body text so the file is immediately editable.
    Paragraph p(1);
    p.inlines.push_back(Inline::make_text("AuraWord document"));
    doc.body.clear();
    doc.body.push_back(Block::para(std::move(p)));
    std::vector<uint8_t> out;
    std::string err;
    if (!ooxml::write_docx(doc, out, err)) {
        std::cerr << "write failed: " << err << "\n";
        return 1;
    }
    if (!write_file(a[2], out)) {
        std::cerr << "cannot write " << a[2] << "\n";
        return 1;
    }
    std::cout << "created " << a[2] << " (" << out.size() << " bytes)\n";
    return 0;
}

int cmd_roundtrip(const std::vector<std::string>& a) {
    if (a.size() < 4) return usage();
    std::vector<uint8_t> in;
    if (!read_file(a[2], in)) { std::cerr << "cannot read " << a[2] << "\n"; return 1; }
    Document doc;
    std::string err;
    if (!ooxml::read_docx(in, doc, err)) {
        std::cerr << "read failed: " << err << "\n";
        return 1;
    }
    std::vector<uint8_t> out;
    if (!ooxml::write_docx(doc, out, err)) {
        std::cerr << "write failed: " << err << "\n";
        return 1;
    }
    if (!write_file(a[3], out)) { std::cerr << "cannot write " << a[3] << "\n"; return 1; }
    // Verify the output re-opens (real scenario check, not self-consistency claim).
    Document doc2;
    std::string err2;
    bool ok = ooxml::read_docx(out, doc2, err2);
    std::cout << "roundtrip: read parts=" << doc.preserved_parts.size()
              << " styles=" << doc.styles.size()
              << " comments=" << doc.comments.size()
              << " notes=" << doc.notes.size()
              << " | re-open " << (ok ? "OK" : "FAILED: " + err2) << "\n";
    if (!ok) return 1;
    return 0;
}

int cmd_text(const std::vector<std::string>& a) {
    if (a.size() < 3) return usage();
    std::vector<uint8_t> in;
    if (!read_file(a[2], in)) { std::cerr << "cannot read " << a[2] << "\n"; return 1; }
    Document doc;
    std::string err;
    if (!ooxml::read_docx(in, doc, err)) { std::cerr << "read failed: " << err << "\n"; return 1; }
    std::cout << doc.plain_text() << "\n";
    return 0;
}

int cmd_layout(const std::vector<std::string>& a) {
    if (a.size() < 3) return usage();
    std::vector<uint8_t> in;
    if (!read_file(a[2], in)) { std::cerr << "cannot read " << a[2] << "\n"; return 1; }
    Document doc;
    std::string err;
    if (!ooxml::read_docx(in, doc, err)) { std::cerr << "read failed: " << err << "\n"; return 1; }
    ApproxMeasurer m;
    auto res = layout_document(doc, m);
    std::cout << "pages=" << res.pages.size() << " lines=" << res.total_lines
              << " content_w=" << res.page_setup.content_width_twips() << " twips\n";
    for (auto& pg : res.pages) {
        for (auto& ln : pg.lines)
            std::cout << "  p" << pg.index << " y=" << ln.y_twips << " h=" << ln.height_twips
                      << " [" << ln.text << "]\n";
    }
    return 0;
}

} // namespace

using namespace aw;

int main(int argc, char** argv) {
    std::vector<std::string> a(argv, argv + argc);
    if (a.size() < 2) return usage();
    const std::string& cmd = a[1];
    if (cmd == "new") return cmd_new(a);
    if (cmd == "roundtrip") return cmd_roundtrip(a);
    if (cmd == "text") return cmd_text(a);
    if (cmd == "layout") return cmd_layout(a);
    std::cerr << "unknown command: " << cmd << "\n";
    return usage();
}
