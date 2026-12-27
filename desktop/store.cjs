const fs = require('fs');
const path = require('path');

function rows(db, sql, params = []) {
  const statement = db.prepare(sql);
  statement.bind(params);
  const result = [];
  while (statement.step()) {
    result.push(statement.getAsObject());
  }
  statement.free();
  return result;
}

async function openStore(file, wasmDir) {
  const initSqlJs = require('./vendor/sql-wasm.cjs');
  const SQL = await initSqlJs({
    locateFile: (name) => path.join(wasmDir, name),
  });
  const db = fs.existsSync(file) ? new SQL.Database(fs.readFileSync(file)) : new SQL.Database();
  db.run(`
    CREATE TABLE IF NOT EXISTS resources (
      resource_type TEXT NOT NULL,
      id TEXT NOT NULL,
      json TEXT NOT NULL,
      PRIMARY KEY (resource_type, id)
    );
    CREATE TABLE IF NOT EXISTS outbox (
      id TEXT PRIMARY KEY,
      created_at TEXT NOT NULL,
      json TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS id_map (
      local_id TEXT PRIMARY KEY,
      resource_type TEXT NOT NULL,
      server_id TEXT NOT NULL
    );
  `);

  const persist = () => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, Buffer.from(db.export()));
  };

  const meta = (key) => rows(db, 'SELECT value FROM meta WHERE key = ?', [key])[0]?.value;

  const setMeta = (key, value) => {
    db.run('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', [key, value]);
    persist();
  };

  if (!meta('deviceCode')) {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    setMeta('deviceCode', code);
  }
  if (!meta('online')) {
    setMeta('online', 'true');
  }

  return {
    deviceCode: () => meta('deviceCode'),
    status: () => {
      const items = rows(db, 'SELECT json FROM outbox').map((row) => JSON.parse(row.json));
      return {
        online: meta('online') !== 'false',
        pending: items.filter((item) => item.status === 'pending').length,
        conflicts: items.filter((item) => item.status === 'conflict').length,
        deviceCode: meta('deviceCode'),
        lastSync: meta('lastSync'),
      };
    },
    setOnline: (online) => setMeta('online', online ? 'true' : 'false'),
    getMeta: (key) => meta(key),
    setMeta,
    upsert: (resource) => {
      if (!resource?.resourceType || !resource?.id) {
        return;
      }
      db.run('INSERT OR REPLACE INTO resources (resource_type, id, json) VALUES (?, ?, ?)', [
        resource.resourceType,
        resource.id,
        JSON.stringify(resource),
      ]);
      persist();
    },
    get: (resourceType, id) => {
      const json = rows(db, 'SELECT json FROM resources WHERE resource_type = ? AND id = ?', [resourceType, id])[0]?.json;
      return json ? JSON.parse(json) : undefined;
    },
    list: (resourceType) => rows(db, 'SELECT json FROM resources WHERE resource_type = ?', [resourceType]).map((row) => JSON.parse(row.json)),
    enqueue: (item) => {
      db.run('INSERT OR REPLACE INTO outbox (id, created_at, json) VALUES (?, ?, ?)', [
        item.id,
        item.createdAt,
        JSON.stringify(item),
      ]);
      persist();
    },
    outbox: () => rows(db, 'SELECT json FROM outbox ORDER BY created_at ASC').map((row) => JSON.parse(row.json)),
    updateOutbox: (item) => {
      db.run('UPDATE outbox SET json = ? WHERE id = ?', [JSON.stringify(item), item.id]);
      persist();
    },
    removeOutbox: (id) => {
      db.run('DELETE FROM outbox WHERE id = ?', [id]);
      persist();
    },
    mapId: (localId, resourceType, serverId) => {
      db.run('INSERT OR REPLACE INTO id_map (local_id, resource_type, server_id) VALUES (?, ?, ?)', [
        localId,
        resourceType,
        serverId,
      ]);
      persist();
    },
    mappedId: (localId) => {
      const row = rows(db, 'SELECT resource_type, server_id FROM id_map WHERE local_id = ?', [localId])[0];
      return row ? { resourceType: row.resource_type, id: row.server_id } : undefined;
    },
  };
}

module.exports = { openStore };
