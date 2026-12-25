// XML DOM parser/serializer (port of the Rust design).

#include "ooxml/xml.hpp"

#include <cctype>

namespace aw::xml {

std::string escape_text(const std::string& s) {
    std::string out;
    out.reserve(s.size());
    for (char c : s) {
        switch (c) {
            case '&': out += "&amp;"; break;
            case '<': out += "&lt;"; break;
            case '>': out += "&gt;"; break;
            default: out.push_back(c);
        }
    }
    return out;
}

std::string escape_attr(const std::string& s) {
    std::string out;
    out.reserve(s.size());
    for (char c : s) {
        switch (c) {
            case '&': out += "&amp;"; break;
            case '<': out += "&lt;"; break;
            case '>': out += "&gt;"; break;
            case '"': out += "&quot;"; break;
            default: out.push_back(c);
        }
    }
    return out;
}

std::string decode_entities(const std::string& s) {
    if (s.find('&') == std::string::npos) return s;
    std::string out;
    out.reserve(s.size());
    for (size_t i = 0; i < s.size();) {
        char c = s[i];
        if (c != '&') { out.push_back(c); ++i; continue; }
        size_t semi = s.find(';', i);
        if (semi == std::string::npos || semi - i > 12) {
            out.push_back('&'); ++i; continue;
        }
        std::string ent = s.substr(i + 1, semi - i - 1);
        auto push_cp = [&](uint32_t cp) {
            if (cp < 0x80) out.push_back((char)cp);
            else if (cp < 0x800) {
                out.push_back((char)(0xC0 | (cp >> 6)));
                out.push_back((char)(0x80 | (cp & 0x3F)));
            } else if (cp < 0x10000) {
                out.push_back((char)(0xE0 | (cp >> 12)));
                out.push_back((char)(0x80 | ((cp >> 6) & 0x3F)));
                out.push_back((char)(0x80 | (cp & 0x3F)));
            } else {
                out.push_back((char)(0xF0 | (cp >> 18)));
                out.push_back((char)(0x80 | ((cp >> 12) & 0x3F)));
                out.push_back((char)(0x80 | ((cp >> 6) & 0x3F)));
                out.push_back((char)(0x80 | (cp & 0x3F)));
            }
        };
        bool handled = true;
        if (ent == "amp") out.push_back('&');
        else if (ent == "lt") out.push_back('<');
        else if (ent == "gt") out.push_back('>');
        else if (ent == "quot") out.push_back('"');
        else if (ent == "apos") out.push_back('\'');
        else if (ent.size() > 2 && ent[0] == '#' && (ent[1] == 'x' || ent[1] == 'X')) {
            try { push_cp((uint32_t)std::stoul(ent.substr(2), nullptr, 16)); }
            catch (...) { handled = false; }
        } else if (ent.size() > 1 && ent[0] == '#') {
            try { push_cp((uint32_t)std::stoul(ent.substr(1), nullptr, 10)); }
            catch (...) { handled = false; }
        } else handled = false;
        if (!handled) {
            out.push_back('&');
            out += ent;
            out.push_back(';');
        }
        i = semi + 1;
    }
    return out;
}

const Element* Element::child(const std::string& local_name) const {
    for (const auto& n : children)
        if (n.is_element && n.element->local() == local_name) return n.element.get();
    return nullptr;
}

std::vector<const Element*> Element::children_named(const std::string& local_name) const {
    std::vector<const Element*> out;
    for (const auto& n : children)
        if (n.is_element && n.element->local() == local_name) out.push_back(n.element.get());
    return out;
}

std::vector<const Element*> Element::element_children() const {
    std::vector<const Element*> out;
    for (const auto& n : children)
        if (n.is_element) out.push_back(n.element.get());
    return out;
}

void Element::push_child(Element&& el) {
    children.push_back(Node::make_element(std::move(el)));
}

std::string Element::text_content() const {
    std::string s;
    for (const auto& n : children) {
        if (n.is_element) s += n.element->text_content();
        else s += n.text;
    }
    return s;
}

namespace {
void write_to(const Element& el, std::string& out) {
    out.push_back('<');
    out += el.name;
    for (const auto& [n, v] : el.attrs) {
        out.push_back(' ');
        out += n;
        out += "=\"";
        out += escape_attr(v);
        out.push_back('"');
    }
    if (el.children.empty()) {
        out += "/>";
        return;
    }
    out.push_back('>');
    for (const auto& n : el.children) {
        if (n.is_element) write_to(*n.element, out);
        else out += escape_text(n.text);
    }
    out += "</";
    out += el.name;
    out.push_back('>');
}
} // namespace

std::string Element::serialize() const {
    std::string out;
    write_to(*this, out);
    return out;
}

const Element* find_descendant(const Element& el, const std::string& local) {
    for (const auto* c : el.element_children()) {
        if (c->local() == local) return c;
        if (const Element* f = find_descendant(*c, local)) return f;
    }
    return nullptr;
}

void find_all_descendants(const Element& el, const std::string& local,
                          std::vector<const Element*>& out) {
    for (const auto* c : el.element_children()) {
        if (c->local() == local) out.push_back(c);
        find_all_descendants(*c, local, out);
    }
}

namespace {

struct Parser {
    const std::string& s;
    size_t pos = 0;
    explicit Parser(const std::string& str) : s(str) {}

    std::string rest() const { return s.substr(pos); }
    bool starts(const char* pat) const {
        size_t n = std::string(pat).size();
        return pos + n <= s.size() && s.compare(pos, n, pat) == 0;
    }
    void skip_ws() {
        while (pos < s.size() && std::isspace((unsigned char)s[pos])) ++pos;
    }
    bool read_name(std::string& out) {
        size_t start = pos;
        while (pos < s.size()) {
            unsigned char c = (unsigned char)s[pos];
            if (std::isalnum(c) || c == '_' || c == '-' || c == '.' || c == ':') ++pos;
            else break;
        }
        if (pos == start) return false;
        out = s.substr(start, pos - start);
        return true;
    }
    bool parse_element(Element& out, std::string& err) {
        // assumes '<' at pos
        ++pos;
        std::string name;
        if (!read_name(name)) { err = "xml: expected name"; return false; }
        Element el(name);
        for (;;) {
            skip_ws();
            if (pos >= s.size()) { err = "xml: unterminated element <" + name + ">"; return false; }
            if (starts("/>")) { pos += 2; out = std::move(el); return true; }
            if (starts(">")) { ++pos; break; }
            std::string aname;
            if (!read_name(aname)) { err = "xml: expected attr name in <" + name + ">"; return false; }
            skip_ws();
            std::string avalue;
            if (starts("=")) {
                ++pos;
                skip_ws();
                if (pos >= s.size()) { err = "xml: attr eof"; return false; }
                char q = s[pos];
                if (q != '"' && q != '\'') { err = "xml: attr must be quoted"; return false; }
                ++pos;
                size_t end = s.find(q, pos);
                if (end == std::string::npos) { err = "xml: unterminated attr"; return false; }
                avalue = decode_entities(s.substr(pos, end - pos));
                pos = end + 1;
            }
            el.attrs.emplace_back(std::move(aname), std::move(avalue));
        }
        for (;;) {
            if (pos >= s.size()) { err = "xml: unterminated content <" + name + ">"; return false; }
            if (starts("</")) {
                pos += 2;
                std::string close;
                if (!read_name(close)) { err = "xml: bad closing tag"; return false; }
                skip_ws();
                if (!starts(">")) { err = "xml: expected > in closing"; return false; }
                ++pos;
                if (close != name) {
                    err = "xml: mismatched closing " + close + " != " + name;
                    return false;
                }
                out = std::move(el);
                return true;
            } else if (starts("<!--")) {
                size_t e = s.find("-->", pos);
                if (e == std::string::npos) { err = "xml: unterminated comment"; return false; }
                pos = e + 3;
            } else if (starts("<![CDATA[")) {
                pos += 9;
                size_t e = s.find("]]>", pos);
                if (e == std::string::npos) { err = "xml: unterminated CDATA"; return false; }
                el.push_text(s.substr(pos, e - pos));
                pos = e + 3;
            } else if (starts("<?")) {
                size_t e = s.find("?>", pos);
                if (e == std::string::npos) { err = "xml: unterminated PI"; return false; }
                pos = e + 2;
            } else if (starts("<!")) {
                size_t e = s.find('>', pos);
                if (e == std::string::npos) { err = "xml: unterminated decl"; return false; }
                pos = e + 1;
            } else if (starts("<")) {
                Element child_el;
                if (!parse_element(child_el, err)) return false;
                el.push_child(std::move(child_el));
            } else {
                size_t e = s.find('<', pos);
                if (e == std::string::npos) e = s.size();
                std::string text = decode_entities(s.substr(pos, e - pos));
                el.push_text(std::move(text));
                pos = e;
            }
        }
    }
};

} // namespace

bool parse(const std::string& input, Element& out, std::string& err) {
    Parser p(input);
    for (;;) {
        p.skip_ws();
        if (p.starts("<?")) {
            size_t e = input.find("?>", p.pos);
            if (e == std::string::npos) { err = "xml: unterminated prolog"; return false; }
            p.pos = e + 2;
        } else if (p.starts("<!--")) {
            size_t e = input.find("-->", p.pos);
            if (e == std::string::npos) { err = "xml: unterminated comment"; return false; }
            p.pos = e + 3;
        } else if (p.starts("<!")) {
            size_t e = input.find('>', p.pos);
            if (e == std::string::npos) { err = "xml: unterminated decl"; return false; }
            p.pos = e + 1;
        } else break;
    }
    return p.parse_element(out, err);
}

} // namespace aw::xml
