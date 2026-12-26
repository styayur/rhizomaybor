import type { SevenZipFactory, SevenZipInstance } from '7z-wasm';
import { withBasePath } from '../base-path';
import type { GeneratedFile } from './render-site';

type ArchiveFile = Pick<GeneratedFile, 'path' | 'content'>;

let browserFactoryPromise: Promise<SevenZipFactory> | null = null;

declare global {
  interface Window {
    SevenZip?: SevenZipFactory;
  }
}

async function getSevenZipFactory(): Promise<SevenZipFactory> {
  if (typeof window === 'undefined') {
    return (await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ '7z-wasm')).default;
  }
  if (window.SevenZip) return window.SevenZip;
  if (!browserFactoryPromise) {
    browserFactoryPromise = new Promise<SevenZipFactory>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = withBasePath('/vendor/7z/7zz.umd.js');
      script.async = true;
      script.onload = () => {
        if (window.SevenZip) resolve(window.SevenZip);
        else reject(new Error('The 7z WASM factory did not register.'));
      };
      script.onerror = () => reject(new Error('Could not load the 7z WASM runtime.'));
      document.head.appendChild(script);
    });
  }
  return browserFactoryPromise;
}
function toBytes(content: string | Uint8Array) {
  return typeof content === 'string' ? new TextEncoder().encode(content) : content;
}

function mkdirp(sevenZip: SevenZipInstance, directory: string) {
  const parts = directory.split('/').filter(Boolean);
  let current = '';
  for (const part of parts) {
    current += `/${part}`;
    try {
      sevenZip.FS.mkdir(current);
    } catch (error) {
      const stat = sevenZip.FS.stat(current);
      if (!sevenZip.FS.isDir(stat.mode)) throw error;
    }
  }
}

function safeArchivePath(path: string) {
  const normalized = path.replace(/\\/g, '/');
  if (normalized.split('/').some(part=>!part || part==='.' || part.endsWith('.') || part.endsWith(' ')) ||
      normalized.includes(':') || normalized.split('/').length>64) throw new Error('Unsafe archive path.');
  if (!normalized || normalized.includes('..') || normalized.includes('\0')) {
    throw new Error(`Unsafe archive path: ${path}`);
  }
  return normalized;
}

export type ArchiveFormat = '7z' | 'zip';

const archiveSuffix: Record<ArchiveFormat, string> = { '7z': '7z', zip: 'zip' };

export async function createArchive(files: ArchiveFile[], format: ArchiveFormat = '7z'): Promise<Uint8Array> {
  const SevenZip = await getSevenZipFactory();
  const sevenZip = await SevenZip({ noInitialRun: true, print: () => {}, printErr: () => {} });
  const root = '/rhizomaybor-project';
  sevenZip.FS.mkdir(root);

  for (const file of files) {
    const path = safeArchivePath(file.path);
    const absolute = `${root}/${path}`;
    const directory = absolute.slice(0, absolute.lastIndexOf('/'));
    if (directory) mkdirp(sevenZip, directory);
    sevenZip.FS.writeFile(absolute, toBytes(file.content));
  }

  // Both containers come from the same pinned 7-Zip WASM build, so a ZIP shares the
  // path-safety above and never becomes a second, unchecked publishing route.
  const archivePath = `/rhizomaybor.${archiveSuffix[format]}`;
  sevenZip.FS.chdir(root);
  sevenZip.callMain(['a', `-t${format}`, '-mx=5', archivePath, '.']);
  return new Uint8Array(sevenZip.FS.readFile(archivePath));
}

export type ExtractedArchiveFile = {
  path: string;
  bytes: Uint8Array;
};

export async function extractArchive(archiveBytes: Uint8Array): Promise<ExtractedArchiveFile[]> {
  const limit=256*1024*1024;
  if (archiveBytes.length>limit || ![55,122,188,175,39,28].every((byte,i)=>archiveBytes[i]===byte)) {
    throw new Error('Expected a 7z project up to 256 MiB.');
  }
  const SevenZip = await getSevenZipFactory();
  const listing:string[]=[];
  const sevenZip = await SevenZip({ noInitialRun:true, print:line=>{if(listing.length<120000)listing.push(line)}, printErr:()=>{} });
  const root = '/rhizomaybor-extract';
  const archivePath = '/rhizomaybor-input';
  sevenZip.FS.mkdir(root);
  sevenZip.FS.writeFile(archivePath, archiveBytes);
  if (sevenZip.callMain(['l','-t7z','-bd','-slt','-ba',archivePath])!==0 || listing.length>=120000) throw new Error('Cannot read archive directory.');
  let total=0, sizes=0;
  const names=new Set<string>();
  for(const line of listing) {
    if (line.startsWith('Path = ')) {
      const key=safeArchivePath(line.slice(7)).toLowerCase();
      if (names.has(key)) throw new Error('Duplicate archive path.');
      names.add(key);
    } else if(line.startsWith('Size = ')) {
      const size=Number(line.slice(7));
      if (!Number.isSafeInteger(size)||size<0)throw new Error('Invalid archive size.');
      total+=size;sizes++;
    } else if (/^(?:Encrypted = \+|Symbolic Link = |Hard Link = |Attributes = .* l[rwx-])/.test(line)) {
      throw new Error('Linked or encrypted entries cannot be imported.');
    }
  }
  if (!names.size || sizes!==names.size || names.size>10000 || total>limit) throw new Error('Invalid or oversized archive directory.');
  if (sevenZip.callMain(['x','-t7z','-bd',archivePath, '-o'+root, '-y'])!==0) throw new Error('Archive extraction failed.');

  const results: ExtractedArchiveFile[] = [];
  const walk = (directory: string, prefix = '') => {
    for (const name of sevenZip.FS.readdir(directory)) {
      if (name === '.' || name === '..') continue;
      const absolute = `${directory}/${name}`;
      const relative = safeArchivePath(prefix ? prefix+'/'+name : name);
      const stat = sevenZip.FS.lstat(absolute);
      if (sevenZip.FS.isLink(stat.mode)) throw new Error('Linked entries cannot be imported.');
      if (sevenZip.FS.isDir(stat.mode)) walk(absolute, relative);
      else results.push({ path: relative, bytes: new Uint8Array(sevenZip.FS.readFile(absolute)) });
    }
  };
  walk(root);
  return results.sort((a, b) => a.path.localeCompare(b.path));
}

export function textFromExtracted(files: ExtractedArchiveFile[], path: string): string | undefined {
  const file = files.find((candidate) => candidate.path === path);
  return file ? new TextDecoder().decode(file.bytes) : undefined;
}
