//! File-system safety layer of AuraWord (Rust side of "File / Backstage"):
//!  * `atomic_write` — unique temp file in the target directory, fsync, backup of the previous version
//!    (a failed backup ABORTS the save), replace with retries (Windows sharing violations / antivirus scanners);
//!  * `RecoveryStore` — AutoRecover storage in the per-user app-data directory. Every open document owns one
//!    checksummed recovery file; a clean close/save removes it, so any file found at start-up = unclean shutdown.
//!    Corrupted recovery files are detected (never loaded) and reported separately.
use serde::{Deserialize, Serialize};
use std::fs::{self, File, OpenOptions};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

static COUNTER: AtomicU64 = AtomicU64::new(0);
pub const MAX_FILE: u64 = 512 << 20;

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

pub fn read_limited(path: &Path) -> Result<Vec<u8>, FileError> {
    let meta = fs::metadata(path)
        .map_err(|e| FileError::Io(format!("Нет доступа к файлу «{}»: {e}", path.display())))?;
    if meta.len() > MAX_FILE {
        return Err(FileError::TooBig(meta.len()));
    }
    fs::read(path)
        .map_err(|e| FileError::Io(format!("Не удалось прочитать «{}»: {e}", path.display())))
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
    /// file names of recovery files that failed the integrity check (never loaded)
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
    pub fn write(
        &self,
        id: &str,
        title: &str,
        path: Option<&str>,
        payload: &[u8],
    ) -> Result<(), FileError> {
        let target = self.file(id)?;
        let meta = serde_json::to_vec(&RecoveryMeta {
            id: id.into(),
            title: title.chars().take(200).collect(),
            path: path.map(|s| s.to_string()),
            saved_at: now(),
        })
        .map_err(|e| FileError::Io(e.to_string()))?;
        let mut buf = Vec::with_capacity(payload.len() + meta.len() + 32);
        buf.extend_from_slice(MAGIC);
        buf.extend_from_slice(&(meta.len() as u32).to_le_bytes());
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
    fn parse(bytes: &[u8], name: &str) -> Result<(RecoveryMeta, Vec<u8>), FileError> {
        let bad = || FileError::Corrupt(name.into());
        if bytes.len() < 28 || &bytes[..8] != MAGIC {
            return Err(bad());
        }
        let ml = u32::from_le_bytes(bytes[8..12].try_into().unwrap()) as usize;
        let pl = u64::from_le_bytes(bytes[12..20].try_into().unwrap()) as usize;
        let sum = u64::from_le_bytes(bytes[20..28].try_into().unwrap());
        if bytes.len() != 28 + ml + pl {
            return Err(bad());
        }
        let (meta, payload) = bytes[28..].split_at(ml);
        if fnv1a(&[meta, payload]) != sum {
            return Err(bad());
        }
        let m: RecoveryMeta = serde_json::from_slice(meta).map_err(|_| bad())?;
        Ok((m, payload.to_vec()))
    }
    pub fn read(&self, id: &str) -> Result<(RecoveryMeta, Vec<u8>), FileError> {
        let f = self.file(id)?;
        let mut b = Vec::new();
        File::open(&f)?.take(MAX_FILE).read_to_end(&mut b)?;
        Self::parse(&b, &format!("{id}.awrec"))
    }
    pub fn remove(&self, id: &str) -> Result<(), FileError> {
        let f = self.file(id)?;
        match fs::remove_file(f) {
            Ok(()) => Ok(()),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
            Err(e) => Err(e.into()),
        }
    }
    pub fn list(&self) -> Result<RecoveryList, FileError> {
        let mut entries = vec![];
        let mut corrupt = vec![];
        for e in fs::read_dir(&self.dir)? {
            let e = e?;
            let name = e.file_name().to_string_lossy().into_owned();
            if !name.ends_with(".awrec") {
                continue;
            }
            match fs::read(e.path())
                .map_err(FileError::from)
                .and_then(|b| Self::parse(&b, &name))
            {
                Ok((m, _)) => entries.push(m),
                Err(_) => corrupt.push(name),
            }
        }
        entries.sort_by(|a, b| b.saved_at.cmp(&a.saved_at).then(a.id.cmp(&b.id)));
        Ok(RecoveryList { entries, corrupt })
    }
    /// delete recovery copies older than `max_age_secs`, keep at most `max_count` newest ones; corrupt files are always removed. Returns the number of deleted files.
    pub fn cleanup(&self, max_age_secs: u64, max_count: usize) -> Result<usize, FileError> {
        let l = self.list()?;
        let mut n = 0;
        let t = now();
        for c in &l.corrupt {
            if fs::remove_file(self.dir.join(c)).is_ok() {
                n += 1;
            }
        }
        for (i, m) in l.entries.iter().enumerate() {
            if i >= max_count || t.saturating_sub(m.saved_at) > max_age_secs {
                self.remove(&m.id)?;
                n += 1;
            }
        }
        Ok(n)
    }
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
        // a directory squatting on the backup name makes the backup impossible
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
        s.remove("doc-1").unwrap(); // idempotent
        assert_eq!(s.list().unwrap().entries.len(), 1);
    }
    #[test]
    fn corrupt_recovery_is_detected_and_never_loaded() {
        let dir = tmpdir("cor");
        let s = RecoveryStore::new(&dir).unwrap();
        s.write("a", "t", None, b"payload-payload").unwrap();
        let f = dir.join("a.awrec");
        let mut b = fs::read(&f).unwrap();
        let n = b.len();
        b[n - 3] ^= 0xff; // bit-flip in payload
        fs::write(&f, &b).unwrap();
        assert!(matches!(s.read("a"), Err(FileError::Corrupt(_))));
        fs::write(dir.join("trunc.awrec"), &b[..10]).unwrap();
        let l = s.list().unwrap();
        assert!(l.entries.is_empty());
        assert_eq!(l.corrupt.len(), 2);
        assert_eq!(s.cleanup(3600, 10).unwrap(), 2);
        assert!(s.list().unwrap().corrupt.is_empty());
    }
    #[test]
    fn recovery_ids_cannot_escape_the_directory() {
        let s = RecoveryStore::new(tmpdir("id")).unwrap();
        for bad in ["../x", "a/b", "a\\b", "", "a.b", &"x".repeat(65)] {
            assert!(
                matches!(s.write(bad, "t", None, b"x"), Err(FileError::BadId(_))),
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
