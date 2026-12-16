// Aplica as migrações do banco durante o build no Render.
// O Render define RENDER=true no build; no CI e no seu PC o npm install
// não mexe no banco. Se a migração falhar, o build falha e o Render
// mantém a versão anterior no ar (melhor do que subir um back quebrado).
const { execSync } = require('node:child_process');

if (process.env.RENDER !== 'true') {
  console.log('Migrações: pulado (fora do Render).');
  process.exit(0);
}

if (!process.env.DATABASE_URL) {
  console.error('Migrações: DATABASE_URL não está definida no Render.');
  process.exit(1);
}

// O endereço "-pooler" do Neon passa por um pooler que atrapalha a trava
// usada pelas migrações. Para migrar, usa a conexão direta do mesmo banco.
const directUrl = process.env.DATABASE_URL.replace('-pooler.', '.');

execSync('npx prisma migrate deploy', {
  stdio: 'inherit',
  env: { ...process.env, DATABASE_URL: directUrl },
});
