// Junta os dicionários de cada parte do app (um arquivo por área).
// Cada arquivo exporta { 'texto em português': 'tradução' }.
const parts = import.meta.glob('./*.js', { eager: true, import: 'default' });

const dictionary = {};
for (const [path, part] of Object.entries(parts)) {
  if (path === './index.js') continue;
  Object.assign(dictionary, part);
}

export default dictionary;
