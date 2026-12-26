use std::{
    fs::{self, File},
    io::{self, ErrorKind, Write},
    path::{Path, PathBuf},
    sync::atomic::{AtomicU64, Ordering},
};

const PRIMARY: &str = ".rhizomaybor/project.json";
const MIRROR: &str = "rhizomaybor.project.json";
const CONFLICT: &str =
    "Project files changed or disagree. Reopen and review both files, or save to a new folder.";

pub fn checked(root: &Path, relative: &Path) -> Result<PathBuf, String> {
    if !root.is_absolute() {
        return Err("Choose an absolute project directory.".into());
    }
    let mut path = root.to_owned();
    for item in relative {
        path.push(item);
        match fs::symlink_metadata(&path) {
            Ok(info) => {
                #[cfg(windows)]
                let linked = std::os::windows::fs::MetadataExt::file_attributes(&info) & 0x400 != 0;
                #[cfg(not(windows))]
                let linked = info.is_symlink();
                if linked {
                    return Err("Project paths cannot contain links or junctions.".into());
                }
            }
            Err(e) if e.kind() == ErrorKind::NotFound => (),
            Err(e) => return Err(e.to_string()),
        }
    }
    Ok(path)
}

struct Staged(PathBuf);
impl Drop for Staged {
    fn drop(&mut self) {
        let _ = fs::remove_file(&self.0);
    }
}
fn stage(target: &Path, data: &[u8]) -> io::Result<Staged> {
    static NEXT: AtomicU64 = AtomicU64::new(0);
    let path = target.with_file_name(format!(
        ".rhizo-{}-{}.tmp",
        std::process::id(),
        NEXT.fetch_add(1, Ordering::Relaxed)
    ));
    let mut file = File::create_new(&path)?;
    let staged = Staged(path);
    file.write_all(data)?;
    file.sync_all()?;
    Ok(staged)
}
pub fn replace(target: &Path, data: &[u8]) -> io::Result<()> {
    let staged = stage(target, data)?;
    fs::rename(&staged.0, target)
}

fn read(path: &Path) -> Result<Option<String>, String> {
    match fs::read_to_string(path) {
        Ok(data) => Ok(Some(data)),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(None),
        Err(e) => Err(format!("Could not read project: {e}")),
    }
}

pub fn load(root: &Path) -> Result<String, String> {
    let primary = read(&checked(root, PRIMARY.as_ref())?)?;
    let mirror = read(&checked(root, MIRROR.as_ref())?)?;
    if primary.is_some() && mirror.is_some() && primary != mirror {
        return Err(CONFLICT.into());
    }
    primary
        .or(mirror)
        .ok_or_else(|| "No project file in this folder.".into())
}

pub fn save(root: &Path, json: &str, expected: Option<&str>) -> Result<String, String> {
    let primary = checked(root, PRIMARY.as_ref())?;
    let mirror = checked(root, MIRROR.as_ref())?;
    let dir = primary.parent().unwrap();
    let io_error = |e: io::Error| format!("Save failed. Check disk space and permissions. {e}");
    fs::create_dir_all(dir).map_err(io_error)?;
    let lock = File::options()
        .create(true)
        .truncate(false)
        .read(true)
        .write(true)
        .open(checked(root, ".rhizomaybor/save.lock".as_ref())?)
        .map_err(io_error)?;
    lock.try_lock()
        .map_err(|_| "Another save is in progress.")?;
    let a = stage(&primary, json.as_bytes()).map_err(io_error)?;
    let b = stage(&mirror, json.as_bytes()).map_err(io_error)?;
    let previous = read(&primary)?;
    let other = read(&mirror)?;
    if previous.as_deref().or(other.as_deref()) != expected
        || other.as_deref().is_some_and(|text| Some(text) != expected)
    {
        return Err(CONFLICT.into());
    }
    if let Some(old) = expected {
        replace(
            &checked(root, ".rhizomaybor/previous.json".as_ref())?,
            old.as_bytes(),
        )
        .map_err(io_error)?;
    }
    // Neither destination is truncated. Interruptions between the two renames
    // leave complete but different files. Refuse to pick a winner on next open.
    let rollback = previous
        .as_ref()
        .map(|text| stage(&primary, text.as_bytes()))
        .transpose()
        .map_err(io_error)?;
    if read(&primary)? != previous || read(&mirror)? != other {
        return Err(CONFLICT.into());
    }
    fs::rename(&a.0, &primary).map_err(io_error)?;
    let commit = match read(&mirror) {
        Ok(current) if current == other => fs::rename(&b.0, &mirror).map_err(io_error),
        _ => Err(CONFLICT.into()),
    };
    if let Err(error) = commit {
        if read(&primary)?.as_deref() != Some(json) {
            return Err(CONFLICT.into());
        }
        match rollback {
            Some(file) => fs::rename(&file.0, &primary),
            None => fs::remove_file(&primary),
        }
        .map_err(|e| format!("{CONFLICT} Rollback failed: {e}"))?;
        return Err(error);
    }
    Ok(primary.to_string_lossy().into_owned())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn protects_the_last_save_and_external_edits() {
        let root = std::env::temp_dir().join(format!("rhizo-save-{}", std::process::id()));
        fs::create_dir(&root).unwrap();
        save(&root, "one", None).unwrap();
        assert!(save(&root, "stale", None).is_err());
        save(&root, "two", Some("one")).unwrap();
        assert_eq!(load(&root).unwrap(), "two");
        assert_eq!(
            fs::read_to_string(root.join(".rhizomaybor/previous.json")).unwrap(),
            "one"
        );
        let temp = stage(&root.join(PRIMARY), b"truncated").unwrap();
        assert_eq!(load(&root).unwrap(), "two");
        drop(temp);
        for path in [PRIMARY, MIRROR] {
            fs::write(root.join(path), "external").unwrap();
            assert!(save(&root, "three", Some("two")).is_err());
            assert!(load(&root).is_err());
            assert_eq!(fs::read_to_string(root.join(path)).unwrap(), "external");
            fs::write(root.join(path), "two").unwrap();
        }
        #[cfg(windows)]
        for name in [PRIMARY, MIRROR] {
            let file = root.join(name);
            let old = fs::metadata(&file).unwrap().permissions();
            let mut readonly = old.clone();
            readonly.set_readonly(true);
            fs::set_permissions(&file, readonly).unwrap();
            assert!(save(&root, "three", Some("two")).is_err());
            assert_eq!(load(&root).unwrap(), "two");
            fs::set_permissions(&file, old).unwrap();
        }
        fs::remove_dir_all(root).unwrap();
    }
}
