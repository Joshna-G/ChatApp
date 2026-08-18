import * as mariadb from 'mariadb';

async function testConnection() {
  const pool = mariadb.createPool({
    host: 'gateway01.ap-southeast-1.prod.aws.tidbcloud.com',
    user: '3VwaqpvcesVUphT.root',
    password: 'ooQzxIx3uJ8dmLJT',
    port: 4000,
    database: 'test',
    ssl: {
      rejectUnauthorized: true
    }
  });

  try {
    const conn = await pool.getConnection();
    console.log('Connected successfully!');
    await conn.query('SELECT 1');
    conn.release();
  } catch (err) {
    console.error('Connection failed:', err);
  } finally {
    pool.end();
  }
}

testConnection();
