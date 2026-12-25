#pragma once
// Editing core: selection, text operations, transactions, undo/redo.
// Port of the Rust editor design. Every mutation goes through a Transaction
// of before/after paragraph snapshots, so undo is exact replay.

#include "model/document.hpp"

#include <algorithm>
#include <cstddef>
#include <functional>
#include <memory>
#include <string>
#include <utility>
#include <vector>

namespace aw {

struct Anchor {
    NodeId paragraph = 0;
    size_t offset = 0;
    bool operator==(const Anchor& o) const {
        return paragraph == o.paragraph && offset == o.offset;
    }
    bool operator<(const Anchor& o) const {
        if (paragraph != o.paragraph) return paragraph < o.paragraph;
        return offset < o.offset;
    }
};

struct Selection {
    Anchor start;
    Anchor end;
    static Selection caret(Anchor a) { return {a, a}; }
    bool is_collapsed() const { return start == end; }
    Anchor anchor() const { return start; }
};

enum class OpKind { SetParagraph, InsertParagraph, DeleteParagraph, SetTrackChanges, SetDocument };

struct Op {
    OpKind kind = OpKind::SetParagraph;
    NodeId id = 0;            // SetParagraph / InsertParagraph(after_id)
    Paragraph before;         // SetParagraph / DeleteParagraph
    Paragraph after;          // SetParagraph / InsertParagraph
    bool tc_before = false;   // SetTrackChanges
    bool tc_after = false;
    // Used by compound edits which remove a paragraph boundary. A document
    // snapshot makes undo restore the original block order, including tables.
    std::shared_ptr<Document> document_before;
    std::shared_ptr<Document> document_after;
};

struct Transaction {
    std::string label;
    std::vector<Op> ops;
};

class Editor {
public:
    Document doc;
    Selection selection;
    std::string author = "AuraWord";

    explicit Editor(Document d) : doc(std::move(d)) {
        NodeId first = 0;
        NodeId mx = 0;
        for (auto* p : doc.paragraphs()) {
            if (first == 0) first = p->id;
            mx = std::max(mx, p->id);
        }
        selection = Selection::caret({first, 0});
        next_id_ = mx + 1;
        if (next_id_ == 0) next_id_ = 1;
    }

    bool can_undo() const { return !undo_.empty(); }
    bool can_redo() const { return !redo_.empty(); }
    size_t mutation_serial() const { return mutation_serial_; }

    bool undo() {
        if (undo_.empty()) return false;
        Transaction tx = std::move(undo_.back());
        undo_.pop_back();
        for (auto it = tx.ops.rbegin(); it != tx.ops.rend(); ++it) apply_backward(*it);
        redo_.push_back(std::move(tx));
        ++mutation_serial_;
        return true;
    }
    bool redo() {
        if (redo_.empty()) return false;
        Transaction tx = std::move(redo_.back());
        redo_.pop_back();
        for (const auto& op : tx.ops) apply_forward(op);
        undo_.push_back(std::move(tx));
        ++mutation_serial_;
        return true;
    }

    void set_track_changes(bool on) {
        if (doc.track_changes == on) return;
        Op op; op.kind = OpKind::SetTrackChanges;
        op.tc_before = doc.track_changes; op.tc_after = on;
        apply_tx({"Track Changes", {op}});
    }

    // Shell services such as page setup use the same transaction boundary as
    // text edits. The complete before/after document snapshots make undo
    // restore section settings as well as body content.
    bool update_document(const std::function<void(Document&)>& mutate,
                         const std::string& label) {
        Document after = doc;
        mutate(after);
        Op op;
        op.kind = OpKind::SetDocument;
        op.document_before = std::make_shared<Document>(doc);
        op.document_after = std::make_shared<Document>(std::move(after));
        apply_tx({label, {op}});
        return true;
    }

    bool insert_text(const std::string& text) {
        if (text.empty() || !normalize_selection()) return false;
        if (!selection.is_collapsed() && !delete_selection()) return false;
        Anchor a = selection.start;
        const Paragraph* pp = doc.paragraph(a.paragraph);
        if (!pp) return false;
        Paragraph before = *pp;
        if (a.offset > before.char_len()) return false;
        CharProps props = props_at_caret(before, a.offset);
        if (has_typing_props) props = typing_props;
        Paragraph after = before;
        insert_into_paragraph(after, a.offset, text, props);
        if (doc.track_changes) {
            after.revision = Revision{author, "", true};
        }
        size_t caret_off = a.offset + utf8_len(text);
        Op op; op.kind = OpKind::SetParagraph; op.id = before.id;
        op.before = before; op.after = after;
        apply_tx({"Insert text", {op}});
        selection = Selection::caret({a.paragraph, caret_off});
        return true;
    }

    bool delete_selection() {
        if (selection.is_collapsed()) return true;
        Anchor a = selection.start, b = selection.end;
        const auto paragraphs = doc.paragraphs();
        auto index_of = [&](NodeId id) {
            for (size_t i = 0; i < paragraphs.size(); ++i)
                if (paragraphs[i]->id == id) return i;
            return paragraphs.size();
        };
        size_t paragraph_a = index_of(a.paragraph);
        size_t paragraph_b = index_of(b.paragraph);
        if (paragraph_a == paragraphs.size() || paragraph_b == paragraphs.size()) return false;
        if (paragraph_a > paragraph_b ||
            (paragraph_a == paragraph_b && a.offset > b.offset)) {
            std::swap(a, b);
            std::swap(paragraph_a, paragraph_b);
        }
        a.offset = std::min(a.offset, paragraphs[paragraph_a]->char_len());
        b.offset = std::min(b.offset, paragraphs[paragraph_b]->char_len());

        if (a.paragraph == b.paragraph) {
            const Paragraph* pp = doc.paragraph(a.paragraph);
            if (!pp) return false;
            Paragraph before = *pp;
            Paragraph after = before;
            delete_range(after, a.offset, b.offset);
            if (doc.track_changes) after.revision = Revision{author, "", false};
            Op op; op.kind = OpKind::SetParagraph; op.id = before.id;
            op.before = before; op.after = after;
            selection = Selection::caret(a);
            apply_tx({"Delete", {op}});
            return true;
        }

        // A cross-paragraph delete must remove the boundary, not merely clear
        // paragraphs. Handle the safe top-level case with one document snapshot
        // so undo restores block order exactly. Table/cell-spanning deletion is
        // deliberately rejected until its structural semantics are implemented.
        size_t body_a = doc.body.size(), body_b = doc.body.size();
        for (size_t i = 0; i < doc.body.size(); ++i) {
            if (doc.body[i].is_table) continue;
            if (doc.body[i].paragraph.id == a.paragraph) body_a = i;
            if (doc.body[i].paragraph.id == b.paragraph) body_b = i;
        }
        if (body_a == doc.body.size() || body_b == doc.body.size() || body_a > body_b)
            return false;
        for (size_t i = body_a; i <= body_b; ++i)
            if (doc.body[i].is_table) return false;

        Document after = doc;
        Paragraph first = after.body[body_a].paragraph;
        Paragraph last = after.body[body_b].paragraph;
        delete_range(first, a.offset, first.char_len());
        delete_range(last, 0, b.offset);
        const size_t boundary = first.char_len();
        first.inlines.insert(first.inlines.end(), last.inlines.begin(), last.inlines.end());
        if (doc.track_changes) first.revision = Revision{author, "", false};
        const NodeId first_id = first.id;
        after.body[body_a].paragraph = std::move(first);
        after.body.erase(after.body.begin() + static_cast<std::ptrdiff_t>(body_a + 1),
                         after.body.begin() + static_cast<std::ptrdiff_t>(body_b + 1));

        Op op;
        op.kind = OpKind::SetDocument;
        op.document_before = std::make_shared<Document>(doc);
        op.document_after = std::make_shared<Document>(std::move(after));
        selection = Selection::caret({first_id, boundary});
        apply_tx({"Delete selection", {op}});
        return true;
    }

    // Insert a real model inline (not a literal tab/newline in a text run).
    bool insert_inline(const Inline& in) {
        if (!normalize_selection()) return false;
        if (!selection.is_collapsed() && !delete_selection()) return false;
        Anchor a = selection.start;
        const Paragraph* pp = doc.paragraph(a.paragraph);
        if (!pp || a.offset > pp->char_len()) return false;
        if (in.type == Inline::Type::Text && in.text.empty()) return false;
        const Inline inserted = in;
        const size_t inserted_length = inserted.char_len();
        Paragraph before = *pp;
        Paragraph after = before;
        insert_inline_at(after, a.offset, inserted);
        if (doc.track_changes) after.revision = Revision{author, "", true};
        Op op; op.kind = OpKind::SetParagraph; op.id = before.id;
        op.before = before; op.after = after;
        apply_tx({"Insert inline", {op}});
        selection = Selection::caret({a.paragraph, a.offset + inserted_length});
        return true;
    }

    bool insert_tab() { return insert_inline(Inline::make_tab()); }
    bool insert_break() { return insert_inline(Inline::make_break()); }

    bool delete_backward() {
        if (!normalize_selection()) return false;
        if (!selection.is_collapsed()) return delete_selection();
        Anchor a = selection.start;
        const Paragraph* pp = doc.paragraph(a.paragraph);
        if (!pp || a.offset > pp->char_len()) return false;
        if (a.offset > 0) {
            selection = {{a.paragraph, a.offset - 1}, a};
            if (!delete_selection()) return false;
            selection = Selection::caret({a.paragraph, a.offset - 1});
            return true;
        }
        return merge_top_level_paragraph(true);
    }

    bool delete_forward() {
        if (!normalize_selection()) return false;
        if (!selection.is_collapsed()) return delete_selection();
        Anchor a = selection.start;
        const Paragraph* pp = doc.paragraph(a.paragraph);
        if (!pp || a.offset > pp->char_len()) return false;
        if (a.offset < pp->char_len()) {
            selection = {a, {a.paragraph, a.offset + 1}};
            if (!delete_selection()) return false;
            selection = Selection::caret(a);
            return true;
        }
        return merge_top_level_paragraph(false);
    }

    bool split_paragraph() {
        if (!normalize_selection()) return false;
        if (!selection.is_collapsed() && !delete_selection()) return false;
        Anchor a = selection.start;
        const Paragraph* pp = doc.paragraph(a.paragraph);
        if (!pp) return false;
        Paragraph before = *pp;
        auto parts = split_inlines(before, a.offset);
        Paragraph after_first = before;
        after_first.inlines = std::move(parts.first);
        Paragraph second(fresh_id());
        second.props = before.props;
        second.inlines = std::move(parts.second);
        if (doc.track_changes) second.revision = Revision{author, "", true};
        Op o1; o1.kind = OpKind::SetParagraph; o1.id = before.id;
        o1.before = before; o1.after = after_first;
        Op o2; o2.kind = OpKind::InsertParagraph; o2.id = before.id; o2.after = second;
        NodeId new_id = second.id;
        apply_tx({"New paragraph", {o1, o2}});
        selection = Selection::caret({new_id, 0});
        return true;
    }

    bool resolve_revision(NodeId paragraph, bool accept) {
        const Paragraph* pp = doc.paragraph(paragraph);
        if (!pp || !pp->revision) return true;
        Paragraph before = *pp;
        Paragraph after = before;
        after.revision.reset();
        if (before.revision->inserted && !accept) after.inlines.clear();
        Op op; op.kind = OpKind::SetParagraph; op.id = before.id;
        op.before = before; op.after = after;
        apply_tx({accept ? "Accept revision" : "Reject revision", {op}});
        return true;
    }

    bool set_char_props(const std::function<void(CharProps&)>& mutate) {
        if (!normalize_selection()) return false;
        Anchor a = selection.start, b = selection.end;
        if (selection.is_collapsed()) {
            // Word semantics: formatting a caret applies to the next typed text.
            CharProps props;
            if (const Paragraph* p = doc.paragraph(a.paragraph))
                props = props_at_caret(*p, a.offset);
            mutate(props);
            typing_props = props;
            has_typing_props = true;
            return true;
        }
        auto paras = doc.paragraphs();
        std::vector<const Paragraph*> targets;
        bool started = false;
        for (auto* p : paras) {
            if (p->id == a.paragraph) started = true;
            if (started) targets.push_back(p);
            if (p->id == b.paragraph) break;
        }
        std::vector<Op> ops;
        for (auto* p : targets) {
            Paragraph before = *p;
            Paragraph after = before;
            if (!map_range(after, before, a, b, mutate)) continue;
            Op op; op.kind = OpKind::SetParagraph; op.id = before.id;
            op.before = before; op.after = after;
            ops.push_back(std::move(op));
        }
        // A command which does not change any character property must not
        // create an undo entry or advance the mutation serial.
        if (!ops.empty()) apply_tx({"Format", std::move(ops)});
        return true;
    }

    bool set_para_props(const std::function<void(ParaProps&)>& mutate) {
        if (!normalize_selection()) return false;
        Anchor a = selection.start, b = selection.end;
        auto paras = doc.paragraphs();
        std::vector<Op> ops;
        bool started = false;
        for (auto* p : paras) {
            if (p->id == a.paragraph) started = true;
            if (started) {
                Paragraph before = *p;
                Paragraph after = before;
                const ParaProps old_props = after.props;
                mutate(after.props);
                if (after.props == old_props) {
                    if (p->id == b.paragraph) break;
                    continue;
                }
                Op op; op.kind = OpKind::SetParagraph; op.id = before.id;
                op.before = before; op.after = after;
                ops.push_back(std::move(op));
            }
            if (p->id == b.paragraph) break;
        }
        if (!ops.empty()) apply_tx({"Paragraph format", std::move(ops)});
        return true;
    }

    void set_caret(Anchor a) { selection = Selection::caret(a); }

    void select_paragraph(NodeId id) {
        if (const Paragraph* p = doc.paragraph(id)) {
            selection = {{id, 0}, {id, p->char_len()}};
        }
    }

    std::string selected_text() const {
        const auto paragraphs = doc.paragraphs();
        auto index_of = [&](NodeId id) {
            for (size_t i = 0; i < paragraphs.size(); ++i)
                if (paragraphs[i]->id == id) return i;
            return paragraphs.size();
        };
        size_t first = index_of(selection.start.paragraph);
        size_t last = index_of(selection.end.paragraph);
        if (first == paragraphs.size() || last == paragraphs.size()) return {};
        Anchor a = selection.start, b = selection.end;
        if (first > last || (first == last && a.offset > b.offset)) {
            std::swap(first, last);
            std::swap(a, b);
        }
        std::string out;
        for (size_t index = first; index <= last; ++index) {
            const Paragraph& paragraph = *paragraphs[index];
            std::string text;
            for (const auto& in : paragraph.inlines) text += inline_edit_text(in);
            const auto chars = utf8_chars(text);
            size_t from = index == first ? a.offset : 0;
            size_t to = index == last ? b.offset : chars.size();
            from = std::min(from, chars.size());
            to = std::min(to, chars.size());
            for (size_t i = from; i < to; ++i) out += chars[i];
            if (index < last) out.push_back('\n');
        }
        return out;
    }

    static size_t utf8_len(const std::string& s) {
        size_t n = 0;
        for (unsigned char c : s) if ((c & 0xC0) != 0x80) ++n;
        return n;
    }
    static std::vector<std::string> utf8_chars(const std::string& s) {
        std::vector<std::string> out;
        for (size_t i = 0; i < s.size();) {
            unsigned char c = (unsigned char)s[i];
            size_t len = (c < 0x80) ? 1 : (c < 0xE0) ? 2 : (c < 0xF0) ? 3 : 4;
            if (i + len > s.size()) len = s.size() - i;
            out.push_back(s.substr(i, len));
            i += len;
        }
        return out;
    }

private:
    std::vector<Transaction> undo_, redo_;
    size_t mutation_serial_ = 0;
    NodeId next_id_ = 1;
    CharProps typing_props{};
    bool has_typing_props = false;

    bool normalize_selection() {
        const auto paragraphs = doc.paragraphs();
        auto index_of = [&](NodeId id) {
            for (size_t i = 0; i < paragraphs.size(); ++i)
                if (paragraphs[i]->id == id) return i;
            return paragraphs.size();
        };
        Anchor a = selection.start;
        Anchor b = selection.end;
        size_t ai = index_of(a.paragraph);
        size_t bi = index_of(b.paragraph);
        if (ai == paragraphs.size() || bi == paragraphs.size()) return false;
        if (ai > bi || (ai == bi && a.offset > b.offset)) {
            std::swap(a, b);
            std::swap(ai, bi);
        }
        a.offset = std::min(a.offset, paragraphs[ai]->char_len());
        b.offset = std::min(b.offset, paragraphs[bi]->char_len());
        selection = Selection{a, b};
        return true;
    }

    NodeId fresh_id() { return next_id_++; }

    bool merge_top_level_paragraph(bool backward) {
        size_t index = doc.body.size();
        for (size_t i = 0; i < doc.body.size(); ++i) {
            if (!doc.body[i].is_table && doc.body[i].paragraph.id == selection.start.paragraph) {
                index = i;
                break;
            }
        }
        if (index == doc.body.size()) return false; // table cells are a later editing scope
        if ((backward && index == 0) || (!backward && index + 1 >= doc.body.size())) return false;
        const size_t other = backward ? index - 1 : index + 1;
        if (doc.body[other].is_table) return false;
        const NodeId current_id = doc.body[index].paragraph.id;
        const NodeId other_id = doc.body[other].paragraph.id;
        // Do not silently remove a section boundary while merging paragraphs.
        for (const auto& section : doc.sections) {
            if (section.ends_at_paragraph &&
                (*section.ends_at_paragraph == current_id || *section.ends_at_paragraph == other_id))
                return false;
        }

        Document after = doc;
        Anchor caret;
        if (backward) {
            caret = Anchor{other_id, after.body[other].paragraph.char_len()};
            auto& destination = after.body[other].paragraph;
            const auto& source = after.body[index].paragraph.inlines;
            destination.inlines.insert(destination.inlines.end(), source.begin(), source.end());
            after.body.erase(after.body.begin() + static_cast<std::ptrdiff_t>(index));
        } else {
            caret = Anchor{current_id, after.body[index].paragraph.char_len()};
            auto& destination = after.body[index].paragraph;
            const auto& source = after.body[other].paragraph.inlines;
            destination.inlines.insert(destination.inlines.end(), source.begin(), source.end());
            after.body.erase(after.body.begin() + static_cast<std::ptrdiff_t>(other));
        }
        Op op;
        op.kind = OpKind::SetDocument;
        op.document_before = std::make_shared<Document>(doc);
        op.document_after = std::make_shared<Document>(std::move(after));
        apply_tx({backward ? "Backspace paragraph" : "Delete paragraph", {op}});
        selection = Selection::caret(caret);
        return true;
    }

    void apply_tx(Transaction tx) {
        for (const auto& op : tx.ops) apply_forward(op);
        ++mutation_serial_;
        undo_.push_back(std::move(tx));
        redo_.clear();
    }
    void apply_forward(const Op& op) {
        switch (op.kind) {
            case OpKind::SetParagraph:
                if (Paragraph* p = doc.paragraph_mut(op.id)) *p = op.after;
                break;
            case OpKind::InsertParagraph:
                doc.insert_paragraph_after(op.id, op.after);
                break;
            case OpKind::DeleteParagraph:
                remove_paragraph(doc.body, op.before.id);
                break;
            case OpKind::SetTrackChanges:
                doc.track_changes = op.tc_after;
                break;
            case OpKind::SetDocument:
                if (op.document_after) doc = *op.document_after;
                break;
        }
    }
    void apply_backward(const Op& op) {
        switch (op.kind) {
            case OpKind::SetParagraph:
                if (Paragraph* p = doc.paragraph_mut(op.id)) *p = op.before;
                break;
            case OpKind::InsertParagraph:
                remove_paragraph(doc.body, op.after.id);
                break;
            case OpKind::DeleteParagraph:
                doc.body.push_back(Block::para(op.before));
                break;
            case OpKind::SetTrackChanges:
                doc.track_changes = op.tc_before;
                break;
            case OpKind::SetDocument:
                if (op.document_before) doc = *op.document_before;
                break;
        }
    }
    static void remove_paragraph(std::vector<Block>& blocks, NodeId id) {
        for (size_t i = 0; i < blocks.size(); ++i) {
            if (!blocks[i].is_table && blocks[i].paragraph.id == id) {
                blocks.erase(blocks.begin() + (long)i);
                return;
            }
        }
        for (auto& b : blocks) {
            if (!b.is_table) continue;
            for (auto& row : b.rows)
                for (auto& cell : row) {
                    for (size_t i = 0; i < cell.paragraphs.size(); ++i) {
                        if (cell.paragraphs[i].id == id) {
                            cell.paragraphs.erase(cell.paragraphs.begin() + (long)i);
                            return;
                        }
                    }
                }
        }
    }

    static CharProps props_at_caret(const Paragraph& paragraph, size_t offset) {
        CharProps result;
        bool have_text_props = false;
        size_t acc = 0;
        for (const auto& in : paragraph.inlines) {
            const size_t len = in.char_len();
            const size_t start = acc;
            const size_t end = acc + len;
            acc = end;
            if (!text_inline(in) || len == 0) continue;
            if (offset > start && offset <= end) return in.props;
            if (end <= offset) {
                result = in.props;
                have_text_props = true;
            } else if (offset == start && !have_text_props) {
                result = in.props;
                have_text_props = true;
            }
        }
        return have_text_props ? result : CharProps{};
    }

    static std::string inline_edit_text(const Inline& in) {
        if (in.type == Inline::Type::Text || in.type == Inline::Type::Hyperlink)
            return in.text;
        if (in.type == Inline::Type::Field) return in.placeholder;
        if (in.type == Inline::Type::Break) return "\n";
        if (in.type == Inline::Type::Tab) return "\t";
        if (in.is_object() || in.type == Inline::Type::FootnoteRef ||
            in.type == Inline::Type::EndnoteRef || in.type == Inline::Type::CommentMark)
            return "\xEF\xBF\xBC";
        return in.text_ref();
    }

    static bool text_inline(const Inline& in) {
        return in.type == Inline::Type::Text || in.type == Inline::Type::Hyperlink ||
               in.type == Inline::Type::Field;
    }

    static Inline with_text(const Inline& source, const std::string& value) {
        Inline out = source;
        if (out.type == Inline::Type::Field) out.placeholder = value;
        else out.text = value;
        return out;
    }

    static std::string slice(const std::string& text, size_t from, size_t to) {
        const auto chars = utf8_chars(text);
        from = std::min(from, chars.size());
        to = std::min(to, chars.size());
        if (to < from) std::swap(from, to);
        std::string out;
        for (size_t i = from; i < to; ++i) out += chars[i];
        return out;
    }

    static void insert_inline_at(Paragraph& para, size_t offset, const Inline& inserted) {
        offset = std::min(offset, para.char_len());
        std::vector<Inline> out;
        size_t acc = 0;
        bool inserted_done = false;
        for (const auto& in : para.inlines) {
            const size_t len = in.char_len();
            const size_t start = acc;
            const size_t end = acc + len;
            if (!inserted_done && offset <= start) {
                out.push_back(inserted);
                inserted_done = true;
                out.push_back(in);
            } else if (!inserted_done && offset < end && text_inline(in)) {
                const size_t local = offset - start;
                const std::string head = slice(in.text_ref(), 0, local);
                const std::string tail = slice(in.text_ref(), local, len);
                if (!head.empty()) out.push_back(with_text(in, head));
                out.push_back(inserted);
                if (!tail.empty()) out.push_back(with_text(in, tail));
                inserted_done = true;
            } else {
                out.push_back(in);
            }
            acc = end;
        }
        if (!inserted_done) out.push_back(inserted);
        para.inlines = std::move(out);
    }

    static void insert_into_paragraph(Paragraph& para, size_t offset,
                                      const std::string& text, const CharProps& props) {
        if (text.empty()) return;
        insert_inline_at(para, offset, Inline::make_text(text, props));
    }

    static void delete_range(Paragraph& para, size_t from, size_t to) {
        const size_t length = para.char_len();
        from = std::min(from, length);
        to = std::min(to, length);
        if (from > to) std::swap(from, to);
        if (from == to) return;
        std::vector<Inline> out;
        size_t acc = 0;
        for (const auto& in : para.inlines) {
            const size_t len = in.char_len();
            const size_t start = acc;
            const size_t end = acc + len;
            acc = end;
            if (end <= from || start >= to || len == 0) {
                out.push_back(in);
                continue;
            }
            if (!text_inline(in)) continue; // atomic controls/objects are deleted whole
            const size_t lo = from > start ? std::min(from - start, len) : 0;
            const size_t hi = to > start ? std::min(to - start, len) : len;
            const std::string head = slice(in.text_ref(), 0, lo);
            const std::string tail = slice(in.text_ref(), hi, len);
            if (!head.empty()) out.push_back(with_text(in, head));
            if (!tail.empty()) out.push_back(with_text(in, tail));
        }
        para.inlines = std::move(out);
    }

    static std::pair<std::vector<Inline>, std::vector<Inline>> split_inlines(
        const Paragraph& para, size_t offset) {
        Paragraph head = para;
        Paragraph tail = para;
        delete_range(head, offset, para.char_len());
        delete_range(tail, 0, offset);
        return {std::move(head.inlines), std::move(tail.inlines)};
    }

    static bool map_range(Paragraph& after, const Paragraph& before, Anchor a, Anchor b,
                          const std::function<void(CharProps&)>& mutate) {
        bool any_changed = false;
        size_t from = before.id == a.paragraph ? a.offset : 0;
        size_t to = before.id == b.paragraph ? b.offset : SIZE_MAX;
        from = std::min(from, before.char_len());
        to = std::min(to, before.char_len());
        if (from >= to) return false;
        std::vector<Inline> out;
        size_t acc = 0;
        for (const auto& in : before.inlines) {
            const size_t len = in.char_len();
            const size_t start = acc;
            const size_t end = acc + len;
            acc = end;
            if (!text_inline(in) || end <= from || start >= to || len == 0) {
                out.push_back(in);
                continue;
            }
            const size_t lo = from > start ? std::min(from - start, len) : 0;
            const size_t hi = to > start ? std::min(to - start, len) : len;
            const std::string before_text = slice(in.text_ref(), 0, lo);
            const std::string selected = slice(in.text_ref(), lo, hi);
            const std::string after_text = slice(in.text_ref(), hi, len);
            if (!before_text.empty()) out.push_back(with_text(in, before_text));
            if (!selected.empty()) {
                Inline changed_inline = with_text(in, selected);
                const CharProps old_props = changed_inline.props;
                mutate(changed_inline.props);
                if (changed_inline.props != old_props) any_changed = true;
                out.push_back(std::move(changed_inline));
            }
            if (!after_text.empty()) out.push_back(with_text(in, after_text));
        }
        after.inlines = std::move(out);
        return any_changed;
    }
};

} // namespace aw
