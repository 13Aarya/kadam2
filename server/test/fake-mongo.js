/**
 * A tiny in-memory server that speaks enough of MongoDB's wire protocol for the tests.
 * It is not MongoDB: queries run through the "mingo" package. Never use it for real data.
 */
import net from 'node:net';
import * as BSON from 'bson';
import { aggregate, find, update } from 'mingo';

export async function startFakeMongo(port = 0) {
  const collections = new Map();
  const get = (name) => {
    if (!collections.has(name)) collections.set(name, { docs: [], unique: [] });
    return collections.get(name);
  };
  const matches = (c, q, sort, skip, limit) => {
    let cursor = find(c.docs, q ?? {});
    if (sort && Object.keys(sort).length) cursor = cursor.sort(sort);
    if (skip) cursor = cursor.skip(skip);
    if (limit) cursor = cursor.limit(limit);
    return cursor.all();
  };
  const originals = (c, q, sort, limit) => {
    const ids = new Set(matches(c, q, sort, 0, limit).map((d) => String(d._id)));
    return c.docs.filter((d) => ids.has(String(d._id)));
  };
  const keyOf = (doc, fields) => JSON.stringify(fields.map((f) => String(doc[f])));
  const clash = (c, doc) => [['_id'], ...c.unique].some((fields) => c.docs.some((d) => d !== doc && keyOf(d, fields) === keyOf(doc, fields)));
  const duplicate = (index = 0) => ({ index, code: 11000, errmsg: 'E11000 duplicate key error' });

  const upsertDoc = (q, u) => {
    const doc = { _id: new BSON.ObjectId() };
    for (const [k, v] of Object.entries(q)) if (!k.startsWith('$') && !(v && typeof v === 'object' && Object.keys(v).some((x) => x.startsWith('$')))) doc[k] = v;
    Object.assign(doc, u.$setOnInsert);
    const { $setOnInsert, ...rest } = u;
    if (Object.keys(rest).length) update(doc, rest);
    return doc;
  };
  const plain = (u) => { const { $setOnInsert, ...rest } = u; return rest; };

  const commands = {
    find: (m) => ({ cursor: { id: 0n, ns: `db.${m.find}`, firstBatch: matches(get(m.find), m.filter, m.sort, m.skip, m.limit) } }),
    aggregate: (m) => ({ cursor: { id: 0n, ns: `db.${m.aggregate}`, firstBatch: aggregate(get(m.aggregate).docs, m.pipeline) } }),
    insert: (m) => {
      const c = get(m.insert);
      const writeErrors = [];
      m.documents.forEach((d, i) => (clash(c, d) ? writeErrors.push(duplicate(i)) : c.docs.push(d)));
      return { n: m.documents.length - writeErrors.length, ...(writeErrors.length && { writeErrors }) };
    },
    update: (m) => {
      const c = get(m.update);
      let n = 0;
      let nModified = 0;
      const upserted = [];
      m.updates.forEach((op, index) => {
        const found = originals(c, op.q, null, op.multi ? 0 : 1);
        for (const d of found) { n += 1; nModified += 1; update(d, plain(op.u)); }
        if (!found.length && op.upsert) { const d = upsertDoc(op.q, op.u); c.docs.push(d); upserted.push({ index, _id: d._id }); n += 1; }
      });
      return { n, nModified, ...(upserted.length && { upserted }) };
    },
    delete: (m) => {
      const c = get(m.delete);
      let n = 0;
      for (const op of m.deletes) { const gone = new Set(originals(c, op.q, null, op.limit)); n += gone.size; c.docs = c.docs.filter((d) => !gone.has(d)); }
      return { n };
    },
    findAndModify: (m) => {
      const c = get(m.findAndModify);
      let [doc] = originals(c, m.query, m.sort, 1);
      if (m.remove) { c.docs = c.docs.filter((d) => d !== doc); return { value: doc ?? null }; }
      const before = doc ? structuredCloneBson(doc) : null;
      if (doc) update(doc, plain(m.update));
      else if (m.upsert) { doc = upsertDoc(m.query, m.update); c.docs.push(doc); }
      return { value: m.new ? doc ?? null : before };
    },
    createIndexes: (m) => { for (const i of m.indexes) if (i.unique) get(m.createIndexes).unique.push(Object.keys(i.key)); return {}; },
  };
  const structuredCloneBson = (d) => BSON.deserialize(BSON.serialize(d));
  const hello = () => ({ isWritablePrimary: true, ismaster: true, helloOk: true, maxBsonObjectSize: 16777216, maxMessageSizeBytes: 48000000, maxWriteBatchSize: 100000, localTime: new Date(), minWireVersion: 0, maxWireVersion: 25, readOnly: false });

  function run(message) {
    const name = Object.keys(message)[0];
    if (/^(hello|ismaster)$/i.test(name)) return { ...hello(), ok: 1 };
    try { return { ...(commands[name]?.(message) ?? {}), ok: 1 }; } catch (err) { return { ok: 0, code: 1, errmsg: err.message }; }
  }

  const server = net.createServer((socket) => {
    let pending = Buffer.alloc(0);
    socket.on('error', () => {});
    socket.on('data', (chunk) => {
      pending = Buffer.concat([pending, chunk]);
      while (pending.length >= 16 && pending.length >= pending.readInt32LE(0)) {
        const size = pending.readInt32LE(0);
        const packet = pending.subarray(0, size);
        pending = pending.subarray(size);
        const requestId = packet.readInt32LE(4);
        if (packet.readInt32LE(12) === 2004) { // OP_QUERY, used only for the first handshake
          const end = packet.indexOf(0, 20);
          const body = Buffer.from(BSON.serialize(run(BSON.deserialize(packet.subarray(end + 9)))));
          const head = Buffer.alloc(36);
          head.writeInt32LE(36 + body.length, 0); head.writeInt32LE(requestId, 8); head.writeInt32LE(1, 12); head.writeInt32LE(1, 32);
          socket.write(Buffer.concat([head, body]));
          continue;
        }
        let at = 20;
        let message = {};
        const end = size - (packet.readUInt32LE(16) & 1 ? 4 : 0);
        while (at < end) {
          const kind = packet[at];
          at += 1;
          const length = packet.readInt32LE(at);
          if (kind === 0) message = { ...BSON.deserialize(packet.subarray(at, at + length), { promoteBuffers: true }), ...message };
          else {
            const nameEnd = packet.indexOf(0, at + 4);
            const docs = [];
            for (let p = nameEnd + 1; p < at + length; p += packet.readInt32LE(p)) docs.push(BSON.deserialize(packet.subarray(p, p + packet.readInt32LE(p))));
            message = { ...message, [packet.toString('utf8', at + 4, nameEnd)]: docs };
          }
          at += length;
        }
        const body = Buffer.from(BSON.serialize(run(message)));
        const head = Buffer.alloc(21);
        head.writeInt32LE(21 + body.length, 0); head.writeInt32LE(requestId, 8); head.writeInt32LE(2013, 12);
        socket.write(Buffer.concat([head, body]));
      }
    });
  });
  await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));
  return { uri: `mongodb://127.0.0.1:${server.address().port}/kadam`, close: () => server.close() };
}
