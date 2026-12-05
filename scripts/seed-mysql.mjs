import { loadEnvFile } from 'node:process';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { resolve, sep } from 'node:path';
import mysql from 'mysql2/promise';
import { drizzle } from 'drizzle-orm/mysql2';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { getDatabaseConfig } from '../src/db/config.ts';
import * as schema from '../src/db/schema.ts';
import { projects as gallery } from '../src/app/components/project-gallery-data.ts';

try { loadEnvFile('.env.local'); } catch (e) { if (e.code !== 'ENOENT') throw new Error('Environment load failed.'); }
let connection;
try {
  const services = JSON.parse(await readFile('src/app/components/seo-geo-services.json', 'utf8'));
  const slots = [
    ...gallery.map(p => ({ key: p.key, path: p.src, alt: p.alt, work: true })),
    { key: 'creative-showreel', path: '/card5.mp4', alt: null },
    { key: 'services-overview-loop', path: '/creative-loop.mp4', alt: null },
    { key: 'booking-portrait', path: '/Confident Studio Portrait with Orange Emblem .png', alt: 'Studio portrait of a person wearing a black blazer and a shirt with the orange SparkLab emblem' },
    ...services.map(s => ({ key: 'visibility-' + s.image.replace(/\.webp$/, ''), path: `/seo-geo-showcase/${s.image}?v=${s.imageVersion}`, alt: s.alt })),
  ];
  const prepared = [];
  for (const slot of slots) {
    const pathname = slot.path.split('?')[0];
    const publicRoot = resolve('public');
    const file = resolve(publicRoot, '.' + pathname);
    if (!file.startsWith(publicRoot + sep)) throw new Error('Invalid media path.');
    const bytes = await readFile(file);
    const info = await stat(file);
    const isVideo = pathname.endsWith('.mp4');
    const metadata = isVideo ? {} : await sharp(bytes).metadata();
    prepared.push({ slot, asset: { id: randomUUID(), kind: isVideo ? 'video' : 'image', sourceKind: 'local', storageKey: 'public:' + pathname, publicPath: slot.path, mimeType: isVideo ? 'video/mp4' : pathname.endsWith('.png') ? 'image/png' : 'image/webp', byteSize: info.size, sha256: createHash('sha256').update(bytes).digest('hex'), width: metadata.width ?? null, height: metadata.height ?? null, altText: slot.alt, visibility: 'public', status: 'ready' } });
  }
  const config = getDatabaseConfig();
  connection = await mysql.createConnection(config);
  const [[target]] = await connection.query('SELECT DATABASE() AS db');
  if (target.db !== config.database) throw new Error('Target mismatch.');
  const db = drizzle({ client: connection, schema, mode: 'default' });
  const counts = { media: 0, projects: 0, slots: 0 };
  await db.transaction(async tx => {
    for (const { slot, asset } of prepared) {
      const [existing] = await tx.select().from(schema.mediaAssets).where(eq(schema.mediaAssets.storageKey, asset.storageKey));
      let mediaId = existing?.id;
      if (!mediaId) { await tx.insert(schema.mediaAssets).values(asset); mediaId = asset.id; counts.media++; }
      if (slot.work) {
        const project = gallery.find(p => p.key === slot.key);
        const [exists] = await tx.select({ id: schema.projects.id }).from(schema.projects).where(eq(schema.projects.publicKey, slot.key));
        if (!exists) {
          await tx.insert(schema.projects).values({ id: randomUUID(), publicKey: slot.key, slug: slot.key, title: project.title, displayLabel: project.category, description: null, coverMediaId: mediaId, coverAlt: project.alt, liveUrl: null, githubUrl: null, sortOrder: gallery.indexOf(project), isPublished: true, publishedAt: new Date().toISOString().slice(0, 23).replace('T', ' ') });
          counts.projects++;
        }
      } else {
        const [exists] = await tx.select().from(schema.siteMediaSlots).where(eq(schema.siteMediaSlots.slotKey, slot.key));
        if (!exists) { await tx.insert(schema.siteMediaSlots).values({ slotKey: slot.key, mediaAssetId: mediaId }); counts.slots++; }
      }
    }
    if (Object.values(counts).some(Boolean)) await tx.insert(schema.auditLogs).values({ id: randomUUID(), action: 'seed.repository_snapshot', entityType: 'public_content', details: counts });
  });
  const report = { checkedAt: new Date().toISOString(), success: true, configuredDatabaseMatches: true, source: 'Current repository public content; not recovered historical Supabase data', inserted: counts, sourceFilesModified: false, existingRowsOverwritten: false };
  if (process.env.DB_SEED_REPORT) await writeFile(process.env.DB_SEED_REPORT, JSON.stringify(report, null, 2), { flag: 'wx' });
  console.log(JSON.stringify(report, null, 2));
} catch (e) { console.error(JSON.stringify({ success: false, code: /^[A-Z0-9_]+$/.test(e.code ?? '') ? e.code : 'SEED_FAILED' })); process.exitCode = 1; }
finally { await connection?.end(); }
