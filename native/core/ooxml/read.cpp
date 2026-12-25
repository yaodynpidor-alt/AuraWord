// DOCX -> Document importer (port of the Rust read.rs design).

#include "ooxml/ooxml.hpp"
#include "ooxml/xml.hpp"
#include "ooxml/zip.hpp"

#include <algorithm>
#include <map>
#include <set>
#include <utility>

namespace aw::ooxml {
namespace {

using xml::Element;
using RelMap = std::map<std::string, std::pair<std::string, std::string>>;

std::optional<std::string> val_attr(const Element& el) {
    if (auto v = el.attr("w:val")) return v;
    return el.attr("val");
}

std::string resolve_target_impl(const std::string& source_part, const std::string& target) {
    return resolve_target(source_part, target);
}

struct Ctx {
    std::map<std::string, std::vector<uint8_t>> parts;
    RelMap doc_rels;
    std::string doc_part;
    uint32_t next_para_id = 1;
    std::set<std::string> consumed;
    std::map<std::string, ChartData> chart_cache;
    std::map<std::string, DiagramData> diagram_cache;

    uint32_t fresh_id() { return next_para_id++; }
    bool part_text(const std::string& name, std::string& out) const {
        auto it = parts.find(name);
        if (it == parts.end()) return false;
        out.assign((const char*)it->second.data(), it->second.size());
        return true;
    }
    std::optional<std::string> rel_target_part(const std::string& rel_id) const {
        auto it = doc_rels.find(rel_id);
        if (it == doc_rels.end()) return std::nullopt;
        return resolve_target_impl(doc_part, it->second.second);
    }
    std::optional<std::string> find_rel_by_type(const std::string& suffix) const {
        for (const auto& [id, ty] : doc_rels)
            if (ty.first.size() >= suffix.size() &&
                ty.first.compare(ty.first.size() - suffix.size(), suffix.size(), suffix) == 0)
                return id;
        return std::nullopt;
    }
};

RelMap parse_rels(const std::map<std::string, std::vector<uint8_t>>& parts,
                  const std::string& part) {
    RelMap map;
    auto it = parts.find(part);
    if (it == parts.end()) return map;
    Element root;
    std::string err;
    if (!xml::parse(std::string((const char*)it->second.data(), it->second.size()), root, err))
        return map;
    for (const Element* rel : root.children_named("Relationship")) {
        auto id = rel->attr("Id"), ty = rel->attr("Type"), t = rel->attr("Target");
        if (id && ty && t) map[*id] = {*ty, *t};
    }
    return map;
}

// ---- forward decls ----
Paragraph parse_paragraph(Ctx& ctx, const Element& p_el);
std::vector<std::vector<TableCell>> parse_table_rows(Ctx& ctx, const Element& tbl);
TableProps parse_table_props(const Element& tbl);
CharProps parse_rpr(const Element& rpr);
std::vector<Block> parse_story_blocks(Ctx& ctx, const Element& root);
Section parse_section(Ctx& ctx, const Element& sect_pr, std::optional<uint32_t> ends_at);
void merge_text_inlines(std::vector<Inline>& inlines);

void parse_styles(const std::string& text, Document& doc) {
    Element root;
    std::string err;
    if (!xml::parse(text, root, err)) return;
    for (const Element* st : root.children_named("style")) {
        auto sid = st->attr("w:styleId");
        if (!sid || sid->empty()) continue;
        StyleDef def;
        def.style_id = *sid;
        if (auto t = st->attr("w:type")) def.style_type = *t;
        if (const Element* n = st->child("name"))
            if (auto v = val_attr(*n)) def.name = *v;
        if (const Element* b = st->child("basedOn"))
            if (auto v = val_attr(*b)) def.based_on = *v;
        if (const Element* n = st->child("next"))
            if (auto v = val_attr(*n)) def.next = *v;
        if (const Element* rpr = st->child("rPr")) {
            CharProps p = parse_rpr(*rpr);
            def.font = p.font; def.size_pt = p.size_pt; def.color = p.color;
            def.bold = p.bold; def.italic = p.italic;
        }
        if (const Element* ppr = st->child("pPr")) {
            if (const Element* ol = ppr->child("outlineLvl"))
                if (auto v = val_attr(*ol)) {
                    try { def.outline_level = (uint8_t)std::stoi(*v); } catch (...) {}
                }
        }
        if (st->child("hidden")) def.hidden = true;
        if (st->child("locked")) def.locked = true;
        std::string raw;
        for (const auto& n : st->children) {
            if (n.is_element) raw += n.element->serialize();
            else raw += n.text;
        }
        def.raw_body = raw;
        doc.styles[def.style_id] = def;
    }
}

void parse_comments(const std::string& text, Document& doc) {
    Element root;
    std::string err;
    if (!xml::parse(text, root, err)) return;
    for (const Element* c : root.children_named("comment")) {
        Comment com;
        if (auto id = c->attr("w:id")) {
            try { com.id = (uint32_t)std::stoul(*id); } catch (...) {}
        }
        if (auto a = c->attr("w:author")) com.author = *a;
        if (auto d = c->attr("w:date")) com.date = *d;
        std::string joined;
        bool first = true;
        for (const Element* p : c->children_named("p")) {
            if (!first) joined.push_back('\n');
            first = false;
            std::vector<const Element*> ts;
            xml::find_all_descendants(*p, "t", ts);
            for (auto* t : ts) joined += t->text_content();
        }
        com.text = joined;
        doc.comments[com.id] = com;
    }
}

bool parse_notes(Ctx& ctx, const std::string& text, NoteKind kind, Document& doc,
                 std::string& err) {
    Element root;
    if (!xml::parse(text, root, err)) return false;
    const char* item_name = kind == NoteKind::Footnote ? "footnote" : "endnote";
    for (const Element* item : root.children_named(item_name)) {
        if (auto ty = item->attr("w:type")) {
            if (*ty == "separator" || *ty == "continuationSeparator" ||
                *ty == "continuationNotice")
                continue;
        }
        Note note;
        note.kind = kind;
        if (auto id = item->attr("w:id")) {
            try { note.id = (uint32_t)std::stoul(*id); } catch (...) {}
        }
        for (const Element* child : item->element_children()) {
            if (child->local() == "p") note.body.push_back(Block::para(parse_paragraph(ctx, *child)));
            else if (child->local() == "tbl")
                note.body.push_back(Block::table(parse_table_props(*child), parse_table_rows(ctx, *child)));
        }
        doc.notes[note.id] = std::move(note);
    }
    return true;
}

std::vector<Block> parse_story_blocks(Ctx& ctx, const Element& root) {
    std::vector<Block> blocks;
    for (const Element* child : root.element_children()) {
        if (child->local() == "p") blocks.push_back(Block::para(parse_paragraph(ctx, *child)));
        else if (child->local() == "tbl")
            blocks.push_back(Block::table(parse_table_props(*child), parse_table_rows(ctx, *child)));
    }
    return blocks;
}

Section parse_section(Ctx& ctx, const Element& sect_pr, std::optional<uint32_t> ends_at) {
    Section sec;
    sec.ends_at_paragraph = ends_at;
    auto get_u32 = [](const Element& el, const char* name, uint32_t cur) -> uint32_t {
        if (auto v = el.attr(name)) {
            try { return (uint32_t)std::stoul(*v); } catch (...) { return cur; }
        }
        return cur;
    };
    if (const Element* sz = sect_pr.child("pgSz")) {
        sec.page.width_twips = get_u32(*sz, "w:w", sec.page.width_twips);
        sec.page.height_twips = get_u32(*sz, "w:h", sec.page.height_twips);
        if (auto o = sz->attr("w:orient")) sec.page.orientation = *o;
    }
    if (const Element* mar = sect_pr.child("pgMar")) {
        sec.page.margin_top_twips = get_u32(*mar, "w:top", sec.page.margin_top_twips);
        sec.page.margin_bottom_twips = get_u32(*mar, "w:bottom", sec.page.margin_bottom_twips);
        sec.page.margin_left_twips = get_u32(*mar, "w:left", sec.page.margin_left_twips);
        sec.page.margin_right_twips = get_u32(*mar, "w:right", sec.page.margin_right_twips);
        sec.page.header_distance_twips = get_u32(*mar, "w:header", sec.page.header_distance_twips);
        sec.page.footer_distance_twips = get_u32(*mar, "w:footer", sec.page.footer_distance_twips);
    }
    if (const Element* cols = sect_pr.child("cols"))
        sec.page.columns = get_u32(*cols, "w:num", 1);
    if (sect_pr.child("lnNumType")) sec.page.line_numbers = true;

    auto load_ref = [&](const char* ref_name, std::optional<std::vector<Block>>& slot) {
        const Element* chosen = nullptr;
        for (const Element* rf : sect_pr.children_named(ref_name)) {
            std::string ty = rf->attr("w:type").value_or("default");
            if (!chosen || ty == "default") chosen = rf;
            if (ty == "default") break;
        }
        if (!chosen) return;
        std::string rid = chosen->attr("r:id").value_or("");
        auto part = ctx.rel_target_part(rid);
        if (!part) return;
        std::string text;
        if (!ctx.part_text(*part, text)) return;
        Element root;
        std::string err;
        if (xml::parse(text, root, err)) {
            slot = parse_story_blocks(ctx, root);
            ctx.consumed.insert(*part);
        }
    };
    load_ref("headerReference", sec.header_story);
    load_ref("footerReference", sec.footer_story);
    return sec;
}

// ---- paragraphs/runs ----

struct FieldState {
    enum Kind { Idle, Instr, Placeholder } kind = Idle;
    std::string instr;
    std::string text;
};

void apply_ppr(ParaProps& props, const Element& ppr) {
    if (const Element* st = ppr.child("pStyle"))
        if (auto v = val_attr(*st)) props.style_id = *v;
    if (const Element* jc = ppr.child("jc")) {
        std::string v = val_attr(*jc).value_or("");
        if (v == "center") props.alignment = Alignment::Center;
        else if (v == "right") props.alignment = Alignment::Right;
        else if (v == "both" || v == "distribute") props.alignment = Alignment::Justify;
        else props.alignment = Alignment::Left;
    }
    if (const Element* sp = ppr.child("spacing")) {
        auto num = [](const Element& e, const char* n, float& dst) {
            if (auto v = e.attr(n)) {
                try { dst = std::stof(*v); } catch (...) {}
            }
        };
        float after = 0, before = 0, line = 0;
        if (sp->attr("w:after")) { num(*sp, "w:after", after); props.space_after_pt = after / 20.0f; }
        if (sp->attr("w:before")) { num(*sp, "w:before", before); props.space_before_pt = before / 20.0f; }
        if (sp->attr("w:line")) { num(*sp, "w:line", line); props.line_spacing = std::max(0.1f, line / 240.0f); }
    }
    if (ppr.child("keepNext")) props.keep_with_next = true;
}

CharProps parse_rpr(const Element& rpr) {
    CharProps p;
    auto on = [&](const char* name) -> bool {
        const Element* el = rpr.child(name);
        if (!el) return false;
        std::string v = val_attr(*el).value_or("");
        return !(v == "0" || v == "false" || v == "off");
    };
    p.bold = on("b");
    p.italic = on("i");
    if (const Element* u = rpr.child("u")) p.underline = val_attr(*u).value_or("single") != "none";
    p.strike = on("strike");
    if (const Element* sz = rpr.child("sz"))
        if (auto v = val_attr(*sz)) {
            try { p.size_pt = std::stof(*v) / 2.0f; } catch (...) {}
        }
    if (const Element* c = rpr.child("color"))
        if (auto v = val_attr(*c)) { if (*v != "auto") p.color = *v; }
    if (const Element* f = rpr.child("rFonts")) {
        if (auto v = f->attr("w:ascii")) p.font = *v;
        else if (auto v = f->attr("w:hAnsi")) p.font = *v;
    }
    if (const Element* va = rpr.child("vertAlign")) {
        std::string v = val_attr(*va).value_or("");
        if (v == "superscript") p.superscript = true;
        else if (v == "subscript") p.subscript = true;
    }
    return p;
}

Inline make_field(const std::string& instr, const std::string& placeholder) {
    std::string upper = instr;
    for (auto& c : upper) c = (char)std::toupper((unsigned char)c);
    auto starts = [&](const char* p) { return upper.rfind(p, 0) == 0; };
    if (starts("PAGE") && !starts("PAGEREF"))
        return Inline::make_field(FieldKind::Page, "", placeholder);
    if (starts("NUMPAGES"))
        return Inline::make_field(FieldKind::NumPages, "", placeholder);
    if (starts("TOC"))
        return Inline::make_field(FieldKind::TableOfContents, "", placeholder);
    if (starts("HYPERLINK")) {
        size_t q1 = instr.find('"');
        size_t q2 = q1 == std::string::npos ? q1 : instr.find('"', q1 + 1);
        std::string url = (q1 != std::string::npos && q2 != std::string::npos)
                              ? instr.substr(q1 + 1, q2 - q1 - 1) : "";
        return Inline::make_field(FieldKind::Hyperlink, url, placeholder);
    }
    return Inline::make_field(FieldKind::Custom, instr, placeholder);
}

std::optional<Inline> parse_drawing(Ctx& ctx, const Element& drawing);

void parse_run_into(Ctx& ctx, const Element& r_el,
                    const std::optional<std::string>& hyperlink_url,
                    Paragraph& para, FieldState& field) {
    CharProps props;
    const Element* rpr = r_el.child("rPr");
    if (rpr) props = parse_rpr(*rpr);
    if (hyperlink_url && !rpr) {
        props.underline = true;
        if (!props.color) props.color = "0563C1";
    }
    for (const Element* child : r_el.element_children()) {
        std::string local = child->local();
        if (local == "rPr") {
            continue;
        } else if (local == "t" || local == "delText") {
            std::string text = child->text_content();
            if (field.kind == FieldState::Instr) {
                // discarded (instruction phase)
            } else if (field.kind == FieldState::Placeholder) {
                field.text += text;
            } else if (hyperlink_url) {
                para.inlines.push_back(Inline::make_hyperlink(*hyperlink_url, text, props));
            } else {
                para.inlines.push_back(Inline::make_text(text, props));
            }
        } else if (local == "instrText") {
            if (field.kind == FieldState::Instr) field.instr += child->text_content();
        } else if (local == "fldChar") {
            std::string v = child->attr("w:fldCharType").value_or("");
            if (v == "begin") {
                field.kind = FieldState::Instr;
                field.instr.clear();
            } else if (v == "separate") {
                std::string instr = field.kind == FieldState::Instr ? field.instr : "";
                field.kind = FieldState::Placeholder;
                field.instr = instr;
                field.text.clear();
            } else if (v == "end") {
                if (field.kind == FieldState::Placeholder) {
                    std::string instr = field.instr;
                    // trim
                    size_t b = instr.find_first_not_of(" \t\r\n");
                    size_t e = instr.find_last_not_of(" \t\r\n");
                    std::string trimmed = b == std::string::npos ? "" : instr.substr(b, e - b + 1);
                    para.inlines.push_back(make_field(trimmed, field.text));
                }
                field.kind = FieldState::Idle;
                field.instr.clear();
                field.text.clear();
            }
        } else if (local == "tab") {
            if (field.kind == FieldState::Idle) para.inlines.push_back(Inline::make_tab());
        } else if (local == "br" || local == "cr") {
            if (field.kind == FieldState::Idle) para.inlines.push_back(Inline::make_break());
        } else if (local == "footnoteReference") {
            uint32_t id = 0;
            if (auto v = child->attr("w:id")) { try { id = (uint32_t)std::stoul(*v); } catch (...) {} }
            para.inlines.push_back(Inline::make_footnote_ref(id));
        } else if (local == "endnoteReference") {
            uint32_t id = 0;
            if (auto v = child->attr("w:id")) { try { id = (uint32_t)std::stoul(*v); } catch (...) {} }
            para.inlines.push_back(Inline::make_endnote_ref(id));
        } else if (local == "drawing") {
            if (auto inl = parse_drawing(ctx, *child)) para.inlines.push_back(std::move(*inl));
        } else if (local == "pict" || local == "object") {
            para.inlines.push_back(Inline::make_image(child->serialize(), "", ""));
        }
    }
}

void collect_runs(Ctx& ctx, const Element& el, Paragraph& para, FieldState& field) {
    for (const Element* child : el.element_children()) {
        if (child->local() == "r") {
            parse_run_into(ctx, *child, std::nullopt, para, field);
        } else if (child->local() == "oMath") {
            para.inlines.push_back(Inline::make_equation(child->serialize(), child->text_content()));
        } else {
            collect_runs(ctx, *child, para, field);
        }
    }
}

void merge_text_inlines(std::vector<Inline>& inlines) {
    std::vector<Inline> out;
    for (auto& in : inlines) {
        // Only plain Text runs merge; Hyperlink/Field/object runs stay distinct.
        bool merged = false;
        if (in.type == Inline::Type::Text && !out.empty() &&
            out.back().type == Inline::Type::Text && out.back().props == in.props) {
            out.back().text += in.text;
            merged = true;
        }
        if (!merged) out.push_back(std::move(in));
    }
    inlines = std::move(out);
}

Paragraph parse_paragraph(Ctx& ctx, const Element& p_el) {
    Paragraph para(ctx.fresh_id());
    std::optional<Revision> revision;
    FieldState field;
    if (const Element* ppr = p_el.child("pPr")) apply_ppr(para.props, *ppr);

    auto runs_with_revision = [&](const Element& holder, bool inserted) {
        Revision rev;
        rev.author = holder.attr("w:author").value_or("");
        rev.date = holder.attr("w:date").value_or("");
        rev.inserted = inserted;
        if (!revision) revision = rev;
        for (const Element* r : holder.children_named("r"))
            parse_run_into(ctx, *r, std::nullopt, para, field);
    };

    for (const Element* child : p_el.element_children()) {
        std::string local = child->local();
        if (local == "pPr" || local == "proofErr" || local == "bookmarkEnd" ||
            local == "commentRangeEnd" || local == "rsid") {
            continue;
        } else if (local == "bookmarkStart") {
            if (!para.bookmark) para.bookmark = val_attr(*child);
        } else if (local == "r") {
            parse_run_into(ctx, *child, std::nullopt, para, field);
        } else if (local == "ins") {
            runs_with_revision(*child, true);
        } else if (local == "del") {
            runs_with_revision(*child, false);
        } else if (local == "hyperlink") {
            std::string url;
            if (auto rid = child->attr("r:id")) {
                auto it = ctx.doc_rels.find(*rid);
                if (it != ctx.doc_rels.end()) url = it->second.second;
            }
            if (url.empty())
                if (auto anch = child->attr("w:anchor")) url = "#" + *anch;
            for (const Element* r : child->children_named("r"))
                parse_run_into(ctx, *r, url, para, field);
        } else if (local == "commentRangeStart") {
            uint32_t id = 0;
            if (auto v = child->attr("w:id")) { try { id = (uint32_t)std::stoul(*v); } catch (...) {} }
            para.inlines.push_back(Inline::make_comment_mark(id));
        } else if (local == "fldSimple") {
            std::string instr = child->attr("w:instr").value_or("");
            std::vector<const Element*> ts;
            xml::find_all_descendants(*child, "t", ts);
            std::string ph;
            for (auto* t : ts) ph += t->text_content();
            // trim instr
            size_t b = instr.find_first_not_of(" \t\r\n");
            size_t e = instr.find_last_not_of(" \t\r\n");
            std::string trimmed = b == std::string::npos ? "" : instr.substr(b, e - b + 1);
            para.inlines.push_back(make_field(trimmed, ph));
        } else if (local == "oMath") {
            para.inlines.push_back(Inline::make_equation(child->serialize(), child->text_content()));
        } else if (local == "oMathPara") {
            if (const Element* m = xml::find_descendant(*child, "oMath"))
                para.inlines.push_back(Inline::make_equation(m->serialize(), m->text_content()));
        } else {
            collect_runs(ctx, *child, para, field);
        }
    }
    para.revision = revision;
    merge_text_inlines(para.inlines);
    return para;
}

// ---- drawings ----

std::vector<std::string> descendant_texts(const Element& el, const std::string& local) {
    std::vector<const Element*> found;
    xml::find_all_descendants(el, local, found);
    std::vector<std::string> out;
    for (auto* f : found) {
        // A container such as dgm:t may wrap the actual leaf a:t. Counting
        // both duplicates every SmartArt node (and can duplicate titles).
        if (!f->element_children().empty()) continue;
        out.push_back(f->text_content());
    }
    if (out.empty()) {
        std::string t = el.text_content();
        bool ws = true;
        for (char c : t) if (c != ' ' && c != '\t' && c != '\n' && c != '\r') ws = false;
        if (!ws) out.push_back(t);
    }
    return out;
}

std::optional<ChartData> load_chart_data(Ctx& ctx, const std::string& part) {
    auto ci = ctx.chart_cache.find(part);
    if (ci != ctx.chart_cache.end()) return ci->second;
    std::string text;
    if (!ctx.part_text(part, text)) return std::nullopt;
    Element root;
    std::string err;
    if (!xml::parse(text, root, err)) return std::nullopt;
    ChartData data;
    data.raw_xml = root.serialize();
    if (const Element* chart = root.child("chart")) {
        // Chart types live under c:plotArea, not as direct children of
        // c:chart. Keep direct children too for minimal/synthetic parts.
        std::vector<const Element*> chart_containers;
        for (const Element* child : chart->element_children()) {
            if (child->local() == "plotArea") {
                for (const Element* plot_child : child->element_children())
                    chart_containers.push_back(plot_child);
            } else {
                chart_containers.push_back(child);
            }
        }
        for (const Element* child : chart_containers) {
            std::string l = child->local();
            bool is_chart_tag = l.size() > 5 && l.compare(l.size() - 5, 5, "Chart") == 0;
            if (is_chart_tag) {
                std::string t = l.substr(0, l.size() - 5);
                for (auto& c : t) c = (char)std::tolower((unsigned char)c);
                data.chart_type = t;
            }
            if (l == "title") {
                auto ts = descendant_texts(*child, "t");
                for (auto& x : ts) data.title += x;
            }
            if (is_chart_tag) {
                std::vector<const Element*> sers;
                xml::find_all_descendants(*child, "ser", sers);
                for (const Element* ser : sers) {
                    ChartSeries sdata;
                    std::vector<std::string> cats;
                    if (const Element* tx = ser->child("tx")) {
                        std::vector<const Element*> vs;
                        xml::find_all_descendants(*tx, "v", vs);
                        if (!vs.empty()) sdata.name = vs[0]->text_content();
                        if (sdata.name.empty()) {
                            auto ts = descendant_texts(*tx, "t");
                            for (auto& x : ts) sdata.name += x;
                        }
                    }
                    if (const Element* cat = ser->child("cat")) {
                        std::vector<const Element*> vs;
                        xml::find_all_descendants(*cat, "v", vs);
                        for (auto* v : vs) cats.push_back(v->text_content());
                    }
                    if (const Element* val = ser->child("val")) {
                        std::vector<const Element*> vs;
                        if (const Element* nc = xml::find_descendant(*val, "numCache"))
                            xml::find_all_descendants(*nc, "v", vs);
                        if (vs.empty()) xml::find_all_descendants(*val, "v", vs);
                        for (auto* v : vs) {
                            try { sdata.values.push_back(std::stod(v->text_content())); }
                            catch (...) {}
                        }
                    }
                    if (data.categories.empty()) data.categories = cats;
                    data.series.push_back(std::move(sdata));
                }
            }
        }
    }
    ctx.chart_cache[part] = data;
    return data;
}

std::optional<DiagramData> load_diagram_data(Ctx& ctx, const std::string& part) {
    auto ci = ctx.diagram_cache.find(part);
    if (ci != ctx.diagram_cache.end()) return ci->second;
    std::string text;
    if (!ctx.part_text(part, text)) return std::nullopt;
    Element root;
    std::string err;
    if (!xml::parse(text, root, err)) return std::nullopt;
    DiagramData data;
    data.raw_xml = root.serialize();
    if (const Element* pt_lst = root.child("ptLst")) {
        for (const Element* pt : pt_lst->children_named("pt")) {
            auto ts = descendant_texts(*pt, "t");
            std::string joined;
            for (auto& x : ts) joined += x;
            if (!joined.empty()) data.nodes.push_back(joined);
        }
    }
    ctx.diagram_cache[part] = data;
    return data;
}

std::optional<Inline> parse_drawing(Ctx& ctx, const Element& drawing) {
    const Element* gd = xml::find_descendant(drawing, "graphicData");
    std::string uri = gd ? gd->attr("uri").value_or("") : "";
    auto contains = [](const std::string& s, const char* p) {
        return s.find(p) != std::string::npos;
    };
    // Classify by content when the graphicData wrapper is absent (minimal
    // fragments, VML fallbacks): never silently drop a drawing.
    bool chart_like = contains(uri, "/chart") || xml::find_descendant(drawing, "chart");
    bool diagram_like = contains(uri, "/diagram") || xml::find_descendant(drawing, "relIds");
    if (chart_like) {
        if (!gd) {
            Inline inl = Inline::make_chart(ChartData{});
            auto kids = drawing.element_children();
            inl.raw_xml = kids.empty() ? drawing.serialize() : kids[0]->serialize();
            return inl;
        }
        const Element* chart_el = xml::find_descendant(*gd, "chart");
        if (!chart_el) return std::nullopt;
        std::string rid = chart_el->attr("r:id").value_or("");
        auto part = ctx.rel_target_part(rid);
        if (!part) return std::nullopt;
        auto data = load_chart_data(ctx, *part);
        if (!data) return std::nullopt;
        // Keep the original drawing fragment; the chart part stays preserved,
        // so re-emission is byte-exact via preserved rels.
        Inline inl = Inline::make_chart(std::move(*data));
        auto kids = drawing.element_children();
        inl.raw_xml = kids.empty() ? drawing.serialize() : kids[0]->serialize();
        return inl;
    }
    if (diagram_like) {
        if (!gd) {
            Inline inl = Inline::make_diagram(DiagramData{});
            auto kids = drawing.element_children();
            inl.raw_xml = kids.empty() ? drawing.serialize() : kids[0]->serialize();
            return inl;
        }
        const Element* rel_ids = xml::find_descendant(*gd, "relIds");
        if (!rel_ids) return std::nullopt;
        std::string dm = rel_ids->attr("r:dm").value_or("");
        auto part = ctx.rel_target_part(dm);
        if (!part) return std::nullopt;
        auto data = load_diagram_data(ctx, *part);
        if (!data) return std::nullopt;
        Inline inl = Inline::make_diagram(std::move(*data));
        auto kids = drawing.element_children();
        inl.raw_xml = kids.empty() ? drawing.serialize() : kids[0]->serialize();
        return inl;
    }
    std::string part_name, alt;
    if (const Element* blip = xml::find_descendant(drawing, "blip")) {
        std::string rid = blip->attr("r:embed").value_or(blip->attr("r:link").value_or(""));
        if (!rid.empty())
            if (auto p = ctx.rel_target_part(rid)) part_name = *p;
    }
    if (const Element* doc_pr = xml::find_descendant(drawing, "docPr")) {
        alt = doc_pr->attr("descr").value_or(doc_pr->attr("name").value_or(""));
    }
    std::string frag;
    auto kids = drawing.element_children();
    frag = kids.empty() ? drawing.serialize() : kids[0]->serialize();
    return Inline::make_image(frag, part_name, alt);
}

// ---- tables ----

TableProps parse_table_props(const Element& tbl) {
    TableProps props;
    if (const Element* tbl_pr = tbl.child("tblPr")) {
        if (const Element* st = tbl_pr->child("tblStyle"))
            props.style_id = val_attr(*st).value_or("");
        if (tbl_pr->child("tblBorders")) props.borders = true;
        if (const Element* w = tbl_pr->child("tblW"))
            if (auto v = val_attr(*w)) {
                try { props.width_twips = (uint32_t)std::stoul(*v); } catch (...) {}
            }
    }
    return props;
}

void collect_cell_paragraphs(Ctx& ctx, const Element& el, std::vector<Paragraph>& out) {
    for (const Element* child : el.element_children()) {
        std::string l = child->local();
        if (l == "p") {
            out.push_back(parse_paragraph(ctx, *child));
        } else if (l == "tbl") {
            for (const Element* tr : child->children_named("tr"))
                for (const Element* tc : tr->children_named("tc"))
                    collect_cell_paragraphs(ctx, *tc, out);
        }
    }
}

TableCell parse_cell(Ctx& ctx, const Element& tc) {
    TableCell cell;
    if (const Element* tc_pr = tc.child("tcPr")) {
        if (const Element* w = tc_pr->child("tcW"))
            if (auto v = val_attr(*w)) {
                try { cell.width_twips = (uint32_t)std::stoul(*v); } catch (...) {}
            }
        if (const Element* gs = tc_pr->child("gridSpan"))
            if (auto v = val_attr(*gs)) {
                try { cell.grid_span = (uint32_t)std::stoul(*v); } catch (...) {}
            }
        if (const Element* va = tc_pr->child("vAlign"))
            cell.vertical_align = val_attr(*va).value_or("top");
        if (const Element* vm = tc_pr->child("vMerge"))
            cell.v_merge = val_attr(*vm).value_or("") != "restart";
    }
    collect_cell_paragraphs(ctx, tc, cell.paragraphs);
    if (cell.paragraphs.empty()) cell.paragraphs.push_back(Paragraph(ctx.fresh_id()));
    return cell;
}

std::vector<std::vector<TableCell>> parse_table_rows(Ctx& ctx, const Element& tbl) {
    std::vector<std::vector<TableCell>> rows;
    for (const Element* tr : tbl.children_named("tr")) {
        std::vector<TableCell> row;
        for (const Element* tc : tr->children_named("tc")) row.push_back(parse_cell(ctx, *tc));
        rows.push_back(std::move(row));
    }
    return rows;
}

} // namespace

std::string resolve_target(const std::string& source_part, const std::string& target) {
    if (!target.empty() && target[0] == '/') return target.substr(1);
    if (target.find("://") != std::string::npos) return target;
    std::string base_dir;
    size_t slash = source_part.rfind('/');
    if (slash != std::string::npos) base_dir = source_part.substr(0, slash + 1);
    std::string joined = base_dir + target;
    std::vector<std::string> segs;
    size_t pos = 0;
    while (pos <= joined.size()) {
        size_t s = joined.find('/', pos);
        std::string seg = joined.substr(pos, s == std::string::npos ? std::string::npos : s - pos);
        if (seg == "..") { if (!segs.empty()) segs.pop_back(); }
        else if (!seg.empty() && seg != ".") segs.push_back(seg);
        if (s == std::string::npos) break;
        pos = s + 1;
    }
    std::string out;
    for (size_t i = 0; i < segs.size(); ++i) {
        if (i) out.push_back('/');
        out += segs[i];
    }
    return out;
}

bool read_docx(const std::vector<uint8_t>& data, Document& doc, std::string& err) {
    std::vector<std::pair<std::string, std::vector<uint8_t>>> entries;
    if (!zip::unzip(data.data(), data.size(), entries, err)) return false;
    Ctx ctx;
    for (auto& [name, bytes] : entries) {
        if (!name.empty() && name.back() == '/') continue;
        ctx.parts[name] = std::move(bytes);
    }
    doc = Document{};

    // content types
    if (auto it = ctx.parts.find("[Content_Types].xml"); it != ctx.parts.end()) {
        ctx.consumed.insert("[Content_Types].xml");
        Element root;
        std::string e2;
        if (xml::parse(std::string((const char*)it->second.data(), it->second.size()), root, e2)) {
            for (const Element* ov : root.children_named("Override")) {
                auto pn = ov->attr("PartName"), ct = ov->attr("ContentType");
                if (pn && ct) {
                    std::string key = (!pn->empty() && (*pn)[0] == '/') ? pn->substr(1) : *pn;
                    doc.content_types[key] = *ct;
                }
            }
        }
    }

    RelMap root_rels = parse_rels(ctx.parts, "_rels/.rels");
    ctx.consumed.insert("_rels/.rels");
    std::string doc_part = "word/document.xml";
    const std::string REL_OFFICE_DOCUMENT =
        "http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument";
    for (const auto& [id, ty] : root_rels) {
        (void)id;
        if (ty.first == REL_OFFICE_DOCUMENT) {
            doc_part = ty.second;
            if (!doc_part.empty() && doc_part[0] == '/') doc_part = doc_part.substr(1);
        }
    }
    std::string doc_dir, doc_file;
    {
        size_t s = doc_part.rfind('/');
        if (s != std::string::npos) { doc_dir = doc_part.substr(0, s + 1); doc_file = doc_part.substr(s + 1); }
        else doc_file = doc_part;
    }
    std::string doc_rels_part = doc_dir + "_rels/" + doc_file + ".rels";
    ctx.doc_rels = parse_rels(ctx.parts, doc_rels_part);
    ctx.doc_part = doc_part;
    ctx.consumed.insert(doc_rels_part);

    // core properties
    for (const auto& [id, ty] : root_rels) {
        (void)id;
        if (ty.first.size() >= 16 && ty.first.compare(ty.first.size() - 16, 16, "core-properties") == 0) {
            std::string part = resolve_target("", ty.second);
            std::string text;
            if (ctx.part_text(part, text)) {
                Element root;
                std::string e2;
                if (xml::parse(text, root, e2)) {
                    for (const Element* c : root.element_children()) {
                        std::string t = c->text_content();
                        // trim
                        size_t b = t.find_first_not_of(" \t\r\n");
                        size_t e = t.find_last_not_of(" \t\r\n");
                        doc.core_props[c->name] = b == std::string::npos ? "" : t.substr(b, e - b + 1);
                    }
                }
                ctx.consumed.insert(part);
            }
        }
    }
    if (auto t = doc.core_props.find("dc:title"); t != doc.core_props.end()) doc.title = t->second;
    if (auto a = doc.core_props.find("dc:creator"); a != doc.core_props.end()) doc.author = a->second;

    // settings -> trackRevisions
    if (auto rid = ctx.find_rel_by_type("/settings")) {
        if (auto part = ctx.rel_target_part(*rid)) {
            std::string text;
            if (ctx.part_text(*part, text)) {
                Element root;
                std::string e2;
                if (xml::parse(text, root, e2) && xml::find_descendant(root, "trackRevisions"))
                    doc.track_changes = true;
            }
            ctx.consumed.insert(*part);
        }
    }
    // styles
    if (auto rid = ctx.find_rel_by_type("/styles")) {
        if (auto part = ctx.rel_target_part(*rid)) {
            std::string text;
            if (ctx.part_text(*part, text)) parse_styles(text, doc);
            ctx.consumed.insert(*part);
        }
    }
    // comments
    if (auto rid = ctx.find_rel_by_type("/comments")) {
        if (auto part = ctx.rel_target_part(*rid)) {
            std::string text;
            if (ctx.part_text(*part, text)) parse_comments(text, doc);
            ctx.consumed.insert(*part);
        }
    }
    // footnotes/endnotes
    if (auto rid = ctx.find_rel_by_type("/footnotes")) {
        if (auto part = ctx.rel_target_part(*rid)) {
            std::string text;
            if (ctx.part_text(*part, text) && !parse_notes(ctx, text, NoteKind::Footnote, doc, err))
                return false;
            ctx.consumed.insert(*part);
        }
    }
    if (auto rid = ctx.find_rel_by_type("/endnotes")) {
        if (auto part = ctx.rel_target_part(*rid)) {
            std::string text;
            if (ctx.part_text(*part, text) && !parse_notes(ctx, text, NoteKind::Endnote, doc, err))
                return false;
            ctx.consumed.insert(*part);
        }
    }

    // main document
    std::string doc_text;
    if (!ctx.part_text(doc_part, doc_text)) {
        err = "missing part: " + doc_part;
        return false;
    }
    ctx.consumed.insert(doc_part);
    Element root;
    if (!xml::parse(doc_text, root, err)) return false;
    const Element* body = root.child("body");
    if (!body) { err = "docx: w:document has no w:body"; return false; }

    struct SectionEnd { std::optional<uint32_t> ends_at; Element sect_pr; };
    std::vector<SectionEnd> sections_end;
    doc.body.clear();
    for (const Element* child : body->element_children()) {
        std::string l = child->local();
        if (l == "p") {
            Paragraph para = parse_paragraph(ctx, *child);
            uint32_t pid = para.id;
            doc.body.push_back(Block::para(std::move(para)));
            if (const Element* ppr = child->child("pPr")) {
                if (const Element* sp = ppr->child("sectPr")) {
                    // sectPr carries no unmodeled raw payload; a serialize +
                    // reparse round-trip gives us an owned deep copy.
                    Element reparsed_root;
                    std::string e3;
                    if (xml::parse(sp->serialize(), reparsed_root, e3))
                        sections_end.push_back({pid, std::move(reparsed_root)});
                }
            }
        } else if (l == "tbl") {
            doc.body.push_back(Block::table(parse_table_props(*child), parse_table_rows(ctx, *child)));
        } else if (l == "sectPr") {
            Element reparsed_root;
            std::string e3;
            if (xml::parse(child->serialize(), reparsed_root, e3))
                sections_end.push_back({std::nullopt, std::move(reparsed_root)});
        }
    }

    doc.sections.clear();
    for (auto& se : sections_end)
        doc.sections.push_back(parse_section(ctx, se.sect_pr, se.ends_at));
    if (doc.sections.empty()) doc.sections.push_back(Section{});

    // preserved parts + rels
    std::set<std::string> preserved;
    for (const auto& [name, bytes] : ctx.parts) {
        (void)bytes;
        if (!ctx.consumed.count(name)) preserved.insert(name);
    }
    for (const auto& name : preserved)
        doc.preserved_parts[name] = ctx.parts[name];
    for (const auto& [id, ty] : ctx.doc_rels) {
        std::string resolved = resolve_target(doc_part, ty.second);
        if (preserved.count(resolved)) doc.preserved_rels[id] = ty;
    }
    return true;
}

} // namespace aw::ooxml
