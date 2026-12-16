require('dotenv').config();

// Sem a chave dos tokens o login nem funciona: melhor falhar já na partida
if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET não está definida. Encerrando.');
  process.exit(1);
}
if (process.env.JWT_SECRET.length < 32) {
  console.warn('AVISO: JWT_SECRET tem menos de 32 caracteres. Use uma chave mais longa e aleatória.');
}

const app = require('./app');

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Servidor rodando na porta ${PORT}`);
});
