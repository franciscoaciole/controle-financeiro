const prisma = require('../lib/prisma');
const defaultCategories = require('../lib/defaultCategories');
const { signSession } = require('../lib/session');
const bcrypt = require('bcryptjs');
const { parseRegister, MAX_PASSWORD } = require('../lib/validators');
const { input, firstError } = require('../lib/contracts');
const { isPwnedPassword, PWNED_MESSAGE } = require('../lib/pwned');
const passwordReset = require('../services/passwordReset');

// Hash falso, usado quando o email não existe: assim o login leva o mesmo
// tempo nos dois casos e ninguém descobre quais emails têm conta
const DUMMY_HASH = bcrypt.hashSync('senha-falsa-para-comparacao', 10);
const REGISTER_RESPONSE = Object.freeze({
  message: 'Solicitação processada. Tente entrar para continuar.',
});

async function register(req, res) {
  const parsed = parseRegister(req.body);
  if (parsed.error) {
    return res.status(400).json({ error: parsed.error });
  }
  const { name, email, password } = parsed.data;

  // Recusa senha vazada antes de olhar o email: a resposta não depende
  // de a conta existir, então não revela quem tem cadastro
  if (await isPwnedPassword(password)) {
    return res.status(400).json({ error: PWNED_MESSAGE });
  }

  try {
    const passwordHash = await bcrypt.hash(password, 10);

    // Verifica se já existe um usuário com esse email (sem diferenciar maiúsculas)
    const existingUser = await prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
    });
    if (existingUser) {
      return res.status(200).json(REGISTER_RESPONSE);
    }

    // Cria o usuário e as categorias padrão juntos:
    // se uma das duas falhar, nenhuma é salva
    await prisma.$transaction(async (tx) => {
      const newUser = await tx.user.create({
        data: { name, email, passwordHash },
      });

      await tx.category.createMany({
        data: defaultCategories.map((cat) => ({
          ...cat,
          userId: newUser.id,
        })),
      });
    });

    return res.status(200).json(REGISTER_RESPONSE);
  } catch (error) {
    // Dois cadastros simultâneos com o mesmo email: o banco recusa o segundo
    if (error.code === 'P2002') {
      return res.status(200).json(REGISTER_RESPONSE);
    }
    console.error(error);
    return res.status(500).json({ error: 'Erro ao cadastrar usuário.' });
  }
}

async function login(req, res) {
  const parsed = input.login.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({ error: firstError(parsed) });
  }
  const { email, password } = parsed.data;

  // Valores absurdos nunca são credenciais válidas
  if (email.length > 254 || password.length > MAX_PASSWORD) {
    return res.status(401).json({ error: 'Email ou senha inválidos.' });
  }

  try {
    // Busca o usuário pelo email (sem diferenciar maiúsculas)
    const user = await prisma.user.findFirst({
      where: { email: { equals: email.trim(), mode: 'insensitive' } },
    });

    // Compara sempre, mesmo sem usuário, pra o tempo de resposta ser igual
    const passwordMatches = await bcrypt.compare(
      password,
      user ? user.passwordHash : DUMMY_HASH
    );

    if (!user || !passwordMatches) {
      return res.status(401).json({ error: 'Email ou senha inválidos.' });
    }

    // Gera o token JWT
    const token = signSession(user);

    return res.status(200).json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
      },
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao fazer login.' });
  }
}

const FORGOT_RESPONSE = Object.freeze({
  message: `Se houver uma conta com esse e-mail, enviamos um link para criar uma senha nova. Ele vale por ${passwordReset.RESET_MINUTES} minutos.`,
});
const RESET_DISABLED = 'Recuperar a senha por e-mail ainda não está disponível.';

// O app pergunta antes de mostrar o link "Esqueci a senha"
function passwordResetStatus(req, res) {
  return res.status(200).json({ enabled: passwordReset.isPasswordResetEnabled() });
}

async function forgotPassword(req, res) {
  if (!passwordReset.isPasswordResetEnabled()) {
    return res.status(503).json({ error: RESET_DISABLED });
  }
  const parsed = input.forgotPassword.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({ error: firstError(parsed) });
  }

  // Responde antes de procurar a conta e mandar o e-mail: a resposta e o
  // tempo dela são iguais existindo ou não a conta
  res.status(200).json(FORGOT_RESPONSE);
  passwordReset.requestPasswordReset(parsed.data.email).catch((error) => {
    // Sem o e-mail no log
    console.error('Falha ao enviar link de senha nova:', error.message);
  });
}

async function resetPassword(req, res) {
  if (!passwordReset.isPasswordResetEnabled()) {
    return res.status(503).json({ error: RESET_DISABLED });
  }
  const parsed = input.resetPassword.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({ error: firstError(parsed) });
  }
  const { token, password } = parsed.data;

  if (await isPwnedPassword(password)) {
    return res.status(400).json({ error: PWNED_MESSAGE });
  }

  try {
    const changed = await passwordReset.resetPassword(token, password);
    if (!changed) {
      return res.status(400).json({ error: 'Este link expirou ou já foi usado. Peça um novo.' });
    }
    return res.status(200).json({ message: 'Senha nova criada. Entre com ela.' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao criar a senha nova.' });
  }
}

module.exports = { register, login, passwordResetStatus, forgotPassword, resetPassword };
