const prisma = require('../lib/prisma');
const { parseProfile, profileView, avatarProblem } = require('../lib/profile');

const PROFILE_SELECT = {
  name: true,
  nickname: true,
  payMode: true,
  payDay1: true,
  payDay2: true,
  payShiftWeekend: true,
  // só a data: a foto em si vem por GET /account/avatar
  avatar: { select: { updatedAt: true } },
};

// GET /account/profile
async function getProfile(req, res) {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId }, select: PROFILE_SELECT });
    if (!user) return res.status(404).json({ error: 'Conta não encontrada.' });
    return res.json(profileView(user));
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao carregar o perfil.' });
  }
}

// PUT /account/profile { nickname?, pay? }
async function updateProfile(req, res) {
  const parsed = parseProfile(req.body);
  if (parsed.error) return res.status(400).json({ error: parsed.error });
  try {
    const user = await prisma.user.update({
      where: { id: req.userId },
      data: parsed.data,
      select: PROFILE_SELECT,
    });
    return res.json(profileView(user));
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Não deu para salvar o perfil agora.' });
  }
}

// GET /account/avatar: a foto, com cache só no aparelho da pessoa
async function getAvatar(req, res) {
  try {
    const avatar = await prisma.userAvatar.findUnique({ where: { userId: req.userId } });
    if (!avatar) return res.status(404).json({ error: 'Sem foto.' });
    const etag = `"${avatar.updatedAt.getTime().toString(36)}"`;
    res.set({ 'Cache-Control': 'private, max-age=0, must-revalidate', ETag: etag });
    if (req.get('If-None-Match') === etag) return res.status(304).end();
    return res.type(avatar.mime).send(Buffer.from(avatar.data));
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao carregar a foto.' });
  }
}

// PUT /account/avatar (corpo: a imagem já reduzida no aparelho)
async function putAvatar(req, res) {
  const mime = req.get('Content-Type');
  const problem = avatarProblem(req.body, mime);
  if (problem) return res.status(400).json({ error: problem });
  try {
    const row = await prisma.userAvatar.upsert({
      where: { userId: req.userId },
      create: { userId: req.userId, data: req.body, mime },
      update: { data: req.body, mime },
      select: { updatedAt: true },
    });
    return res.json({ avatarUpdatedAt: row.updatedAt });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Não deu para salvar a foto agora.' });
  }
}

// DELETE /account/avatar: apaga de vez (volta às iniciais)
async function deleteAvatar(req, res) {
  try {
    await prisma.userAvatar.deleteMany({ where: { userId: req.userId } });
    return res.status(204).end();
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Não deu para remover a foto agora.' });
  }
}

module.exports = { getProfile, updateProfile, getAvatar, putAvatar, deleteAvatar };
