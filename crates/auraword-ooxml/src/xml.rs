//! A small XML DOM parser/serializer sufficient for Office Open XML parts.
//!
//! Handles prologs, comments, CDATA, DOCTYPE, namespaces as literal prefixes
//! (we keep `w:p` style names intact), entity references and numeric
//! character references. Serialization escapes text/attribute values.

use std::fmt;

#[derive(Debug, Clone, PartialEq)]
pub struct Element {
    pub name: String,
    pub attrs: Vec<(String, String)>,
    pub children: Vec<Node>,
}

#[derive(Debug, Clone, PartialEq)]
pub enum Node {
    Element(Element),
    Text(String),
}

#[derive(Debug)]
pub struct XmlError(pub String);

impl fmt::Display for XmlError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "xml: {}", self.0)
    }
}

impl std::error::Error for XmlError {}

impl Element {
    pub fn new(name: &str) -> Element {
        Element {
            name: name.to_string(),
            attrs: Vec::new(),
            children: Vec::new(),
        }
    }

    pub fn attr(&self, name: &str) -> Option<&str> {
        self.attrs
            .iter()
            .find(|(n, _)| n == name)
            .map(|(_, v)| v.as_str())
    }

    pub fn set_attr(&mut self, name: &str, value: &str) {
        if let Some(pair) = self.attrs.iter_mut().find(|(n, _)| n == name) {
            pair.1 = value.to_string();
        } else {
            self.attrs.push((name.to_string(), value.to_string()));
        }
    }

    /// Local name (after the prefix colon).
    pub fn local(&self) -> &str {
        match self.name.rfind(':') {
            Some(i) => &self.name[i + 1..],
            None => &self.name,
        }
    }

    pub fn child(&self, local: &str) -> Option<&Element> {
        self.children.iter().find_map(|n| match n {
            Node::Element(e) if e.local() == local => Some(e),
            _ => None,
        })
    }

    pub fn children_named<'a>(&'a self, local: &'a str) -> impl Iterator<Item = &'a Element> + 'a {
        self.children.iter().filter_map(move |n| match n {
            Node::Element(e) if e.local() == local => Some(e),
            _ => None,
        })
    }

    pub fn element_children(&self) -> impl Iterator<Item = &Element> {
        self.children.iter().filter_map(|n| match n {
            Node::Element(e) => Some(e),
            _ => None,
        })
    }

    pub fn push_child(&mut self, el: Element) {
        self.children.push(Node::Element(el));
    }

    pub fn push_text(&mut self, text: &str) {
        if !text.is_empty() {
            self.children.push(Node::Text(text.to_string()));
        }
    }

    /// All descendant text concatenated.
    pub fn text_content(&self) -> String {
        let mut s = String::new();
        for n in &self.children {
            match n {
                Node::Text(t) => s.push_str(t),
                Node::Element(e) => s.push_str(&e.text_content()),
            }
        }
        s
    }

    pub fn serialize(&self) -> String {
        let mut out = String::new();
        self.write_to(&mut out);
        out
    }

    fn write_to(&self, out: &mut String) {
        out.push('<');
        out.push_str(&self.name);
        for (n, v) in &self.attrs {
            out.push(' ');
            out.push_str(n);
            out.push_str("=\"");
            out.push_str(&escape_attr(v));
            out.push('"');
        }
        if self.children.is_empty() {
            out.push_str("/>");
            return;
        }
        out.push('>');
        for n in &self.children {
            match n {
                Node::Text(t) => out.push_str(&escape_text(t)),
                Node::Element(e) => e.write_to(out),
            }
        }
        out.push_str("</");
        out.push_str(&self.name);
        out.push('>');
    }
}

pub fn escape_text(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for c in s.chars() {
        match c {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            _ => out.push(c),
        }
    }
    out
}

pub fn escape_attr(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for c in s.chars() {
        match c {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            _ => out.push(c),
        }
    }
    out
}

fn decode_entities(s: &str) -> String {
    if !s.contains('&') {
        return s.to_string();
    }
    let mut out = String::with_capacity(s.len());
    let mut chars = s.chars().peekable();
    while let Some(c) = chars.next() {
        if c != '&' {
            out.push(c);
            continue;
        }
        let mut ent = String::new();
        let mut closed = false;
        for c2 in chars.by_ref() {
            if c2 == ';' {
                closed = true;
                break;
            }
            ent.push(c2);
            if ent.len() > 12 {
                break;
            }
        }
        if !closed {
            out.push('&');
            out.push_str(&ent);
            continue;
        }
        match ent.as_str() {
            "amp" => out.push('&'),
            "lt" => out.push('<'),
            "gt" => out.push('>'),
            "quot" => out.push('"'),
            "apos" => out.push('\''),
            _ => {
                if let Some(hex) = ent.strip_prefix("#x").or_else(|| ent.strip_prefix("#X")) {
                    if let Ok(n) = u32::from_str_radix(hex, 16) {
                        if let Some(ch) = char::from_u32(n) {
                            out.push(ch);
                            continue;
                        }
                    }
                    out.push('&');
                    out.push_str(&ent);
                    out.push(';');
                } else if let Some(dec) = ent.strip_prefix('#') {
                    if let Ok(n) = dec.parse::<u32>() {
                        if let Some(ch) = char::from_u32(n) {
                            out.push(ch);
                            continue;
                        }
                    }
                    out.push('&');
                    out.push_str(&ent);
                    out.push(';');
                } else {
                    out.push('&');
                    out.push_str(&ent);
                    out.push(';');
                }
            }
        }
    }
    out
}

struct Parser<'a> {
    s: &'a str,
    pos: usize,
}

impl<'a> Parser<'a> {
    fn rest(&self) -> &'a str {
        &self.s[self.pos..]
    }
    fn starts(&self, pat: &str) -> bool {
        self.rest().starts_with(pat)
    }
    fn bump(&mut self, n: usize) {
        self.pos += n;
    }
    fn skip_ws(&mut self) {
        while let Some(c) = self.rest().chars().next() {
            if c.is_whitespace() {
                self.pos += c.len_utf8();
            } else {
                break;
            }
        }
    }
    fn read_name(&mut self) -> Result<String, XmlError> {
        let start = self.pos;
        while let Some(c) = self.rest().chars().next() {
            if c.is_alphanumeric() || matches!(c, '_' | '-' | '.' | ':') {
                self.pos += c.len_utf8();
            } else {
                break;
            }
        }
        if self.pos == start {
            return Err(XmlError(format!(
                "expected name at byte {} in {:?}",
                self.pos,
                &self.rest().chars().take(16).collect::<String>()
            )));
        }
        Ok(self.s[start..self.pos].to_string())
    }

    fn parse_element(&mut self) -> Result<Element, XmlError> {
        // assumes '<' at pos and next char is a name start
        self.bump(1);
        let name = self.read_name()?;
        let mut el = Element::new(&name);
        loop {
            self.skip_ws();
            if self.starts("/>") {
                self.bump(2);
                return Ok(el);
            }
            if self.starts(">") {
                self.bump(1);
                break;
            }
            if self.rest().is_empty() {
                return Err(XmlError(format!("unterminated element <{}>", name)));
            }
            let aname = self.read_name()?;
            self.skip_ws();
            let mut avalue = String::new();
            if self.starts("=") {
                self.bump(1);
                self.skip_ws();
                let quote = self
                    .rest()
                    .chars()
                    .next()
                    .ok_or(XmlError("missing attr quote".into()))?;
                if quote != '"' && quote != '\'' {
                    return Err(XmlError("attr value must be quoted".into()));
                }
                self.bump(1);
                match self.rest().find(quote) {
                    Some(end) => {
                        avalue = decode_entities(&self.rest()[..end]);
                        self.pos += end + 1;
                    }
                    None => return Err(XmlError("unterminated attr value".into())),
                }
            }
            el.attrs.push((aname, avalue));
        }
        // children
        loop {
            if self.rest().is_empty() {
                return Err(XmlError(format!("unterminated element <{}>", name)));
            }
            if self.starts("</") {
                self.bump(2);
                let close = self.read_name()?;
                self.skip_ws();
                if !self.starts(">") {
                    return Err(XmlError("expected > in closing tag".into()));
                }
                self.bump(1);
                if close != name {
                    return Err(XmlError(format!(
                        "mismatched closing tag: expected {}, got {}",
                        name, close
                    )));
                }
                return Ok(el);
            } else if self.starts("<!--") {
                match self.rest().find("-->") {
                    Some(end) => self.pos += end + 3,
                    None => return Err(XmlError("unterminated comment".into())),
                }
            } else if self.starts("<![CDATA[") {
                self.bump(9);
                match self.rest().find("]]>") {
                    Some(end) => {
                        let text = self.rest()[..end].to_string();
                        el.push_text(&text);
                        self.pos += end + 3;
                    }
                    None => return Err(XmlError("unterminated CDATA".into())),
                }
            } else if self.starts("<?") {
                match self.rest().find("?>") {
                    Some(end) => self.pos += end + 2,
                    None => return Err(XmlError("unterminated PI".into())),
                }
            } else if self.starts("<!") {
                // DOCTYPE and friends: skip to '>' (no internal subset support).
                match self.rest().find('>') {
                    Some(end) => self.pos += end + 1,
                    None => return Err(XmlError("unterminated declaration".into())),
                }
            } else if self.starts("<") {
                let child = self.parse_element()?;
                el.push_child(child);
            } else {
                let end = self.rest().find('<').unwrap_or(self.rest().len());
                let raw = &self.rest()[..end];
                let text = decode_entities(raw);
                if !text.trim().is_empty() || text.contains('\n') == false {
                    if !text.is_empty() {
                        el.push_text(&text);
                    }
                }
                self.pos += end;
            }
        }
    }
}

/// Parse an XML document; returns the root element.
pub fn parse(input: &str) -> Result<Element, XmlError> {
    let mut p = Parser { s: input, pos: 0 };
    // skip prolog/misc before root
    loop {
        p.skip_ws();
        if p.starts("<?") {
            match p.rest().find("?>") {
                Some(end) => p.pos += end + 2,
                None => return Err(XmlError("unterminated prolog".into())),
            }
        } else if p.starts("<!--") {
            match p.rest().find("-->") {
                Some(end) => p.pos += end + 3,
                None => return Err(XmlError("unterminated comment".into())),
            }
        } else if p.starts("<!") {
            match p.rest().find('>') {
                Some(end) => p.pos += end + 1,
                None => return Err(XmlError("unterminated declaration".into())),
            }
        } else {
            break;
        }
    }
    p.parse_element()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parse_and_serialize() {
        let xml = r#"<w:p w:rsidR="00"><w:r><w:t xml:space="preserve">a &amp; b</w:t></w:r><w:br/></w:p>"#;
        let el = parse(xml).unwrap();
        assert_eq!(el.local(), "p");
        assert_eq!(el.text_content(), "a & b");
        let out = el.serialize();
        assert!(out.contains("a &amp; b"), "{}", out);
        assert!(out.contains("<w:br/>"));
    }

    #[test]
    fn children_named() {
        let el = parse("<r><a>1</a><b>2</b><a>3</a></r>").unwrap();
        assert_eq!(el.children_named("a").count(), 2);
        assert_eq!(el.child("b").unwrap().text_content(), "2");
    }

    #[test]
    fn numeric_entities() {
        assert_eq!(decode_entities("&#65;&#x42;"), "AB");
    }

    #[test]
    fn cdata() {
        let el = parse("<a><![CDATA[x<y]]></a>").unwrap();
        assert_eq!(el.text_content(), "x<y");
    }
}
