#pragma once
// Small XML DOM parser/serializer for Office Open XML parts.
// Handles prologs, comments, CDATA, DOCTYPE skip, entities and numeric
// character references; namespace prefixes are kept literal ("w:p").

#include <memory>
#include <optional>
#include <string>
#include <utility>
#include <vector>

namespace aw::xml {

struct Element;

struct Node {
    bool is_element = false;
    std::string text;                          // when !is_element
    std::unique_ptr<Element> element;          // owned when is_element
    Node() = default;
    Node(const Node&) = delete;
    Node& operator=(const Node&) = delete;
    Node(Node&&) noexcept = default;
    Node& operator=(Node&&) noexcept = default;
    static Node make_text(std::string t) {
        Node n; n.text = std::move(t); return n;
    }
    static Node make_element(Element&& e); // defined after Element
    const Element* as_element() const { return is_element ? element.get() : nullptr; }
    Element* as_element() { return is_element ? element.get() : nullptr; }
};

struct Element {
    std::string name;
    std::vector<std::pair<std::string, std::string>> attrs;
    std::vector<Node> children;

    Element() = default;
    explicit Element(std::string n) : name(std::move(n)) {}
    Element(const Element&) = delete;
    Element& operator=(const Element&) = delete;
    Element(Element&&) noexcept = default;
    Element& operator=(Element&&) noexcept = default;

    std::optional<std::string> attr(const std::string& n) const {
        for (const auto& p : attrs) if (p.first == n) return p.second;
        return std::nullopt;
    }
    void set_attr(std::string n, std::string v) {
        for (auto& p : attrs) if (p.first == n) { p.second = std::move(v); return; }
        attrs.emplace_back(std::move(n), std::move(v));
    }
    std::string local() const {
        size_t i = name.rfind(':');
        return i == std::string::npos ? name : name.substr(i + 1);
    }
    const Element* child(const std::string& local_name) const;
    std::vector<const Element*> children_named(const std::string& local_name) const;
    std::vector<const Element*> element_children() const;
    void push_child(Element&& el);
    void push_text(std::string t) {
        if (!t.empty()) children.push_back(Node::make_text(std::move(t)));
    }
    std::string text_content() const;
    std::string serialize() const;
};

inline Node Node::make_element(Element&& e) {
    Node n;
    n.is_element = true;
    n.element = std::make_unique<Element>(std::move(e));
    return n;
}

// Parse an XML document; returns false + err on failure.
bool parse(const std::string& input, Element& out, std::string& err);

std::string escape_text(const std::string& s);
std::string escape_attr(const std::string& s);
std::string decode_entities(const std::string& s);

const Element* find_descendant(const Element& el, const std::string& local);
void find_all_descendants(const Element& el, const std::string& local,
                          std::vector<const Element*>& out);

} // namespace aw::xml
