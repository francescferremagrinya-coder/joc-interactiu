import { db, initSchema } from './db.js';
import { hashPassword } from './auth.js';

// Sembra de dades del territori pilot: Valls.
// Idempotent: es pot executar diverses vegades sense duplicar.
export function seed() {
  initSchema();

  // ---- Usuari administrador del client (Ajuntament de Valls) ----
  const adminEmail = 'admin@valls.cat';
  let admin = db.prepare('SELECT * FROM users WHERE email = ?').get(adminEmail);
  if (!admin) {
    const info = db
      .prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)')
      .run('Ajuntament de Valls', adminEmail, hashPassword('explora2027'), 'admin');
    admin = { id: info.lastInsertRowid };
  }

  // ---- Món: Valls ----
  let world = db.prepare('SELECT * FROM worlds WHERE slug = ?').get('valls');
  if (!world) {
    const info = db
      .prepare(
        `INSERT INTO worlds (slug, name, subtitle, description, logo, color, owner_id, published)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1)`
      )
      .run(
        'valls',
        'Valls',
        'Centre Històric',
        "Descobreix el centre històric de Valls, bressol dels castellers. Escaneja els 5 punts d'interès i converteix-te en Mestre Explorador.",
        '🏰',
        '#b5292f',
        admin.id
      );
    world = { id: info.lastInsertRowid };
  }

  // ---- Punts QR ----
  const points = [
    {
      code: 'valls-placa-blat',
      name: 'Plaça del Blat',
      kind: 'historia',
      description: 'El cor del centre històric de Valls.',
      content:
        "La Plaça del Blat és el centre neuràlgic de Valls i el punt on actuen les colles castelleres. Antigament s'hi feia el mercat del gra, d'on ve el seu nom.",
      lat: 41.2861, lng: 1.2497, order_index: 1,
    },
    {
      code: 'valls-ajuntament',
      name: 'Ajuntament',
      kind: 'historia',
      description: "La casa de la vila.",
      content:
        "L'edifici de l'Ajuntament presideix el nucli antic. Des del balcó es viuen moments emblemàtics de la Festa Major i les diades castelleres.",
      lat: 41.2858, lng: 1.2501, order_index: 2,
    },
    {
      code: 'valls-esglesia',
      name: 'Església de Sant Joan Baptista',
      kind: 'llegenda',
      description: 'El temple gòtic de la ciutat.',
      content:
        "L'església de Sant Joan combina elements gòtics i barrocs. El seu campanar és un dels símbols de la silueta de Valls.",
      lat: 41.2865, lng: 1.2489, order_index: 3,
    },
    {
      code: 'valls-font',
      name: 'Font de la Manxa',
      kind: 'curiositat',
      description: 'Una font històrica del nucli antic.',
      content:
        "Les fonts del centre històric proveïen d'aigua els veïns durant segles i eren punt de trobada quotidià.",
      lat: 41.2853, lng: 1.2495, order_index: 4,
    },
    {
      code: 'valls-mirador',
      name: 'Mirador',
      kind: 'curiositat',
      description: 'Vistes sobre la ciutat i l\'entorn.',
      content:
        "Des del mirador es contempla Valls i el paisatge de l'Alt Camp, amb la serra de Miramar al fons.",
      lat: 41.2872, lng: 1.2502, order_index: 5,
    },
  ];

  const insertPoint = db.prepare(
    `INSERT OR IGNORE INTO qr_points
       (world_id, code, name, kind, description, content, lat, lng, xp_reward, order_index)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 50, ?)`
  );
  for (const p of points) {
    insertPoint.run(
      world.id, p.code, p.name, p.kind, p.description, p.content, p.lat, p.lng, p.order_index
    );
  }

  // ---- Missió ----
  const hasMission = db
    .prepare('SELECT COUNT(*) c FROM missions WHERE world_id = ?')
    .get(world.id).c;
  if (!hasMission) {
    db.prepare(
      `INSERT INTO missions (world_id, name, description, reward, xp_reward)
       VALUES (?, ?, ?, ?, ?)`
    ).run(
      world.id,
      'Ruta del Centre Històric',
      'Descobreix els 5 punts del centre històric de Valls.',
      'Descompte 10% en comerços adherits',
      250
    );
  }

  // ---- Insígnies ----
  const badges = [
    { name: 'Mestre Explorador de Valls', icon: '🏆', description: 'Has descobert tots els punts de Valls.', condition: 'world_complete' },
    { name: 'Casteller', icon: '🧑‍🤝‍🧑', description: 'Has visitat la Plaça del Blat.', condition: 'point:valls-placa-blat' },
    { name: 'Guardià del Temple', icon: '⛪', description: "Has visitat l'església de Sant Joan.", condition: 'point:valls-esglesia' },
  ];
  const insertBadge = db.prepare(
    'INSERT INTO badges (world_id, name, icon, description, condition) VALUES (?, ?, ?, ?, ?)'
  );
  for (const b of badges) {
    const exists = db
      .prepare('SELECT 1 FROM badges WHERE world_id = ? AND name = ?')
      .get(world.id, b.name);
    if (!exists) insertBadge.run(world.id, b.name, b.icon, b.description, b.condition);
  }

  seedPlaDeSantaMaria();

  return { adminEmail, worldSlug: 'valls' };
}

// ---- Món de demostració: Pla de Santa Maria ----
// Noms i contingut IL·LUSTRATIUS, pensats per a la reunió de proposta.
// Cal substituir-los pels elements reals i el seu contingut definitiu.
function seedPlaDeSantaMaria() {
  const adminEmail = 'admin@pladesantamaria.cat';
  let admin = db.prepare('SELECT * FROM users WHERE email = ?').get(adminEmail);
  if (!admin) {
    const info = db
      .prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)')
      .run('Ajuntament del Pla de Santa Maria', adminEmail, hashPassword('explora2027'), 'admin');
    admin = { id: info.lastInsertRowid };
  }

  let world = db.prepare('SELECT * FROM worlds WHERE slug = ?').get('pla-de-santa-maria');
  if (!world) {
    const info = db
      .prepare(
        `INSERT INTO worlds (slug, name, subtitle, description, logo, color, owner_id, published)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1)`
      )
      .run(
        'pla-de-santa-maria',
        'El Pla de Santa Maria',
        'Ruta del Patrimoni',
        'Descobreix el patrimoni històric i arquitectònic del Pla de Santa Maria: escaneja els punts, coneix la seva història amb fotos i vistes 360, i converteix-te en Mestre Explorador del poble.',
        '🧭',
        '#2f7d52',
        admin.id,
      );
    world = { id: info.lastInsertRowid };
  }

  const media = (code) => ({
    photos: [`/media/photos/${code}-1.svg`, `/media/photos/${code}-2.svg`].join('\n'),
    panorama_url: `/media/panoramas/${code}.svg`,
  });

  const points = [
    {
      code: 'psm-esglesia', name: 'Església de Santa Maria', kind: 'historia',
      description: 'El temple parroquial que dona nom al poble.',
      content: "L'església parroquial és un dels elements patrimonials més emblemàtics del poble. (Contingut d'exemple: a substituir pel text real del cartell informatiu.)",
      lat: 41.3806, lng: 1.2967, order_index: 1,
    },
    {
      code: 'psm-castell', name: 'Restes del Castell', kind: 'llegenda',
      description: 'Vestigis de l\'antiga fortificació medieval.',
      content: "Les restes de l'antiga fortificació recorden l'origen medieval del nucli. (Contingut d'exemple: a substituir per la història real i les llegendes locals.)",
      lat: 41.3814, lng: 1.2952, order_index: 2,
    },
    {
      code: 'psm-portal', name: 'Portal de la Muralla', kind: 'curiositat',
      description: 'Un dels antics accessos al nucli emmurallat.',
      content: "Els portals eren l'entrada al nucli antic emmurallat. (Contingut d'exemple: a substituir per la fitxa tècnica i històrica real.)",
      lat: 41.3798, lng: 1.2975, order_index: 3,
    },
    {
      code: 'psm-font', name: 'Font Vella', kind: 'curiositat',
      description: 'Font històrica, punt de trobada tradicional.',
      content: "Durant segles va ser el punt d'abastament d'aigua i de trobada dels veïns. (Contingut d'exemple: a substituir per la informació real.)",
      lat: 41.3809, lng: 1.2981, order_index: 4,
    },
    {
      code: 'psm-placa', name: 'Plaça Major', kind: 'historia',
      description: 'El cor social i festiu del poble.',
      content: "La plaça és l'espai on es concentra la vida social i la Festa Major. (Contingut d'exemple: a substituir per la narrativa real.)",
      lat: 41.3802, lng: 1.2960, order_index: 5,
    },
    {
      code: 'psm-moli', name: 'Antic Molí', kind: 'llegenda',
      description: 'Testimoni de l\'activitat agrícola tradicional.',
      content: "L'antic molí és testimoni de l'economia agrícola que ha marcat la vida del poble. (Contingut d'exemple: a substituir per la fitxa real.)",
      lat: 41.3818, lng: 1.2943, order_index: 6,
    },
  ];

  const insertPoint = db.prepare(
    `INSERT OR IGNORE INTO qr_points
       (world_id, code, name, kind, description, content, lat, lng, xp_reward, order_index, photos, video_url, panorama_url)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 50, ?, ?, NULL, ?)`
  );
  for (const p of points) {
    const m = media(p.code);
    insertPoint.run(
      world.id, p.code, p.name, p.kind, p.description, p.content, p.lat, p.lng, p.order_index,
      m.photos, m.panorama_url
    );
  }

  const hasMission = db
    .prepare('SELECT COUNT(*) c FROM missions WHERE world_id = ?')
    .get(world.id).c;
  if (!hasMission) {
    db.prepare(
      `INSERT INTO missions (world_id, name, description, reward, xp_reward)
       VALUES (?, ?, ?, ?, ?)`
    ).run(
      world.id,
      'Ruta del Patrimoni',
      'Descobreix els 6 elements històrics del Pla de Santa Maria.',
      'Recompensa d\'exemple: descompte en comerços/bars adherits',
      250,
    );
  }

  const badges = [
    { name: 'Mestre Explorador del Pla', icon: '🏆', description: 'Has descobert tot el patrimoni del Pla de Santa Maria.', condition: 'world_complete' },
    { name: 'Guardià del Temple', icon: '⛪', description: "Has visitat l'església de Santa Maria.", condition: 'point:psm-esglesia' },
    { name: 'Llegenda Local', icon: '🏯', description: 'Has visitat les restes del castell.', condition: 'point:psm-castell' },
  ];
  const insertBadge = db.prepare(
    'INSERT INTO badges (world_id, name, icon, description, condition) VALUES (?, ?, ?, ?, ?)'
  );
  for (const b of badges) {
    const exists = db
      .prepare('SELECT 1 FROM badges WHERE world_id = ? AND name = ?')
      .get(world.id, b.name);
    if (!exists) insertBadge.run(world.id, b.name, b.icon, b.description, b.condition);
  }

  return { adminEmail, worldSlug: 'pla-de-santa-maria' };
}

// Permet executar com a script: `npm run seed`
if (import.meta.url === `file://${process.argv[1]}`) {
  const r = seed();
  console.log('✔ Sembra completada:', r);
}
