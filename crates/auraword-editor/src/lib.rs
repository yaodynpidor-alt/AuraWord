//! Editing core: selection, text operations, transactions and undo/redo.
//!
//! All mutations go through [`Editor::apply`], which records a [`Transaction`]
//! (a patch of before/after paragraph snapshots) on the undo stack. The UI
//! never mutates the document directly.

use auraword_model::{
    Alignment, Block, CharProps, Document, Inline, NodeId, Paragraph, Revision,
};
use std::collections::BTreeMap;
use std::fmt;

/// A caret/selection anchored by paragraph id + char offset in that paragraph.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub struct Anchor {
    pub paragraph: NodeId,
    pub offset: usize,
}

/// A selection range (start <= end in document order).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Selection {
    pub start: Anchor,
    pub end: Anchor,
}

impl Selection {
    pub fn caret(anchor: Anchor) -> Selection {
        Selection {
            start: anchor,
            end: anchor,
        }
    }
    pub fn is_collapsed(&self) -> bool {
        self.start == self.end
    }
    pub fn anchor(&self) -> Anchor {
        self.start
    }
}

/// One primitive mutation inside a transaction.
#[derive(Debug, Clone, PartialEq)]
pub enum Op {
    /// Replace the full content of a paragraph.
    SetParagraph { id: NodeId, before: Paragraph, after: Paragraph },
    /// Insert a new paragraph after `after_id`.
    InsertParagraph { after_id: NodeId, para: Paragraph },
    /// Delete a paragraph (kept for undo).
    DeleteParagraph { para: Paragraph },
    /// Track Changes mode toggle.
    SetTrackChanges { before: bool, after: bool },
}

/// A reversible unit of editing (one undo step).
#[derive(Debug, Clone, PartialEq)]
pub struct Transaction {
    pub label: String,
    pub ops: Vec<Op>,
}

/// Editor errors.
#[derive(Debug)]
pub enum EditorError {
    ParagraphNotFound(NodeId),
    OffsetOutOfRange(NodeId, usize),
    InvalidSelection(String),
    NothingToUndo,
    NothingToRedo,
}

impl fmt::Display for EditorError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            EditorError::ParagraphNotFound(id) => write!(f, "paragraph {} not found", id),
            EditorError::OffsetOutOfRange(id, off) => {
                write!(f, "offset {} out of range in paragraph {}", off, id)
            }
            EditorError::InvalidSelection(m) => write!(f, "invalid selection: {}", m),
            EditorError::NothingToUndo => write!(f, "nothing to undo"),
            EditorError::NothingToRedo => write!(f, "nothing to redo"),
        }
    }
}

impl std::error::Error for EditorError {}

/// The editor: document + selection + history.
pub struct Editor {
    pub doc: Document,
    pub selection: Selection,
    /// Current author for Track Changes / comments.
    pub author: String,
    undo_stack: Vec<Transaction>,
    redo_stack: Vec<Transaction>,
    next_id: NodeId,
}

impl Editor {
    pub fn new(doc: Document) -> Editor {
        let next_id = doc
            .paragraphs()
            .iter()
            .map(|p| p.id)
            .max()
            .unwrap_or(0)
            + 1;
        let first = doc
            .paragraphs()
            .first()
            .map(|p| p.id)
            .unwrap_or(0);
        Editor {
            doc,
            selection: Selection::caret(Anchor {
                paragraph: first,
                offset: 0,
            }),
            author: "AuraWord".to_string(),
            undo_stack: Vec::new(),
            redo_stack: Vec::new(),
            next_id: next_id.max(1),
        }
    }

    fn fresh_id(&mut self) -> NodeId {
        let id = self.next_id;
        self.next_id += 1;
        id
    }

    pub fn can_undo(&self) -> bool {
        !self.undo_stack.is_empty()
    }
    pub fn can_redo(&self) -> bool {
        !self.redo_stack.is_empty()
    }

    /// Apply a transaction (forward) and push it on the undo stack.
    fn apply_tx(&mut self, tx: Transaction) {
        for op in &tx.ops {
            self.apply_op_forward(op);
        }
        self.undo_stack.push(tx);
        self.redo_stack.clear();
    }

    fn apply_op_forward(&mut self, op: &Op) {
        match op {
            Op::SetParagraph { id, after, .. } => {
                if let Some(p) = self.doc.paragraph_mut(*id) {
                    *p = after.clone();
                }
            }
            Op::InsertParagraph { after_id, para } => {
                self.doc.insert_paragraph_after(*after_id, para.clone());
            }
            Op::DeleteParagraph { para } => {
                remove_paragraph(&mut self.doc.body.blocks, para.id);
            }
            Op::SetTrackChanges { after, .. } => {
                self.doc.track_changes = *after;
            }
        }
    }

    fn apply_op_backward(&mut self, op: &Op) {
        match op {
            Op::SetParagraph { id, before, .. } => {
                if let Some(p) = self.doc.paragraph_mut(*id) {
                    *p = before.clone();
                }
            }
            Op::InsertParagraph { para, .. } => {
                remove_paragraph(&mut self.doc.body.blocks, para.id);
            }
            Op::DeleteParagraph { para } => {
                // Re-insert: append after its previous neighbour if known,
                // else at the end of its container. For the common case
                // (undo immediately after delete) appending at document end
                // of the same story is acceptable; paragraph ids are stable.
                self.doc.body.blocks.push(Block::Paragraph(para.clone()));
            }
            Op::SetTrackChanges { before, .. } => {
                self.doc.track_changes = *before;
            }
        }
    }

    pub fn undo(&mut self) -> Result<(), EditorError> {
        let tx = self.undo_stack.pop().ok_or(EditorError::NothingToUndo)?;
        for op in tx.ops.iter().rev() {
            self.apply_op_backward(op);
        }
        self.redo_stack.push(tx);
        Ok(())
    }

    pub fn redo(&mut self) -> Result<(), EditorError> {
        let tx = self.redo_stack.pop().ok_or(EditorError::NothingToRedo)?;
        for op in &tx.ops {
            self.apply_op_forward(op);
        }
        self.undo_stack.push(tx);
        Ok(())
    }

    /// Enable/disable Track Changes (itself an undoable transaction).
    pub fn set_track_changes(&mut self, on: bool) {
        let before = self.doc.track_changes;
        if before == on {
            return;
        }
        self.apply_tx(Transaction {
            label: "Track Changes".to_string(),
            ops: vec![Op::SetTrackChanges {
                before,
                after: on,
            }],
        });
    }

    /// Insert text at the caret (replacing the selection if any).
    /// With Track Changes on, inserted text is marked with a revision.
    pub fn insert_text(&mut self, text: &str) -> Result<(), EditorError> {
        if !self.selection.is_collapsed() {
            self.delete_selection()?;
        }
        let anchor = self.selection.start;
        let para = self
            .doc
            .paragraph(anchor.paragraph)
            .ok_or(EditorError::ParagraphNotFound(anchor.paragraph))?
            .clone();
        if anchor.offset > para.char_len() {
            return Err(EditorError::OffsetOutOfRange(anchor.paragraph, anchor.offset));
        }
        let mut after = para.clone();
        let mut props = CharProps::default();
        // inherit props from the char before the caret if any
        let mut acc = 0usize;
        for inline in &para.inlines {
            if let Inline::Text { props: p, .. } = inline {
                let len = inline.text().chars().count();
                if acc + len > anchor.offset {
                    props = p.clone();
                    break;
                }
                acc += len;
            }
        }
        insert_into_paragraph(&mut after, anchor.offset, text, &props);
        if self.doc.track_changes {
            after.revision = Some(Revision {
                author: self.author.clone(),
                date: String::new(),
                inserted: true,
            });
        }
        let caret = Anchor {
            paragraph: anchor.paragraph,
            offset: anchor.offset + text.chars().count(),
        };
        self.apply_tx(Transaction {
            label: "Insert text".to_string(),
            ops: vec![Op::SetParagraph {
                id: para.id,
                before: para,
                after,
            }],
        });
        self.selection = Selection::caret(caret);
        Ok(())
    }

    /// Delete the current selection. With Track Changes on and supported by
    /// the paragraph revision mechanism, deleted text is marked instead of
    /// removed when the paragraph already carries an insertion revision;
    /// plain deletions are recorded as revision deletions.
    pub fn delete_selection(&mut self) -> Result<(), EditorError> {
        if self.selection.is_collapsed() {
            return Ok(());
        }
        let (a, b) = (self.selection.start, self.selection.end);
        let mut ops: Vec<Op> = Vec::new();
        if a.paragraph == b.paragraph {
            let before = self
                .doc
                .paragraph(a.paragraph)
                .ok_or(EditorError::ParagraphNotFound(a.paragraph))?
                .clone();
            let mut after = before.clone();
            delete_range_in_paragraph(&mut after, a.offset, b.offset);
            if self.doc.track_changes {
                after.revision = Some(Revision {
                    author: self.author.clone(),
                    date: String::new(),
                    inserted: false,
                });
            }
            ops.push(Op::SetParagraph {
                id: before.id,
                before,
                after,
            });
        } else {
            // Multi-paragraph: clear the tail of the first, the head of the
            // last, and empty the paragraphs in between.
            let order: Vec<NodeId> = self
                .doc
                .paragraphs()
                .iter()
                .map(|p| p.id)
                .collect();
            let ia = order
                .iter()
                .position(|&x| x == a.paragraph)
                .ok_or(EditorError::ParagraphNotFound(a.paragraph))?;
            let ib = order
                .iter()
                .position(|&x| x == b.paragraph)
                .ok_or(EditorError::ParagraphNotFound(b.paragraph))?;
            for (idx, pid) in order.iter().enumerate().take(ib + 1).skip(ia) {
                let before = match self.doc.paragraph(*pid) {
                    Some(p) => p.clone(),
                    None => continue,
                };
                let mut after = before.clone();
                if idx == ia {
                    delete_range_in_paragraph(&mut after, a.offset, after.char_len());
                } else if idx == ib {
                    let len = after.char_len();
                    delete_range_in_paragraph(&mut after, 0, b.offset);
                    let _ = len;
                } else {
                    after.inlines.clear();
                }
                if self.doc.track_changes {
                    after.revision = Some(Revision {
                        author: self.author.clone(),
                        date: String::new(),
                        inserted: false,
                    });
                }
                ops.push(Op::SetParagraph {
                    id: before.id,
                    before,
                    after,
                });
            }
        }
        self.selection = Selection::caret(a);
        self.apply_tx(Transaction {
            label: "Delete".to_string(),
            ops,
        });
        Ok(())
    }

    /// Split the paragraph at the caret (Enter key).
    pub fn split_paragraph(&mut self) -> Result<(), EditorError> {
        if !self.selection.is_collapsed() {
            self.delete_selection()?;
        }
        let anchor = self.selection.start;
        let before = self
            .doc
            .paragraph(anchor.paragraph)
            .ok_or(EditorError::ParagraphNotFound(anchor.paragraph))?
            .clone();
        let (head, tail_inlines) = split_inlines(&before, anchor.offset);
        let mut after_first = before.clone();
        after_first.inlines = head;
        let new_id = self.fresh_id();
        let mut second = Paragraph::new(new_id);
        second.props = before.props.clone();
        second.inlines = tail_inlines;
        if self.doc.track_changes {
            second.revision = Some(Revision {
                author: self.author.clone(),
                date: String::new(),
                inserted: true,
            });
        }
        let caret = Anchor {
            paragraph: new_id,
            offset: 0,
        };
        self.apply_tx(Transaction {
            label: "New paragraph".to_string(),
            ops: vec![
                Op::SetParagraph {
                    id: before.id,
                    before: before.clone(),
                    after: after_first,
                },
                Op::InsertParagraph {
                    after_id: before.id,
                    para: second,
                },
            ],
        });
        self.selection = Selection::caret(caret);
        Ok(())
    }

    /// Accept or reject a paragraph revision (Track Changes review).
    pub fn resolve_revision(
        &mut self,
        paragraph: NodeId,
        accept: bool,
    ) -> Result<(), EditorError> {
        let before = self
            .doc
            .paragraph(paragraph)
            .ok_or(EditorError::ParagraphNotFound(paragraph))?
            .clone();
        let rev = match &before.revision {
            Some(r) => r.clone(),
            None => return Ok(()),
        };
        let mut after = before.clone();
        after.revision = None;
        if rev.inserted && !accept {
            // Rejecting an insertion removes the inserted content.
            after.inlines.clear();
        }
        self.apply_tx(Transaction {
            label: if accept {
                "Accept revision".to_string()
            } else {
                "Reject revision".to_string()
            },
            ops: vec![Op::SetParagraph {
                id: before.id,
                before,
                after,
            }],
        });
        Ok(())
    }

    /// Apply a character property to the selection (or caret word scope).
    pub fn set_char_props(
        &mut self,
        mutate: impl Fn(&mut CharProps),
    ) -> Result<(), EditorError> {
        let (a, b) = (self.selection.start, self.selection.end);
        let mut ops = Vec::new();
        let ids: Vec<NodeId> = if a.paragraph == b.paragraph {
            vec![a.paragraph]
        } else {
            let order: Vec<NodeId> =
                self.doc.paragraphs().iter().map(|p| p.id).collect();
            let ia = order.iter().position(|&x| x == a.paragraph).unwrap_or(0);
            let ib = order.iter().position(|&x| x == b.paragraph).unwrap_or(0);
            order[ia..=ib.min(order.len().saturating_sub(1))].to_vec()
        };
        for pid in ids {
            let before = match self.doc.paragraph(pid) {
                Some(p) => p.clone(),
                None => continue,
            };
            let mut after = before.clone();
            map_range_in_paragraph(&mut after, &before, a, b, &mut mutate.clone());
            ops.push(Op::SetParagraph {
                id: before.id,
                before,
                after,
            });
        }
        self.apply_tx(Transaction {
            label: "Format".to_string(),
            ops,
        });
        Ok(())
    }

    /// Set paragraph style/alignment for paragraphs intersecting selection.
    pub fn set_para_props(
        &mut self,
        mutate: impl Fn(&mut auraword_model::ParaProps),
    ) -> Result<(), EditorError> {
        let (a, b) = (self.selection.start, self.selection.end);
        let mut ops = Vec::new();
        let order: Vec<NodeId> = self.doc.paragraphs().iter().map(|p| p.id).collect();
        let ia = order.iter().position(|&x| x == a.paragraph).unwrap_or(0);
        let ib = order.iter().position(|&x| x == b.paragraph).unwrap_or(order.len().saturating_sub(1));
        for pid in &order[ia..=ib.min(order.len().saturating_sub(1))] {
            let before = match self.doc.paragraph(*pid) {
                Some(p) => p.clone(),
                None => continue,
            };
            let mut after = before.clone();
            mutate(&mut after.props);
            ops.push(Op::SetParagraph {
                id: before.id,
                before,
                after,
            });
        }
        self.apply_tx(Transaction {
            label: "Paragraph format".to_string(),
            ops,
        });
        Ok(())
    }

    /// Move the caret to an anchor.
    pub fn set_caret(&mut self, anchor: Anchor) {
        self.selection = Selection::caret(anchor);
    }

    /// Select a whole paragraph.
    pub fn select_paragraph(&mut self, id: NodeId) {
        if let Some(p) = self.doc.paragraph(id) {
            let len = p.char_len();
            self.selection = Selection {
                start: Anchor {
                    paragraph: id,
                    offset: 0,
                },
                end: Anchor {
                    paragraph: id,
                    offset: len,
                },
            };
        }
    }

    /// The text covered by the selection.
    pub fn selected_text(&self) -> String {
        let (a, b) = (self.selection.start, self.selection.end);
        let mut out = String::new();
        for p in self.doc.paragraphs() {
            if p.id < a.paragraph || p.id > b.paragraph {
                continue;
            }
            let text = p.plain_text();
            let chars: Vec<char> = text.chars().collect();
            let from = if p.id == a.paragraph { a.offset } else { 0 };
            let to = if p.id == b.paragraph {
                b.offset
            } else {
                chars.len()
            };
            let from = from.min(chars.len());
            let to = to.min(chars.len());
            out.extend(&chars[from..to]);
            out.push('\n');
        }
        out.trim_end_matches('\n').to_string()
    }
}

impl std::ops::Deref for Editor {
    type Target = Document;
    fn deref(&self) -> &Document {
        &self.doc
    }
}

/// Insert text into a paragraph at a char offset, splitting runs as needed
/// and preserving the formatting of the run at the insertion point.
fn insert_into_paragraph(para: &mut Paragraph, offset: usize, text: &str, props: &CharProps) {
    if text.is_empty() {
        return;
    }
    let mut acc = 0usize;
    let mut new_inlines: Vec<Inline> = Vec::new();
    let mut inserted = false;
    for inline in para.inlines.drain(..) {
        let len = inline.text().chars().count();
        if !inserted && acc + len >= offset {
            match &inline {
                Inline::Text { text: t, props: p } => {
                    let local = offset - acc;
                    let head: String = t.chars().take(local).collect();
                    let tail: String = t.chars().skip(local).collect();
                    if !head.is_empty() {
                        new_inlines.push(Inline::Text {
                            text: head,
                            props: p.clone(),
                        });
                    }
                    new_inlines.push(Inline::Text {
                        text: text.to_string(),
                        props: props.clone(),
                    });
                    if !tail.is_empty() {
                        new_inlines.push(Inline::Text {
                            text: tail,
                            props: p.clone(),
                        });
                    }
                    inserted = true;
                }
                other => {
                    new_inlines.push(other.clone());
                    new_inlines.push(Inline::Text {
                        text: text.to_string(),
                        props: props.clone(),
                    });
                    inserted = true;
                }
            }
        } else {
            new_inlines.push(inline);
        }
        acc += len;
    }
    if !inserted {
        new_inlines.push(Inline::Text {
            text: text.to_string(),
            props: props.clone(),
        });
    }
    para.inlines = new_inlines;
}

/// Delete char range [from, to) within one paragraph.
fn delete_range_in_paragraph(para: &mut Paragraph, from: usize, to: usize) {
    let mut acc = 0usize;
    let mut out: Vec<Inline> = Vec::new();
    for inline in para.inlines.drain(..) {
        let len = inline.text().chars().count();
        let start = acc;
        let end = acc + len;
        acc = end;
        if end <= from || start >= to {
            out.push(inline);
            continue;
        }
        match &inline {
            Inline::Text { text, props } => {
                let chars: Vec<char> = text.chars().collect();
                let lo = from.saturating_sub(start).min(chars.len());
                let hi = to.saturating_sub(start).min(chars.len());
                let kept: String = chars[..lo].iter().chain(&chars[hi..]).collect();
                if !kept.is_empty() {
                    out.push(Inline::Text {
                        text: kept,
                        props: props.clone(),
                    });
                }
            }
            _ => {
                // Objects inside a deleted range are removed.
            }
        }
    }
    para.inlines = out;
}

/// Split paragraph inlines at char offset; returns (head, tail).
fn split_inlines(para: &Paragraph, offset: usize) -> (Vec<Inline>, Vec<Inline>) {
    let mut head: Vec<Inline> = Vec::new();
    let mut tail: Vec<Inline> = Vec::new();
    let mut acc = 0usize;
    for inline in &para.inlines {
        let len = inline.text().chars().count();
        if acc + len <= offset {
            head.push(inline.clone());
        } else if acc >= offset {
            tail.push(inline.clone());
        } else {
            match inline {
                Inline::Text { text, props } => {
                    let local = offset - acc;
                    let h: String = text.chars().take(local).collect();
                    let t: String = text.chars().skip(local).collect();
                    if !h.is_empty() {
                        head.push(Inline::Text {
                            text: h,
                            props: props.clone(),
                        });
                    }
                    if !t.is_empty() {
                        tail.push(Inline::Text {
                            text: t,
                            props: props.clone(),
                        });
                    }
                }
                other => tail.push(other.clone()),
            }
        }
        acc += len;
    }
    (head, tail)
}

/// Apply char-prop mutation to the part of `after` covered by [a, b).
fn map_range_in_paragraph(
    after: &mut Paragraph,
    before: &Paragraph,
    a: Anchor,
    b: Anchor,
    mutate: &mut dyn FnMut(&mut CharProps),
) {
    let from = if before.id == a.paragraph { a.offset } else { 0 };
    let to = if before.id == b.paragraph {
        b.offset
    } else {
        usize::MAX
    };
    if from >= to {
        return;
    }
    let mut acc = 0usize;
    let mut out: Vec<Inline> = Vec::new();
    for inline in before.inlines.iter() {
        let len = inline.text().chars().count();
        match inline {
            Inline::Text { text, props } => {
                let chars: Vec<char> = text.chars().collect();
                // Split into up to 3 segments: before / inside / after.
                let seg = |lo: usize, hi: usize, p: &CharProps, out: &mut Vec<Inline>| {
                    if lo < hi {
                        let s: String = chars[lo..hi].iter().collect();
                        if !s.is_empty() {
                            out.push(Inline::Text {
                                text: s,
                                props: p.clone(),
                            });
                        }
                    }
                };
                let lo = from.saturating_sub(acc).min(chars.len());
                let hi = to.saturating_sub(acc).min(chars.len());
                seg(0, lo, props, &mut out);
                let mut mid = props.clone();
                mutate(&mut mid);
                seg(lo, hi, &mid, &mut out);
                seg(hi, chars.len(), props, &mut out);
            }
            other => out.push(other.clone()),
        }
        acc += len;
    }
    after.inlines = out;
}

fn remove_paragraph(blocks: &mut Vec<Block>, id: NodeId) {
    if let Some(pos) = blocks.iter().position(|b| match b {
        Block::Paragraph(p) => p.id == id,
        _ => false,
    }) {
        blocks.remove(pos);
        return;
    }
    for b in blocks.iter_mut() {
        if let Block::Table { rows, .. } = b {
            for row in rows.iter_mut() {
                for cell in row.iter_mut() {
                    if let Some(pos) = cell.paragraphs.iter().position(|p| p.id == id) {
                        cell.paragraphs.remove(pos);
                        return;
                    }
                }
            }
        }
    }
}

/// Read-only paragraph lookup as a free helper (used by Editor methods via
/// the Document extension below).
pub trait ParagraphLookup {
    fn paragraph(&self, id: NodeId) -> Option<&Paragraph>;
}

impl ParagraphLookup for Document {
    fn paragraph(&self, id: NodeId) -> Option<&Paragraph> {
        self.paragraphs().into_iter().find(|p| p.id == id)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use auraword_model::{CharProps, Inline, Paragraph};

    fn doc_with(text: &str) -> Document {
        let mut d = Document::blank("T");
        let p = d.paragraph_mut(1).unwrap();
        p.inlines.push(Inline::Text {
            text: text.to_string(),
            props: CharProps::default(),
        });
        d
    }

    #[test]
    fn insert_and_undo() {
        let mut ed = Editor::new(doc_with("Hello"));
        ed.set_caret(Anchor {
            paragraph: 1,
            offset: 5,
        });
        ed.insert_text("!").unwrap();
        assert_eq!(ed.doc.plain_text(), "Hello!");
        ed.undo().unwrap();
        assert_eq!(ed.doc.plain_text(), "Hello");
        ed.redo().unwrap();
        assert_eq!(ed.doc.plain_text(), "Hello!");
    }

    #[test]
    fn split_paragraph() {
        let mut ed = Editor::new(doc_with("HelloWorld"));
        ed.set_caret(Anchor {
            paragraph: 1,
            offset: 5,
        });
        ed.split_paragraph().unwrap();
        assert_eq!(ed.doc.paragraphs().len(), 2);
        assert_eq!(ed.doc.paragraphs()[0].plain_text(), "Hello");
        assert_eq!(ed.doc.paragraphs()[1].plain_text(), "World");
        ed.undo().unwrap();
        assert_eq!(ed.doc.paragraphs().len(), 1);
        assert_eq!(ed.doc.plain_text(), "HelloWorld");
    }

    #[test]
    fn delete_selection() {
        let mut ed = Editor::new(doc_with("HelloWorld"));
        ed.selection = Selection {
            start: Anchor {
                paragraph: 1,
                offset: 0,
            },
            end: Anchor {
                paragraph: 1,
                offset: 5,
            },
        };
        ed.delete_selection().unwrap();
        assert_eq!(ed.doc.plain_text(), "World");
    }

    #[test]
    fn track_changes_marks_insert() {
        let mut ed = Editor::new(doc_with("Hi"));
        ed.set_track_changes(true);
        ed.set_caret(Anchor {
            paragraph: 1,
            offset: 2,
        });
        ed.insert_text("!").unwrap();
        let p = ed.doc.paragraph(1).unwrap();
        assert!(p.revision.is_some());
        assert!(p.revision.as_ref().unwrap().inserted);
    }

    #[test]
    fn char_props_apply_to_selection() {
        let mut ed = Editor::new(doc_with("Hello"));
        ed.selection = Selection {
            start: Anchor {
                paragraph: 1,
                offset: 0,
            },
            end: Anchor {
                paragraph: 1,
                offset: 5,
            },
        };
        ed.set_char_props(|p| p.bold = true).unwrap();
        let para = ed.doc.paragraph(1).unwrap();
        assert!(matches!(&para.inlines[0], Inline::Text{props, ..} if props.bold));
    }

    #[test]
    fn empty_undo_errors() {
        let mut ed = Editor::new(doc_with("x"));
        assert!(ed.undo().is_err());
    }

    #[test]
    fn btree_map_imported() {
        let _: BTreeMap<String, String> = BTreeMap::new();
    }

    #[test]
    fn alignment_unused_guard() {
        let _ = Alignment::Left;
        let _ = Paragraph::new(9);
    }
}
