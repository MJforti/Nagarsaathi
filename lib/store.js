// Storage for news channels and news posts.
// On Vercel it keeps one private JSON file in Vercel Blob; locally it uses data.json.
const fs = require('fs');

const BLOB_KEY = 'nagarsaathi/data.json';
const empty = () => ({ channels: [], news: [] });

function fileStore(file) {
  return {
    kind: 'file',
    async read() {
      const data = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : empty();
      return { data, etag: null };
    },
    async write(data) {
      fs.writeFileSync(file, JSON.stringify(data, null, 2));
    }
  };
}

function blobStore() {
  const { get, put } = require('@vercel/blob');
  return {
    kind: 'blob',
    async read() {
      const r = await get(BLOB_KEY, { access: 'private', useCache: false });
      if (!r) return { data: empty(), etag: null };
      const text = await new Response(r.stream).text();
      return { data: text ? JSON.parse(text) : empty(), etag: r.blob.etag || r.headers.get('etag') };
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

  return { kind: backend.kind, read: async () => (await backend.read()).data, update };
}

module.exports = { createStore };
