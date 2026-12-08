import fs from 'node:fs';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { closeDb, getDb } from '../src/db/client.js';

const testDb = path.resolve('data/test-phonecloner.sqlite');

describe('Phone Cloner migration API', () => {
  const app = createApp();
  let accessToken = '';
  let sessionId = '';
  let sourceCode = '';
  let joinToken = '';

  before(async () => {
    process.env.SQLITE_PATH = testDb;
    delete process.env.MYSQL_URL;
    if (fs.existsSync(testDb)) fs.unlinkSync(testDb);
    await closeDb();
    const db = await getDb();
    const schema = fs.readFileSync(path.resolve('src/db/schema.sql'), 'utf8');
    for (const statement of schema
      .split(/;\s*\n/)
      .map((s) =>
        s
          .split('\n')
          .filter((line) => !line.trim().startsWith('--'))
          .join('\n')
          .trim(),
      )
      .filter((s) => s.length > 0)) {
      await db.execute(statement);
    }
  });

  after(async () => {
    await closeDb();
    if (fs.existsSync(testDb)) fs.unlinkSync(testDb);
  });

  it('registers a user', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      email: `mover_${Date.now()}@example.com`,
      password: 'TestPassword!123',
      fullName: 'Mover User',
    });
    assert.equal(res.status, 201);
    accessToken = res.body.accessToken;
  });

  it('creates a session and pairing materials', async () => {
    const sessionRes = await request(app)
      .post('/api/v1/migrations')
      .set('Authorization', `Bearer ${accessToken}`);
    assert.equal(sessionRes.status, 201);
    sessionId = sessionRes.body.id;

    const codeRes = await request(app)
      .post(`/api/v1/migrations/${sessionId}/source-code`)
      .set('Authorization', `Bearer ${accessToken}`);
    assert.equal(codeRes.status, 201, JSON.stringify(codeRes.body));
    sourceCode = codeRes.body.pairingCode;

    const joinRes = await request(app)
      .post(`/api/v1/migrations/${sessionId}/join-token`)
      .set('Authorization', `Bearer ${accessToken}`);
    assert.equal(joinRes.status, 201, JSON.stringify(joinRes.body));
    joinToken = joinRes.body.token;
  });

  it('pairs source and destination devices', async () => {
    const source = await request(app).post('/api/v1/devices/register').send({
      token: sourceCode,
      deviceName: 'Old Pixel',
      preferredRole: 'source',
    });
    assert.equal(source.status, 201, JSON.stringify(source.body));
    assert.equal(source.body.role, 'source');

    const dest = await request(app).post('/api/v1/devices/register').send({
      token: joinToken,
      deviceName: 'New Pixel',
      preferredRole: 'destination',
    });
    assert.equal(dest.status, 201, JSON.stringify(dest.body));
    assert.equal(dest.body.role, 'destination');
  });

  it('selects categories and starts transfer', async () => {
    const cats = await request(app)
      .post(`/api/v1/migrations/${sessionId}/categories`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ categories: ['contacts', 'photos'] });
    assert.equal(cats.status, 200, JSON.stringify(cats.body));

    const start = await request(app)
      .post(`/api/v1/migrations/${sessionId}/start`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ totals: { filesTotal: 2, bytesTotal: 2048 } });
    assert.equal(start.status, 200, JSON.stringify(start.body));
    assert.equal(start.body.status, 'transferring');
  });

  it('supports the opaque pairing-token API', async () => {
    const created = await request(app)
      .post('/api/v1/migrations')
      .set('Authorization', `Bearer ${accessToken}`);
    assert.equal(created.status, 201);
    const opaqueSessionId = created.body.id;

    const sourceToken = await request(app)
      .post(`/api/v1/migrations/${opaqueSessionId}/pairing-tokens`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ role: 'join' });
    const destinationToken = await request(app)
      .post(`/api/v1/migrations/${opaqueSessionId}/pairing-tokens`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ role: 'destination' });
    assert.equal(sourceToken.status, 201);
    assert.equal(destinationToken.status, 201);

    const source = await request(app).post('/api/v1/devices/register').send({
      pairingToken: sourceToken.body.pairingToken,
      role: 'source',
      deviceName: 'Old Phone',
    });
    const destination = await request(app).post('/api/v1/devices/register').send({
      pairingToken: destinationToken.body.pairingToken,
      role: 'destination',
      deviceName: 'New Phone',
    });
    assert.equal(source.status, 201, JSON.stringify(source.body));
    assert.equal(destination.status, 201, JSON.stringify(destination.body));
    assert.ok(source.body.deviceToken);
    assert.ok(destination.body.deviceToken);

    const categories = await request(app)
      .put(`/api/v1/migrations/${opaqueSessionId}/categories`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ categories: ['contacts', 'photos'] });
    assert.equal(categories.status, 200, JSON.stringify(categories.body));
    assert.deepEqual(categories.body.selectedCategories, ['contacts', 'photos']);
  });
});
