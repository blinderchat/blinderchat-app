// Limpia la compilación web de iOS (www/) de todo lo relacionado con el modo calculadora
// y el icono de la app, que solo existen en Android (norma 2.5.19 de Apple).
// Se ejecuta en Codemagic después de "ng build --configuration=ios".
const fs = require('fs');
const path = require('path');

const WWW = path.join(__dirname, '..', 'www');

// 1) Textos: fuera las claves de esas pantallas y la mención en la bienvenida.
const BIENVENIDA = {
  es: 'PIN de seguridad y notas privadas',
  en: 'Security PIN and private notes',
  fr: 'Code PIN de sécurité et notes privées',
  de: 'Sicherheits-PIN und private Notizen',
  it: 'PIN di sicurezza e note private',
};
const dirI18n = path.join(WWW, 'assets', 'i18n');
for (const f of fs.readdirSync(dirI18n)) {
  const ruta = path.join(dirI18n, f);
  const j = JSON.parse(fs.readFileSync(ruta, 'utf8'));
  for (const k of Object.keys(j)) if (k.startsWith('ia-')) delete j[k];
  const idioma = f.replace('.json', '');
  if (j['bv-3'] !== undefined) j['bv-3'] = BIENVENIDA[idioma] || BIENVENIDA.en;
  fs.writeFileSync(ruta, JSON.stringify(j));
}

// 2) Imágenes de los iconos alternativos.
fs.rmSync(path.join(WWW, 'assets', 'iconos-app'), { recursive: true, force: true });

// 3) Comprobación: si queda cualquier rastro, la compilación falla.
const PROHIBIDO = /calculadora|iconoapp|icono-app|iconos-app|camufl|camoufl|disguise|tarnmodus|mimetic|alternateicon/i;
const rastros = [];
(function revisar(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const ruta = path.join(dir, e.name);
    if (PROHIBIDO.test(e.name)) rastros.push(ruta);
    if (e.isDirectory()) { revisar(ruta); continue; }
    if (!/\.(js|json|html|css|txt|map)$/i.test(e.name)) continue;
    const m = fs.readFileSync(ruta, 'utf8').match(PROHIBIDO);
    if (m) rastros.push(`${ruta}: "${m[0]}"`);
  }
})(WWW);

if (rastros.length) {
  console.error('Quedan rastros del modo calculadora / icono en la compilación de iOS:\n' + rastros.join('\n'));
  process.exit(1);
}
console.log('Compilación de iOS limpia: sin modo calculadora ni iconos alternativos.');
