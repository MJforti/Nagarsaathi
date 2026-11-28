// Storage for news channels, news, service listings and blood/help forms.
// On Vercel it keeps one private JSON file (plus listing photos) in Vercel Blob;
// locally it uses data.json and an uploads/ folder.
const fs = require('fs');
const path = require('path');

const BLOB_KEY = 'nagarsaathi/data.json';
const PHOTO_PREFIX = 'nagarsaathi/photos/';
const empty = () => ({ channels: [], news: [], listings: [], welfare: [] });
const withDefaults = (data) => Object.assign(empty(), data || {});

function fileStore(file) {
  const photoDir = path.join(path.dirname(file), 'uploads');
  return {
    kind: 'file',
    async read() {
      const data = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : empty();
      return { data: withDefaults(data), etag: null };
    },
    async write(data) {
      fs.writeFileSync(file, JSON.stringify(data, null, 2));
    },
    async savePhoto(name, buffer) {
      fs.mkdirSync(photoDir, { recursive: true });
      fs.writeFileSync(path.join(photoDir, name), buffer);
    },
    async readPhoto(name) {
      const p = path.join(photoDir, name);
      return fs.existsSync(p) ? { stream: fs.createReadStream(p) } : null;
    },
    async deletePhotos(names) {
      for (const n of names) { try { fs.unlinkSync(path.join(photoDir, n)); } catch {} }
    }
  };
}

function blobStore() {
  const { get, put, del } = require('@vercel/blob');
  const { Readable } = require('stream');
  return {
    kind: 'blob',
    async read() {
      const r = await get(BLOB_KEY, { access: 'private', useCache: false });
      if (!r) return { data: empty(), etag: null };
      const text = await new Response(r.stream).text();
      return { data: withDefaults(text ? JSON.parse(text) : null), etag: r.blob.etag || r.headers.get('etag') };
    },
    async write(data, etag) {
      await put(BLOB_KEY, JSON.stringify(data), {
        access: 'private',
        contentType: 'application/json',
        addRandomSuffix: false,
        allowOverwrite: true,
        cacheControlMaxAge: 60,
        ...(etag ? { ifMatch: etag } : {})
      });
    },
    async savePhoto(name, buffer, contentType) {
      await put(PHOTO_PREFIX + name, buffer, { access: 'private', contentType, addRandomSuffix: false, allowOverwrite: true });
    },
    async readPhoto(name) {
      const r = await get(PHOTO_PREFIX + name, { access: 'private' });
      return r ? { stream: Readable.fromWeb(r.stream) } : null;
    },
    async deletePhotos(names) {
      if (names.length) await del(names.map(n => PHOTO_PREFIX + n)).catch(() => {});
    }
  };
}

function createStore({ file }) {
  const backend = process.env.BLOB_READ_WRITE_TOKEN ? blobStore() : fileStore(file);

  // Read, change and write back. With Blob, the write only succeeds if nobody else
  // wrote in between (ETag check); otherwise it re-reads and tries again.
  async function update(mutate) {
    for (let attempt = 0; attempt < 4; attempt++) {
      const { data, etag } = await backend.read();
      const result = mutate(data);
      if (result && result.error) return result;
      try {
        await backend.write(data, etag);
        return result;
      } catch (e) {
        const conflict = e && (e.name === 'BlobPreconditionFailedError' || /precondition/i.test(e.message || ''));
        if (!conflict || attempt === 3) throw e;
      }
    }
  }

  return {
    kind: backend.kind,
    read: async () => (await backend.read()).data,
    update,
    savePhoto: backend.savePhoto,
    readPhoto: backend.readPhoto,
    deletePhotos: backend.deletePhotos
  };
}

module.exports = { createStore };
