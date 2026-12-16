// E-mail de "criar uma senha nova". Mesmo visual do resumo semanal:
// tabela com estilo inline, porque muitos clientes de e-mail ignoram <style>.
const { escapeHtml } = require('./digest');

function firstName(name) {
  return String(name || '').trim().split(/\s+/)[0] || '';
}

// data: { name, link, minutes }
function buildPasswordResetEmail({ name, link, minutes }) {
  const first = firstName(name);
  const greeting = first ? `Oi, ${first}.` : 'Oi.';
  const subject = 'Crie uma senha nova no Finan+';
  const intro = 'Recebemos um pedido para criar uma senha nova na sua conta do Finan+.';
  const expiry = `O link vale por ${minutes} minutos e funciona uma vez só. Ao trocar a senha, todos os aparelhos saem da conta.`;
  const ignore = 'Se não foi você, ignore este e-mail: sua senha continua a mesma.';

  const text = [greeting, '', intro, '', `Criar senha nova: ${link}`, '', expiry, '', ignore].join('\n');

  const html = `<!doctype html>
<html lang="pt-BR"><body style="margin:0;background:#F1F0EC;font-family:Arial,Helvetica,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F1F0EC;padding:24px 12px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#FFFFFF;border-radius:14px;padding:28px;">
  <tr><td style="background:#08080C;border-radius:10px;padding:14px 18px;font-size:18px;font-weight:700;color:#F5F5F4;">Finan<span style="color:#C8F031;">+</span></td></tr>
  <tr><td style="padding-top:14px;font-size:15px;color:#16161A;">${escapeHtml(greeting)}</td></tr>
  <tr><td style="padding-top:10px;font-size:14px;line-height:1.5;color:#16161A;">${escapeHtml(intro)}</td></tr>
  <tr><td style="padding-top:22px;">
    <a href="${escapeHtml(link)}" style="display:inline-block;background:#08080C;color:#F5F5F4;text-decoration:none;font-size:14px;font-weight:600;padding:12px 20px;border-radius:10px;">Criar senha nova</a>
  </td></tr>
  <tr><td style="padding-top:22px;font-size:13px;line-height:1.5;color:#4A4950;">${escapeHtml(expiry)}</td></tr>
  <tr><td style="padding-top:10px;font-size:13px;line-height:1.5;color:#4A4950;">${escapeHtml(ignore)}</td></tr>
  <tr><td style="padding-top:22px;font-size:12px;line-height:1.5;color:#87868F;word-break:break-all;">Se o botão não abrir, copie este endereço: ${escapeHtml(link)}</td></tr>
</table>
</td></tr>
</table>
</body></html>`;

  return { subject, text, html };
}

module.exports = { buildPasswordResetEmail };
