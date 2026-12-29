//! File-system safety layer of AuraWord (Rust side of "File / Backstage"):
//!  * `atomic_write` — unique temp file in the target directory, fsync, backup of the previous version
//!    (a failed backup ABORTS the save), replace with retries (Windows sharing violations / antivirus scanners);
//!  * `RecoveryStore` — AutoRecover storage in the per-user app-data directory. Every open document owns one
//!    checksummed recovery file; a clean close/save removes it, so any file found at start-up = unclean shutdown.
//!    Corrupted recovery files are detected (never loaded), retained for possible manual inspection/recovery,
//!    and reported separately. Explicit deletion of corrupt files is a separate operation.
use serde::{Deserialize, Serialize};
use std::fs::{self, File, OpenOptions};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

static COUNTER: AtomicU64 = AtomicU64::new(0);
pub const MAX_FILE: u64 = 512 << 20;
const HEADER_LEN: usize = 28;

#[derive(Debug, PartialEq, Eq)]
pub enum FileError {
    NoParent(String),
    Io(String),
    BackupFailed(String),
    Verify(String),
    BadId(String),
    Corrupt(String),
    TooBig(u64),
}
impl std::fmt::Display for FileError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            FileError::NoParent(p) => write!(f, "Папка назначения не существует: {p}"),
            FileError::Io(e) => write!(f, "{e}"),
            FileError::BackupFailed(e) => write!(
                f,
                "Не удалось создать резервную копию предыдущей версии, сохранение отменено: {e}"
            ),
            FileError::Verify(e) => write!(f, "Проверка записанного файла не пройдена: {e}"),
            FileError::BadId(i) => write!(f, "Недопустимый идентификатор документа: {i}"),
            FileError::Corrupt(i) => write!(f, "Копия восстановления повреждена: {i}"),
            FileError::TooBig(n) => write!(f, "Файл слишком большой ({n} байт)"),
        }
    }
}
impl From<std::io::Error> for FileError {
    fn from(e: std::io::Error) -> Self {
        FileError::Io(e.to_string())
    }
}

fn unique_tmp(target: &Path) -> PathBuf {
    let dir = target
        .parent()
        .filter(|p| !p.as_os_str().is_empty())
        .unwrap_or_else(|| Path::new("."));
    let stem = target
        .file_name()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or_else(|| "doc".into());
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let n = COUNTER.fetch_add(1, Ordering::SeqCst);
    dir.join(format!(
        ".{stem}.{}.{nanos:x}.{n}.aw-tmp",
        std::process::id()
    ))
}

pub fn backup_path(target: &Path) -> PathBuf {
    let mut n = target.as_os_str().to_owned();
    n.push(".bak");
    PathBuf::from(n)
}

#[derive(Debug, PartialEq, Eq)]
pub struct WriteReport {
    pub bytes: u64,
    pub backup: Option<PathBuf>,
}

/// Crash-safe write: data is first written + fsync'ed to a uniquely named temp file next to the target,
/// the previous version is copied to `<name>.bak` (error ⇒ abort, target untouched), then the temp file replaces the target.
pub fn atomic_write(target: &Path, data: &[u8]) -> Result<WriteReport, FileError> {
    if data.len() as u64 > MAX_FILE {
        return Err(FileError::TooBig(data.len() as u64));
    }
    let parent = target.parent().filter(|p| !p.as_os_str().is_empty());
    if let Some(p) = parent {
        if !p.is_dir() {
            return Err(FileError::NoParent(p.display().to_string()));
        }
    }
    if target.is_dir() {
        return Err(FileError::Io(format!("«{}» — это папка", target.display())));
    }
    let tmp = unique_tmp(target);
    let cleanup = |e: FileError| {
        let _ = fs::remove_file(&tmp);
        e
    };
    {
        let mut f = OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&tmp)
            .map_err(|e| {
                FileError::Io(format!(
                    "Не удалось создать временный файл рядом с «{}»: {e}",
                    target.display()
                ))
            })?;
        f.write_all(data).map_err(|e| cleanup(e.into()))?;
        f.sync_all().map_err(|e| cleanup(e.into()))?;
    }
    let written = fs::metadata(&tmp).map_err(|e| cleanup(e.into()))?.len();
    if written != data.len() as u64 {
        return Err(cleanup(FileError::Verify(format!(
            "записано {written} из {} байт",
            data.len()
        ))));
    }
    let mut backup = None;
    if target.exists() {
        let b = backup_path(target);
        fs::copy(target, &b)
            .map_err(|e| cleanup(FileError::BackupFailed(format!("{}: {e}", b.display()))))?;
        backup = Some(b);
    }
    // std::fs::rename replaces an existing file on Windows (MoveFileExW + REPLACE_EXISTING); retry on transient sharing violations
    let mut last = None;
    for attempt in 0..6 {
        match fs::rename(&tmp, target) {
            Ok(()) => {
                last = None;
                break;
            }
            Err(e) => {
                last = Some(e);
                std::thread::sleep(Duration::from_millis(40 * (attempt + 1)));
            }
        }
    }
    if let Some(e) = last {
        return Err(cleanup(FileError::Io(format!(
            "Не удалось заменить «{}» (файл может быть открыт в другой программе): {e}",
            target.display()
        ))));
    }
    Ok(WriteReport {
        bytes: written,
        backup,
    })
}

/// TOCTOU-safe bounded read using a single opened File handle (`max_bytes + 1`).
pub fn read_limited_with_limit(path: &Path, max_bytes: u64) -> Result<Vec<u8>, FileError> {
    let f = File::open(path)
        .map_err(|e| FileError::Io(format!("Нет доступа к файлу «{}»: {e}", path.display())))?;
    let mut buf = Vec::new();
    f.take(max_bytes.saturating_add(1))
        .read_to_end(&mut buf)
        .map_err(|e| FileError::Io(format!("Не удалось прочитать «{}»: {e}", path.display())))?;
    if buf.len() as u64 > max_bytes {
        return Err(FileError::TooBig(buf.len() as u64));
    }
    Ok(buf)
}

pub fn read_limited(path: &Path) -> Result<Vec<u8>, FileError> {
    read_limited_with_limit(path, MAX_FILE)
}

/* ------------------------------------------------------------------ AutoRecover ------------------------------------------------------------------ */
const MAGIC: &[u8; 8] = b"AWREC001";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct RecoveryMeta {
    pub id: String,
    pub title: String,
    /// path of the original file, if the document had one
    pub path: Option<String>,
    pub saved_at: u64,
}

#[derive(Debug, Serialize, PartialEq, Eq)]
pub struct RecoveryList {
    pub entries: Vec<RecoveryMeta>,
    /// file names of recovery files that failed the integrity/size check (never loaded, never auto-deleted)
    pub corrupt: Vec<String>,
}

fn fnv1a(parts: &[&[u8]]) -> u64 {
    let mut h: u64 = 0xcbf29ce484222325;
    for p in parts {
        for b in *p {
            h ^= *b as u64;
            h = h.wrapping_mul(0x100000001b3);
        }
    }
    h
}
fn valid_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 64
        && id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
}
fn valid_corrupt_name(name: &str) -> bool {
    !name.is_empty()
        && name.ends_with(".awrec")
        && !name.contains('/')
        && !name.contains('\\')
        && !name.contains('\0')
        && !name.contains("..")
}
fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

pub struct RecoveryStore {
    dir: PathBuf,
}
impl RecoveryStore {
    pub fn new(dir: impl Into<PathBuf>) -> Result<Self, FileError> {
        let dir = dir.into();
        fs::create_dir_all(&dir)?;
        Ok(Self { dir })
    }
    fn file(&self, id: &str) -> Result<PathBuf, FileError> {
        if !valid_id(id) {
            return Err(FileError::BadId(id.chars().take(40).collect()));
        }
        Ok(self.dir.join(format!("{id}.awrec")))
    }
    pub fn write_with_limit(
        &self,
        id: &str,
        title: &str,
        path: Option<&str>,
        payload: &[u8],
        max_bytes: u64,
    ) -> Result<(), FileError> {
        let target = self.file(id)?;
        let meta = serde_json::to_vec(&RecoveryMeta {
            id: id.into(),
            title: title.chars().take(200).collect(),
            path: path.map(|s| s.to_string()),
            saved_at: now(),
        })
        .map_err(|e| FileError::Io(e.to_string()))?;
        let meta_len_u32 = u32::try_from(meta.len())
            .map_err(|_| FileError::TooBig(max_bytes.saturating_add(1)))?;
        let total = HEADER_LEN
            .checked_add(meta.len())
            .and_then(|v| v.checked_add(payload.len()))
            .ok_or_else(|| FileError::TooBig(max_bytes.saturating_add(1)))?;
        if total as u64 > max_bytes {
            return Err(FileError::TooBig(total as u64));
        }
        let mut buf = Vec::with_capacity(total);
        buf.extend_from_slice(MAGIC);
        buf.extend_from_slice(&meta_len_u32.to_le_bytes());
        buf.extend_from_slice(&(payload.len() as u64).to_le_bytes());
        buf.extend_from_slice(&fnv1a(&[&meta, payload]).to_le_bytes());
        buf.extend_from_slice(&meta);
        buf.extend_from_slice(payload);
        // recovery copies are replaced atomically too (a crash while autosaving must not destroy the previous copy)
        let tmp = unique_tmp(&target);
        let r = (|| -> Result<(), FileError> {
            let mut f = File::create(&tmp)?;
            f.write_all(&buf)?;
            f.sync_all()?;
            fs::rename(&tmp, &target)?;
            Ok(())
        })();
        if r.is_err() {
            let _ = fs::remove_file(&tmp);
        }
        r
    }
    pub fn write(
        &self,
        id: &str,
        title: &str,
        path: Option<&str>,
        payload: &[u8],
    ) -> Result<(), FileError> {
        self.write_with_limit(id, title, path, payload, MAX_FILE)
    }
    fn parse(bytes: &[u8], name: &str) -> Result<(RecoveryMeta, Vec<u8>), FileError> {
        let bad = || FileError::Corrupt(name.into());
        if bytes.len() < HEADER_LEN || &bytes[..8] != MAGIC {
            return Err(bad());
        }
        let ml = u32::from_le_bytes(bytes[8..12].try_into().map_err(|_| bad())?) as usize;
        let pl_u64 = u64::from_le_bytes(bytes[12..20].try_into().map_err(|_| bad())?);
        let pl = usize::try_from(pl_u64).map_err(|_| bad())?;
        let sum = u64::from_le_bytes(bytes[20..28].try_into().map_err(|_| bad())?);
        let expected = HEADER_LEN
            .checked_add(ml)
            .and_then(|v| v.checked_add(pl))
            .ok_or_else(bad)?;
        if bytes.len() != expected {
            return Err(bad());
        }
        let (meta, payload) = bytes[HEADER_LEN..].split_at(ml);
        if fnv1a(&[meta, payload]) != sum {
            return Err(bad());
        }
        let m: RecoveryMeta = serde_json::from_slice(meta).map_err(|_| bad())?;
        Ok((m, payload.to_vec()))
    }
    pub fn read_with_limit(
        &self,
        id: &str,
        max_bytes: u64,
    ) -> Result<(RecoveryMeta, Vec<u8>), FileError> {
        let f = self.file(id)?;
        let b = read_limited_with_limit(&f, max_bytes)?;
        Self::parse(&b, &format!("{id}.awrec"))
    }
    pub fn read(&self, id: &str) -> Result<(RecoveryMeta, Vec<u8>), FileError> {
        self.read_with_limit(id, MAX_FILE)
    }
    pub fn remove(&self, id: &str) -> Result<(), FileError> {
        let f = self.file(id)?;
        match fs::remove_file(f) {
            Ok(()) => Ok(()),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
            Err(e) => Err(e.into()),
        }
    }
    /// Explicitly delete a single corrupt recovery file by its file name (never called automatically on startup).
    pub fn remove_corrupt(&self, name: &str) -> Result<(), FileError> {
        if !valid_corrupt_name(name) {
            return Err(FileError::BadId(name.chars().take(40).collect()));
        }
        let target = self.dir.join(name);
        match fs::remove_file(target) {
            Ok(()) => Ok(()),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
            Err(e) => Err(e.into()),
        }
    }
    /// Explicitly delete all currently flagged corrupt recovery files.
    pub fn cleanup_corrupt(&self) -> Result<usize, FileError> {
        let l = self.list()?;
        let mut n = 0;
        for c in &l.corrupt {
            if self.remove_corrupt(c).is_ok() {
                n += 1;
            }
        }
        Ok(n)
    }
    pub fn list_with_limit(&self, max_bytes: u64) -> Result<RecoveryList, FileError> {
        let mut entries = vec![];
        let mut corrupt = vec![];
        for e in fs::read_dir(&self.dir)? {
            let e = e?;
            let name = e.file_name().to_string_lossy().into_owned();
            if !name.ends_with(".awrec") {
                continue;
            }
            match read_limited_with_limit(&e.path(), max_bytes)
                .and_then(|b| Self::parse(&b, &name))
            {
                Ok((m, _)) => entries.push(m),
                Err(_) => corrupt.push(name),
            }
        }
        entries.sort_by(|a, b| b.saved_at.cmp(&a.saved_at).then(a.id.cmp(&b.id)));
        corrupt.sort();
        Ok(RecoveryList { entries, corrupt })
    }
    pub fn list(&self) -> Result<RecoveryList, FileError> {
        self.list_with_limit(MAX_FILE)
    }
    /// Delete VALID recovery copies older than `max_age_secs` or beyond `max_count` newest ones.
    /// Corrupt files are NEVER deleted automatically so user recovery data cannot vanish silently.
    pub fn cleanup(&self, max_age_secs: u64, max_count: usize) -> Result<usize, FileError> {
        let l = self.list()?;
        let mut n = 0;
        let t = now();
        for (i, m) in l.entries.iter().enumerate() {
            if i >= max_count || t.saturating_sub(m.saved_at) > max_age_secs {
                self.remove(&m.id)?;
                n += 1;
            }
        }
        Ok(n)
    }
}

/// Remove stale entries inside an AuraWord-owned temp directory (e.g. `%LOCALAPPDATA%\app.auraword.desktop\Temp`).
/// Never removes `.lock` or `.awrec` files and ignores unreadable entries safely.
pub fn cleanup_stale_app_temp(dir: &Path, max_age_secs: u64) -> usize {
    let entries = match fs::read_dir(dir) {
        Ok(e) => e,
        Err(_) => return 0,
    };
    let now = SystemTime::now();
    let max_age = Duration::from_secs(max_age_secs);
    let mut removed = 0usize;
    for entry in entries.flatten() {
        let p = entry.path();
        let name = entry.file_name().to_string_lossy().to_string();
        if name.ends_with(".lock") || name.ends_with(".awrec") {
            continue;
        }
        let meta = match entry.metadata() {
            Ok(m) => m,
            Err(_) => continue,
        };
        let age = meta
            .modified()
            .ok()
            .and_then(|m| now.duration_since(m).ok())
            .unwrap_or_default();
        if age < max_age {
            continue;
        }
        let ok = if meta.is_dir() {
            fs::remove_dir_all(&p).is_ok()
        } else {
            fs::remove_file(&p).is_ok()
        };
        if ok {
            removed += 1;
        }
    }
    removed
}

#[cfg(test)]
mod tests {
    use super::*;
    fn tmpdir(tag: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!(
            "aw-test-{tag}-{}-{}",
            std::process::id(),
            COUNTER.fetch_add(1, Ordering::SeqCst)
        ));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        d
    }
    #[test]
    fn atomic_write_creates_replaces_and_backs_up() {
        let d = tmpdir("aw");
        let f = d.join("a.docx");
        let r = atomic_write(&f, b"one").unwrap();
        assert_eq!(r.backup, None);
        let r = atomic_write(&f, b"two!").unwrap();
        assert_eq!(fs::read(&f).unwrap(), b"two!");
        assert_eq!(fs::read(r.backup.unwrap()).unwrap(), b"one");
        let left: Vec<_> = fs::read_dir(&d)
            .unwrap()
            .map(|e| e.unwrap().file_name().to_string_lossy().into_owned())
            .filter(|n| n.ends_with(".aw-tmp"))
            .collect();
        assert!(left.is_empty(), "temp files left: {left:?}");
    }
    #[test]
    fn missing_dir_and_directory_target_are_errors() {
        let d = tmpdir("err");
        assert!(matches!(
            atomic_write(&d.join("nope").join("a.docx"), b"x"),
            Err(FileError::NoParent(_))
        ));
        assert!(matches!(atomic_write(&d, b"x"), Err(FileError::Io(_))));
    }
    #[test]
    fn backup_failure_aborts_and_keeps_original() {
        let d = tmpdir("bak");
        let f = d.join("a.docx");
        fs::write(&f, b"orig").unwrap();
        fs::create_dir(backup_path(&f)).unwrap();
        assert!(matches!(
            atomic_write(&f, b"new"),
            Err(FileError::BackupFailed(_))
        ));
        assert_eq!(fs::read(&f).unwrap(), b"orig");
        assert!(fs::read_dir(&d).unwrap().all(|e| !e
            .unwrap()
            .file_name()
            .to_string_lossy()
            .ends_with(".aw-tmp")));
    }
    #[test]
    fn parallel_writes_use_distinct_temp_names() {
        let d = tmpdir("par");
        let f = d.join("p.docx");
        let a: std::collections::HashSet<_> = (0..200).map(|_| unique_tmp(&f)).collect();
        assert_eq!(a.len(), 200);
        let hs: Vec<_> = (0..8)
            .map(|i| {
                let f = f.clone();
                std::thread::spawn(move || {
                    for _ in 0..5 {
                        let _ = atomic_write(&f, format!("writer-{i}").as_bytes());
                    }
                })
            })
            .collect();
        for h in hs {
            h.join().unwrap();
        }
        assert!(fs::read_to_string(&f).unwrap().starts_with("writer-"));
    }
    #[test]
    fn read_limited_enforces_exact_boundary_without_toctou() {
        let d = tmpdir("lim");
        let f = d.join("data.bin");
        fs::write(&f, b"12345").unwrap();
        assert_eq!(read_limited_with_limit(&f, 5).unwrap(), b"12345");
        assert!(matches!(
            read_limited_with_limit(&f, 4),
            Err(FileError::TooBig(_))
        ));
    }
    #[test]
    fn recovery_roundtrip_list_remove() {
        let s = RecoveryStore::new(tmpdir("rec")).unwrap();
        s.write(
            "doc-1",
            "Отчёт",
            Some("C:\\a.docx"),
            b"{\"html\":\"<p>x</p>\"}",
        )
        .unwrap();
        s.write("doc_2", "Без имени", None, b"zz").unwrap();
        let l = s.list().unwrap();
        assert_eq!(l.entries.len(), 2);
        assert!(l.corrupt.is_empty());
        let (m, p) = s.read("doc-1").unwrap();
        assert_eq!(m.title, "Отчёт");
        assert_eq!(m.path.as_deref(), Some("C:\\a.docx"));
        assert_eq!(p, b"{\"html\":\"<p>x</p>\"}");
        s.remove("doc-1").unwrap();
        s.remove("doc-1").unwrap();
        assert_eq!(s.list().unwrap().entries.len(), 1);
    }
    #[test]
    fn recovery_write_and_read_enforce_size_limits() {
        let s = RecoveryStore::new(tmpdir("rec-lim")).unwrap();
        assert!(matches!(
            s.write_with_limit("big", "t", None, b"0123456789abcdef", 64),
            Err(FileError::TooBig(_))
        ));
        s.write_with_limit("ok", "t", None, b"payload", 1024)
            .unwrap();
        assert!(matches!(
            s.read_with_limit("ok", 32),
            Err(FileError::TooBig(_))
        ));
        let l = s.list_with_limit(32).unwrap();
        assert!(l.entries.is_empty());
        assert_eq!(l.corrupt, vec!["ok.awrec".to_string()]);
    }
    #[test]
    fn recovery_header_rejects_overflow_and_truncation() {
        let mut forged = vec![0u8; HEADER_LEN];
        forged[..8].copy_from_slice(MAGIC);
        forged[8..12].copy_from_slice(&u32::MAX.to_le_bytes());
        forged[12..20].copy_from_slice(&u64::MAX.to_le_bytes());
        assert!(matches!(
            RecoveryStore::parse(&forged, "forged.awrec"),
            Err(FileError::Corrupt(_))
        ));
        assert!(matches!(
            RecoveryStore::parse(&forged[..10], "trunc.awrec"),
            Err(FileError::Corrupt(_))
        ));
    }
    #[test]
    fn corrupt_recovery_is_detected_retained_on_cleanup_and_explicitly_removable() {
        let dir = tmpdir("cor");
        let s = RecoveryStore::new(&dir).unwrap();
        s.write("a", "t", None, b"payload-payload").unwrap();
        let f = dir.join("a.awrec");
        let mut b = fs::read(&f).unwrap();
        let n = b.len();
        b[n - 3] ^= 0xff;
        fs::write(&f, &b).unwrap();
        assert!(matches!(s.read("a"), Err(FileError::Corrupt(_))));
        fs::write(dir.join("trunc.awrec"), &b[..10]).unwrap();
        let l = s.list().unwrap();
        assert!(l.entries.is_empty());
        assert_eq!(l.corrupt.len(), 2);
        // Automatic cleanup MUST NOT delete corrupt recovery files.
        assert_eq!(s.cleanup(3600, 10).unwrap(), 0);
        assert_eq!(s.list().unwrap().corrupt.len(), 2);
        assert!(dir.join("a.awrec").exists());
        assert!(dir.join("trunc.awrec").exists());
        // Explicit corrupt deletion removes them safely.
        assert_eq!(s.cleanup_corrupt().unwrap(), 2);
        assert!(s.list().unwrap().corrupt.is_empty());
    }
    #[test]
    fn recovery_ids_and_corrupt_names_cannot_escape_the_directory() {
        let s = RecoveryStore::new(tmpdir("id")).unwrap();
        for bad in ["../x", "a/b", "a\\b", "", "a.b", &"x".repeat(65)] {
            assert!(
                matches!(s.write(bad, "t", None, b"x"), Err(FileError::BadId(_))),
                "{bad}"
            );
        }
        for bad in ["../a.awrec", "sub/a.awrec", "a.txt", "a\\b.awrec"] {
            assert!(
                matches!(s.remove_corrupt(bad), Err(FileError::BadId(_))),
                "{bad}"
            );
        }
    }
    #[test]
    fn cleanup_keeps_newest_and_drops_excess() {
        let s = RecoveryStore::new(tmpdir("cl")).unwrap();
        for i in 0..5 {
            s.write(&format!("d{i}"), "t", None, b"x").unwrap();
        }
        assert_eq!(s.cleanup(3600, 3).unwrap(), 2);
        assert_eq!(s.list().unwrap().entries.len(), 3);
    }
}
