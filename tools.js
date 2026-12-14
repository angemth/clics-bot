// Affiche les outils proposés par GetMySocial (pour choisir GMS_TOOL)
require('dotenv').config();
const { listTools } = require('./gms');
listTools()
  .then((tools) => {
    console.log(`${tools.length} outil(s) trouvé(s) :\n`);
    for (const t of tools) {
      console.log('- ' + t.name);
      if (t.description) console.log('  ' + t.description.replace(/\s+/g, ' ').slice(0, 200));
      if (t.inputSchema && t.inputSchema.properties) console.log('  paramètres : ' + Object.keys(t.inputSchema.properties).join(', '));
    }
  })
  .catch((e) => {
    console.error('Impossible de se connecter à GetMySocial :', e.message);
    process.exit(1);
  });
