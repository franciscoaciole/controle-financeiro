import { useEffect, useState } from 'react';
import { getAvatarBlob } from '../services/profile';
import { initialsOf } from '../lib/greeting';
import { t } from '../i18n/idioma';

// Uma busca por versão da foto, dividida por todas as telas que mostram o avatar
let cached = { version: null, promise: null };

function loadAvatar(version) {
  if (cached.version !== version) {
    cached = {
      version,
      promise: getAvatarBlob()
        .then((blob) => URL.createObjectURL(blob))
        .catch(() => null),
    };
  }
  return cached.promise;
}

// Avatar: a foto, se a pessoa pôs uma; senão as iniciais no verde-lima do trevo.
// O nome vai no texto alternativo só quando o avatar está sozinho (decorative=false).
function Avatar({ name, version, size = 40, decorative = true, className = '' }) {
  // Guarda a versão junto: foto trocada ou removida não mostra a antiga
  const [loaded, setLoaded] = useState({ version: null, url: null });
  const url = version && loaded.version === version ? loaded.url : null;

  useEffect(() => {
    if (!version) return undefined;
    let alive = true;
    loadAvatar(version).then((u) => alive && setLoaded({ version, url: u }));
    return () => {
      alive = false;
    };
  }, [version]);

  const style = { width: size, height: size };
  if (url) {
    return (
      <img
        src={url}
        alt={decorative ? '' : t('Foto de {nome}', { nome: name })}
        style={style}
        className={`rounded-full object-cover border border-panel-border shrink-0 ${className}`}
      />
    );
  }
  return (
    <span
      role={decorative ? undefined : 'img'}
      aria-hidden={decorative ? 'true' : undefined}
      aria-label={decorative ? undefined : t('Avatar de {nome}', { nome: name })}
      style={{ ...style, fontSize: Math.round(size * 0.38) }}
      className={`rounded-full bg-lime/12 text-lime border border-lime/25 font-display font-semibold tracking-tight flex items-center justify-center shrink-0 select-none ${className}`}
    >
      {initialsOf(name)}
    </span>
  );
}

export default Avatar;
